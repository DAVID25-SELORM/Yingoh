-- Admins may create, see and switch on/off the Payments → Promo Codes codes, as Super Admins can.
-- The new promotion system (benefit_type is not null) keeps its own rules. No delete access is added.
drop policy if exists "promos_admin_read" on public.promo_codes;
create policy "promos_admin_read" on public.promo_codes
  for select to authenticated
  using (public.has_role(array['admin']) and benefit_type is null);

drop policy if exists "promos_admin_insert" on public.promo_codes;
create policy "promos_admin_insert" on public.promo_codes
  for insert to authenticated
  -- An Admin's code is always recorded under their own name.
  with check (public.has_role(array['admin']) and benefit_type is null and created_by = auth.uid());

drop policy if exists "promos_admin_update" on public.promo_codes;
create policy "promos_admin_update" on public.promo_codes
  for update to authenticated
  using (public.has_role(array['admin']) and benefit_type is null)
  with check (public.has_role(array['admin']) and benefit_type is null);
