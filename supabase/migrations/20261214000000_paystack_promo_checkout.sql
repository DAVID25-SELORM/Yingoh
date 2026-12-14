begin;
-- Paystack checkout used to (1) burn a learner's promo code as soon as checkout was
-- attempted, (2) never activate anything after payment and (3) charge GHS 1 for a
-- 100% code. Orders are now recorded server-side and settled after verification.

create table public.paystack_orders(
  reference text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid references public.payment_plans(id) on delete set null,
  plan_key text not null,
  plan_name text not null,
  duration_days integer not null check(duration_days>0),
  original_usd numeric(10,2) not null,
  discount_usd numeric(10,2) not null default 0,
  final_usd numeric(10,2) not null,
  amount_minor integer not null check(amount_minor>=0),
  currency text not null default 'GHS',
  promo_id uuid references public.promo_codes(id) on delete set null,
  redemption_id uuid references public.promo_redemptions(id) on delete set null,
  state text not null default 'pending' check(state in ('pending','paid')),
  subscription_id uuid references public.subscriptions(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.paystack_orders enable row level security;
revoke all on public.paystack_orders from public,anon,authenticated;
grant select on public.paystack_orders to service_role;

-- Only a completed purchase counts against the per-learner limit. An unfinished
-- checkout holds one of the total uses for 30 minutes, then is ignored.
create or replace function public.validate_legacy_promo_code(
  p_code text,p_plan_key text,p_amount_usd numeric,p_user_id uuid default auth.uid()
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  promo public.promo_codes%rowtype;
  user_redemptions integer := 0;
  held integer := 0;
  has_subscription boolean := false;
  amount numeric(10,2) := greatest(coalesce(p_amount_usd,0),0);
  discount numeric(10,2) := 0;
begin
  select * into promo from public.promo_codes where upper(btrim(code))=upper(btrim(p_code)) limit 1;
  if promo.id is null then return jsonb_build_object('valid',false,'reason','Promo code does not exist.'); end if;
  if not promo.is_active then return jsonb_build_object('valid',false,'reason','Promo code is inactive.'); end if;
  if promo.valid_from is not null and promo.valid_from>now() then
    return jsonb_build_object('valid',false,'reason','Promo code is not active yet.'); end if;
  if promo.expires_at is not null and promo.expires_at<now() then
    return jsonb_build_object('valid',false,'reason','Promo code has expired.'); end if;

  if promo.max_uses is not null then
    select count(*) into held from public.promo_redemptions
    where promo_id=promo.id and status='applied' and outcome is null
      and redeemed_at>now()-interval '30 minutes' and user_id is distinct from p_user_id;
    if promo.used_count+held>=promo.max_uses then
      return jsonb_build_object('valid',false,'reason','Promo code redemption limit has been reached.'); end if;
  end if;

  if array_length(promo.applies_to_plans,1) is not null and not exists(
    select 1 from unnest(promo.applies_to_plans) a where lower(a)=lower(btrim(p_plan_key))) then
    return jsonb_build_object('valid',false,'reason','Promo code is not valid for this subscription plan.'); end if;
  if promo.minimum_purchase_usd is not null and amount<promo.minimum_purchase_usd then
    return jsonb_build_object('valid',false,'reason','Promo code requires a higher purchase amount.'); end if;

  if p_user_id is not null then
    select count(*) into user_redemptions from public.promo_redemptions
    where promo_id=promo.id and user_id=p_user_id and status='paid';
    if promo.max_per_user is not null and user_redemptions>=promo.max_per_user then
      return jsonb_build_object('valid',false,'reason','You have already used this promo code.'); end if;
    select exists(select 1 from public.subscriptions where user_id=p_user_id
      and status in ('active','trialing','past_due','cancelled')) into has_subscription;
    if promo.eligibility='new_users' and has_subscription then
      return jsonb_build_object('valid',false,'reason','Promo code is only for new subscribers.'); end if;
    if promo.eligibility='existing_users' and not has_subscription then
      return jsonb_build_object('valid',false,'reason','Promo code is only for existing subscribers.'); end if;
  end if;

  if promo.discount_type='percentage' then
    discount:=round(amount*least(coalesce(promo.discount_value,promo.discount_pct,0),100)/100,2);
  elsif promo.discount_type='fixed_amount' then
    discount:=least(amount,coalesce(promo.discount_value,promo.discount_amount,0));
  end if;

  update public.promo_codes set applied_count=applied_count+1 where id=promo.id;

  return jsonb_build_object('valid',true,'promo_id',promo.id,'code',promo.code,'name',coalesce(promo.name,promo.code),
    'discount_type',promo.discount_type,
    'discount_value',coalesce(promo.discount_value,promo.discount_amount,promo.discount_pct::numeric),
    'trial_days',promo.trial_days,'upgrade_plan_key',promo.upgrade_plan_key,
    'original_amount_usd',amount,'discount_amount_usd',discount,'final_amount_usd',greatest(amount-discount,0),
    'message','Promo code applied successfully.');
end $$;

-- A signed-in caller can only ever check their own eligibility.
create or replace function public.validate_promo_code(p_code text,p_plan_key text,p_amount_usd numeric,p_user_id uuid default auth.uid())
returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.promo_codes where upper(btrim(code))=upper(btrim(p_code)) and benefit_type is not null) then
    return jsonb_build_object('valid',false,'reason','Use the new promotion checkout for this code.');
  end if;
  return public.validate_legacy_promo_code(p_code,p_plan_key,p_amount_usd,coalesce(auth.uid(),p_user_id));
end $$;

-- Service role only: called after the provider (or a zero total) confirms the order.
create function public.settle_paystack_order(p_reference text,p_amount_minor integer,p_currency text)
returns text language plpgsql security definer set search_path=public as $$
declare item public.paystack_orders; recipient uuid; ends timestamptz; subscription uuid; invoice uuid:=gen_random_uuid();
begin
  select user_id into recipient from public.paystack_orders where reference=p_reference;
  if recipient is null then raise exception 'Order not found'; end if;
  perform 1 from public.profiles where id=recipient for update;
  select * into item from public.paystack_orders where reference=p_reference for update;
  if item.state='paid' then return 'paid'; end if;
  if p_amount_minor is distinct from item.amount_minor or p_currency is distinct from item.currency then
    raise exception 'Payment verification mismatch';
  end if;

  -- Remaining time on the same plan is carried forward.
  select greatest(now(),coalesce(max(current_period_end),now())) into ends from public.subscriptions
  where user_id=recipient and status='active' and plan_name=item.plan_name;
  insert into public.subscriptions(user_id,plan_name,status,provider,provider_reference,current_period_end)
  values(recipient,item.plan_name,'active',case when item.amount_minor=0 then 'promo' else 'paystack' end,
    p_reference,ends+make_interval(days=>item.duration_days))
  returning id into subscription;

  if item.amount_minor>0 then
    insert into public.invoices(id,user_id,plan_id,amount_usd,subtotal_usd,discount_usd,status,payment_method,
      payment_reference,provider_reference,invoice_number,receipt_email,paid_at)
    values(invoice,recipient,item.plan_id,item.final_usd,item.original_usd,item.discount_usd,'paid','mobile_money',
      p_reference,p_reference,'NF-'||upper(substr(invoice::text,1,8)),
      (select email from public.profiles where id=recipient),now());
    insert into public.billing_transactions(invoice_id,user_id,amount,currency,provider,provider_reference,payment_method,status,paid_at)
    values(invoice,recipient,item.amount_minor::numeric/100,item.currency,'paystack',p_reference,'mobile_money','paid',now());
  else
    invoice:=null;
  end if;

  if item.redemption_id is not null then
    update public.promo_redemptions set status='paid',subscription_id=subscription,invoice_id=invoice where id=item.redemption_id;
  end if;
  if item.promo_id is not null then
    update public.promo_codes set used_count=used_count+1,
      successful_payments_count=successful_payments_count+case when item.amount_minor>0 then 1 else 0 end,
      revenue_generated_usd=revenue_generated_usd+case when item.amount_minor>0 then item.final_usd else 0 end
    where id=item.promo_id;
  end if;

  update public.paystack_orders set state='paid',subscription_id=subscription,paid_at=now() where reference=p_reference;
  insert into public.admin_audit_logs(admin_id,action,target_table,target_id,details)
  values(recipient,case when item.amount_minor=0 then 'PROMO_REDEEMED' else 'PAYMENT_CONFIRMED' end,'subscriptions',subscription,
    jsonb_build_object('reference',p_reference,'amount_minor',item.amount_minor,'promo_id',item.promo_id));
  return 'paid';
end $$;

-- Service role only. Prices come from payment_plans, never from the browser.
create function public.create_paystack_order(p_user uuid,p_reference text,p_plan_key text,p_code text,p_payments_available boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare product public.payment_plans; wanted text; promo jsonb; promo_row uuid; redemption uuid;
  discount numeric(10,2):=0; total numeric(10,2); minor integer;
begin
  perform 1 from public.profiles where id=p_user for update;
  if not found then return jsonb_build_object('error','Sign in again to continue.'); end if;
  wanted:=case p_plan_key when 'thirty_day' then '30-Day Pass' when 'ninety_day' then '90-Day Success Plan'
    when 'master_180' then '180-Day Master Plan' when 'faculty_365' then '365-Day Faculty Pass' end;
  select * into product from public.payment_plans where name=wanted and is_active order by sort_order,created_at limit 1;
  if product.id is null or product.price_usd<=0 then return jsonb_build_object('error','This plan is not available.'); end if;
  total:=product.price_usd;

  if nullif(btrim(p_code),'') is not null then
    select id into promo_row from public.promo_codes where upper(btrim(code))=upper(btrim(p_code)) for update;
    promo:=public.validate_promo_code(p_code,p_plan_key,product.price_usd,p_user);
    if not (promo->>'valid')::boolean then return jsonb_build_object('error',promo->>'reason'); end if;
    discount:=(promo->>'discount_amount_usd')::numeric;
    total:=(promo->>'final_amount_usd')::numeric;
  end if;

  -- 11.34 GHS per USD matches the price shown in the app. GHS 1 is the provider minimum.
  minor:=case when total<=0 then 0 else greatest(100,round(total*1134))::integer end;
  if minor>0 and not p_payments_available then
    return jsonb_build_object('error','Mobile Money payments are not available yet. Please contact NurseFaculty support.');
  end if;

  if promo_row is not null then
    insert into public.promo_redemptions(promo_id,user_id,plan_key,plan_name,original_amount_usd,discount_amount_usd,
      final_amount_usd,status,provider,provider_reference)
    values(promo_row,p_user,p_plan_key,product.name,product.price_usd,discount,total,'applied',
      case when minor=0 then 'promo' else 'paystack' end,p_reference)
    returning id into redemption;
  end if;

  insert into public.paystack_orders(reference,user_id,plan_id,plan_key,plan_name,duration_days,original_usd,discount_usd,
    final_usd,amount_minor,promo_id,redemption_id)
  values(p_reference,p_user,product.id,p_plan_key,product.name,product.duration_days,product.price_usd,discount,total,
    minor,promo_row,redemption);

  if minor=0 then perform public.settle_paystack_order(p_reference,0,'GHS'); end if;

  return jsonb_build_object('amount_minor',minor,'activated',minor=0,'plan_name',product.name,
    'original_usd',product.price_usd,'discount_usd',discount,'final_usd',total,'code',promo->>'code','promo_id',promo_row);
end $$;

revoke all on function public.settle_paystack_order(text,integer,text),
  public.create_paystack_order(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.settle_paystack_order(text,integer,text),
  public.create_paystack_order(uuid,text,text,text,boolean) to service_role;
commit;
