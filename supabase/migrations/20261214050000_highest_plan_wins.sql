-- When a learner holds several running passes, the highest one decides their access.
-- Previously the newest won, so a cheaper or free pass lowered a higher plan.
-- Only the ordering of each resolver changes.
begin;

create or replace function public.my_effective_access() returns jsonb language plpgsql stable
security definer set search_path=public as $$
declare paid public.subscriptions; complimentary public.access_grants; paid_key text;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into paid from public.subscriptions s where s.user_id=auth.uid() and s.status='active'
  and (s.current_period_end is null or s.current_period_end>now())
  and public.access_plan_key(s.plan_name)<>'free'
  order by case public.access_plan_key(s.plan_name) when 'faculty' then 4 when 'master' then 3 when 'pro' then 2 else 1 end desc,
   s.created_at desc,s.id limit 1;
 paid_key:=public.access_plan_key(paid.plan_name);
 if paid_key<>'free' then
  return jsonb_build_object('has_access',true,'source','paid_subscription','plan_key',paid_key,
   'plan_id',null,'starts_at',paid.created_at,'expires_at',paid.current_period_end);
 end if;
 if public.access_feature_enabled('complimentary_access') then
  select * into complimentary from public.access_grants g where g.user_id=auth.uid()
   and g.revoked_at is null and g.status in ('active','scheduled') and g.starts_at<=now() and g.expires_at>now()
   order by g.expires_at desc,g.id limit 1;
  if found then
   return jsonb_build_object('has_access',true,'source',complimentary.grant_type,'plan_key',complimentary.plan_key,
    'plan_id',complimentary.plan_id,'starts_at',complimentary.starts_at,'expires_at',complimentary.expires_at);
  end if;
 end if;
 return jsonb_build_object('has_access',false,'source','free','plan_key','free','plan_id',null,'starts_at',null,'expires_at',null);
end $$;

create or replace function public.subscription_level_of(p_user uuid)
returns integer language sql stable security definer set search_path=public as $$
  select coalesce((
    select max(case
      when lower(s.plan_name) similar to '%(365|faculty)%' then 4
      when lower(s.plan_name) similar to '%(180|master|premium)%' then 3
      when lower(s.plan_name) similar to '%(90|success|pro)%' then 2
      when lower(s.plan_name) similar to '%(30-day|30 day|starter|basic)%' then 1
      else 0 end)
    from public.subscriptions s
    where s.user_id=p_user and s.status='active' and (s.current_period_end is null or s.current_period_end>now())),0);
$$;

create or replace function public.current_subscription_level()
returns integer language sql stable security definer set search_path=public as $$
  select case when public.has_role(array['admin','super_admin']) then 4
    else public.subscription_level_of(auth.uid()) end;
$$;
commit;
