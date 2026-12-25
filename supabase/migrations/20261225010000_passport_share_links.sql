-- Passport share links: the nurse chooses what is shown, every link expires and can be turned off.
-- Only a hash of the link token is stored. Signed-out visitors reach the data through view_shared_passport only.
begin;

create table if not exists public.passport_share_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  label text not null default '' check (length(label) <= 120),
  sections text[] not null check (cardinality(sections) > 0 and sections <@ array['summary','registration','qualification','employment','training','cpd']),
  show_numbers boolean not null default false,
  show_email boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  open_count integer not null default 0,
  last_opened_at timestamptz
);
create index if not exists passport_share_links_user on public.passport_share_links (user_id);

alter table public.passport_share_links enable row level security;
drop policy if exists passport_share_links_own on public.passport_share_links;
create policy passport_share_links_own on public.passport_share_links for select to authenticated using (user_id = auth.uid());
revoke all on public.passport_share_links from public, anon, authenticated;
grant select on public.passport_share_links to authenticated;
grant all on public.passport_share_links to service_role;

create or replace function public.create_passport_share(p_label text, p_sections text[], p_show_numbers boolean, p_show_email boolean, p_days integer)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_token text;
begin
  if auth.uid() is null then raise exception 'Sign in to share your Passport'; end if;
  if p_days is null or p_days not in (7, 30, 90) then raise exception 'Choose 7, 30 or 90 days'; end if;
  if (select count(*) from public.passport_share_links where user_id = auth.uid() and revoked_at is null and expires_at > now()) >= 20 then
    raise exception 'You already have 20 active links. Turn one off first.';
  end if;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.passport_share_links (user_id, token_hash, label, sections, show_numbers, show_email, expires_at)
  values (auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'), left(trim(coalesce(p_label, '')), 120), p_sections,
          coalesce(p_show_numbers, false), coalesce(p_show_email, false), now() + make_interval(days => p_days));
  return v_token;
end; $$;

create or replace function public.revoke_passport_share(p_id uuid) returns void language sql security definer set search_path = public as $$
  update public.passport_share_links set revoked_at = now() where id = p_id and user_id = auth.uid() and revoked_at is null;
$$;

-- Returns null for an unknown, ended or turned-off link. Only the chosen sections are ever put in the result.
create or replace function public.view_shared_passport(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  s public.passport_share_links%rowtype;
  u record;
  p public.passport_profiles%rowtype;
  result jsonb;
  year_start date := date_trunc('year', current_date)::date;
begin
  if p_token is null or length(p_token) <> 48 then return null; end if;
  update public.passport_share_links set open_count = open_count + 1, last_opened_at = now()
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null and expires_at > now()
    returning * into s;
  if s.id is null then return null; end if;

  select a.email, pr.full_name into u from auth.users a join public.profiles pr on pr.id = a.id
    where a.id = s.user_id and a.deleted_at is null and (a.banned_until is null or a.banned_until < now());
  if not found then return null; end if;
  select * into p from public.passport_profiles where user_id = s.user_id;

  result := jsonb_build_object(
    'name', coalesce(nullif(p.display_name, ''), u.full_name, ''),
    'professional_title', coalesce(p.professional_title, ''), 'country', coalesce(p.country, ''), 'specialty', coalesce(p.specialty, ''),
    'expires_at', s.expires_at, 'sections', to_jsonb(s.sections));
  if s.show_email then result := result || jsonb_build_object('email', u.email); end if;
  if 'summary' = any(s.sections) then result := result || jsonb_build_object('summary', coalesce(p.summary, '')); end if;
  if 'registration' = any(s.sections) then
    result := result || jsonb_build_object('registration', coalesce((select jsonb_agg(
      jsonb_build_object('id', r.id, 'regulator', r.regulator, 'jurisdiction', r.jurisdiction, 'category', r.category, 'status', r.status, 'expiry_date', r.expiry_date)
      || case when s.show_numbers then jsonb_build_object('registration_number', r.registration_number) else '{}'::jsonb end
      order by r.created_at) from public.passport_registrations r where r.user_id = s.user_id), '[]'::jsonb));
  end if;
  if 'qualification' = any(s.sections) then
    result := result || jsonb_build_object('qualification', coalesce((select jsonb_agg(
      jsonb_build_object('id', q.id, 'title', q.title, 'institution', q.institution, 'country', q.country, 'completed_on', q.completed_on)
      order by q.created_at) from public.passport_qualifications q where q.user_id = s.user_id), '[]'::jsonb));
  end if;
  if 'employment' = any(s.sections) then
    result := result || jsonb_build_object('employment', coalesce((select jsonb_agg(
      jsonb_build_object('id', e.id, 'role', e.role, 'employer', e.employer, 'department', e.department, 'country', e.country, 'start_date', e.start_date, 'end_date', e.end_date, 'description', e.description)
      order by e.created_at) from public.passport_employment e where e.user_id = s.user_id), '[]'::jsonb));
  end if;
  if 'training' = any(s.sections) then
    result := result || jsonb_build_object(
      'training', coalesce((select jsonb_agg(
        jsonb_build_object('id', t.id, 'name', t.name, 'provider', t.provider, 'certificate_ref', t.certificate_ref, 'issue_date', t.issue_date, 'expiry_date', t.expiry_date)
        order by t.created_at) from public.passport_trainings t where t.user_id = s.user_id), '[]'::jsonb),
      'certificates', coalesce((select jsonb_agg(
        jsonb_build_object('id', c.id, 'title', c.title, 'issued_at', c.issued_at) order by c.issued_at)
        from public.user_certificates c where c.user_id = s.user_id and c.status = 'active' and c.category is distinct from 'achievement'), '[]'::jsonb));
  end if;
  if 'cpd' = any(s.sections) then
    result := result || (select jsonb_build_object('cpd_hours', coalesce(sum(c.hours), 0), 'cpd_self_reported', coalesce(bool_or(c.source = 'external'), false))
      from public.cpd_records c where c.user_id = s.user_id and c.completed_on >= year_start and c.completed_on < year_start + interval '1 year');
  end if;
  return result;
end; $$;

revoke all on function public.create_passport_share(text, text[], boolean, boolean, integer) from public, anon;
revoke all on function public.revoke_passport_share(uuid) from public, anon;
revoke all on function public.view_shared_passport(text) from public;
grant execute on function public.create_passport_share(text, text[], boolean, boolean, integer) to authenticated;
grant execute on function public.revoke_passport_share(uuid) to authenticated;
grant execute on function public.view_shared_passport(text) to anon, authenticated;

commit;
