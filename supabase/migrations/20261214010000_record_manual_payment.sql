begin;
-- Record a payment received outside the app (cash, bank transfer, direct Mobile Money):
-- activates the plan and writes the invoice, transaction and audit entry together.

-- The same receipt reference can never be entered twice.
create unique index if not exists billing_transactions_manual_reference
  on public.billing_transactions(upper(btrim(provider_reference))) where provider='manual';

-- Finance can record payments, so Finance must be able to see the invoices.
drop policy if exists "invoices_finance_read" on public.invoices;
create policy "invoices_finance_read" on public.invoices
  for select to authenticated using (public.has_role(array['finance']));

create function public.admin_record_manual_payment(
  p_email text,p_plan uuid,p_amount numeric,p_currency text,p_method text,p_reference text,p_paid_on date
) returns jsonb language plpgsql security definer set search_path=public as $$
declare actor uuid:=auth.uid(); recipient uuid; matches integer; product public.payment_plans;
  reference text:=btrim(coalesce(p_reference,'')); paid timestamptz; amount_usd numeric(10,2);
  ends timestamptz; subscription uuid; invoice uuid:=gen_random_uuid();
begin
  if actor is null or not public.has_role(array['finance','super_admin']) then raise exception 'Only a Super Admin or Finance can record payments.'; end if;
  select count(*) into matches from public.profiles where lower(email)=lower(btrim(p_email));
  if matches<>1 then raise exception 'No single account uses that email address.'; end if;
  select id into recipient from public.profiles where lower(email)=lower(btrim(p_email)) for update;
  select * into product from public.payment_plans where id=p_plan and is_active and price_usd>0;
  if product.id is null then raise exception 'Choose an active paid plan.'; end if;
  if p_amount is null or p_amount<=0 or p_amount>1000000 or p_amount<>round(p_amount,2) then
    raise exception 'Enter an amount greater than zero, with no more than two decimal places.'; end if;
  if p_currency is null or p_currency not in ('GHS','USD') then raise exception 'Choose GHS or USD.'; end if;
  if p_method is null or p_method not in ('cash','bank_transfer','mobile_money','other') then raise exception 'Choose how the payment was made.'; end if;
  if length(reference) not between 3 and 100 then raise exception 'Enter a receipt or transaction reference (3 to 100 characters).'; end if;
  if p_paid_on is null or p_paid_on>current_date then raise exception 'The payment date cannot be in the future.'; end if;
  if exists(select 1 from public.billing_transactions where provider='manual' and upper(btrim(provider_reference))=upper(reference)) then
    raise exception 'That reference has already been recorded.'; end if;

  paid:=case when p_paid_on=current_date then now() else p_paid_on::timestamptz end;
  -- Reports total in USD; the transaction keeps the amount actually received.
  amount_usd:=case when p_currency='USD' then p_amount else round(p_amount/11.34,2) end;

  -- Remaining time on the same plan is carried forward; other subscriptions are left alone.
  select greatest(now(),coalesce(max(current_period_end),now())) into ends from public.subscriptions
  where user_id=recipient and status='active' and plan_name=product.name;
  ends:=ends+make_interval(days=>product.duration_days);
  insert into public.subscriptions(user_id,plan_name,status,provider,provider_reference,current_period_end)
  values(recipient,product.name,'active','manual',reference,ends) returning id into subscription;

  insert into public.invoices(id,user_id,plan_id,amount_usd,subtotal_usd,currency,status,payment_method,payment_reference,
    provider_reference,invoice_number,receipt_email,paid_at,notes)
  values(invoice,recipient,product.id,amount_usd,amount_usd,'USD','paid',p_method,reference,reference,
    'NF-'||upper(substr(invoice::text,1,8)),lower(btrim(p_email)),paid,'Recorded manually: '||p_currency||' '||p_amount);
  insert into public.billing_transactions(invoice_id,user_id,amount,currency,provider,provider_reference,payment_method,status,paid_at)
  values(invoice,recipient,p_amount,p_currency,'manual',reference,p_method,'paid',paid);
  insert into public.admin_audit_logs(admin_id,action,target_table,target_id,details)
  values(actor,'MANUAL_PAYMENT_RECORDED','subscriptions',subscription,jsonb_build_object('user_id',recipient,
    'plan_name',product.name,'amount',p_amount,'currency',p_currency,'method',p_method,'reference',reference));
  return jsonb_build_object('subscription_id',subscription,'invoice_id',invoice,'plan_name',product.name,'expires_at',ends);
end $$;

revoke all on function public.admin_record_manual_payment(text,uuid,numeric,text,text,text,date) from public,anon;
grant execute on function public.admin_record_manual_payment(text,uuid,numeric,text,text,text,date) to authenticated;
commit;
