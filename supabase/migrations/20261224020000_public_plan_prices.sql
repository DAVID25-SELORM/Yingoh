-- Visitors can see what each plan costs before creating an account. Only the name, audience, price and
-- length of active plans are exposed; the plan table itself stays closed to signed-out visitors.
create or replace function public.public_plans()
returns table(name text, audience text, price_usd numeric, duration_days integer)
language sql stable security definer set search_path = public as $$
  select x.name, x.audience, x.price_usd, x.duration_days from (
    select distinct on (lower(p.audience), lower(trim(p.name)))
      p.name::text as name, p.audience::text as audience, p.price_usd::numeric as price_usd, p.duration_days::integer as duration_days, p.sort_order
    from public.payment_plans p
    where p.is_active
    order by lower(p.audience), lower(trim(p.name)), p.sort_order, p.created_at, p.id
  ) x order by x.sort_order;
$$;
revoke all on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;
