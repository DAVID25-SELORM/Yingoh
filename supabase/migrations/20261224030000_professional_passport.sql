-- Professional Passport records: private to their owner. No file uploads yet.
begin;

create table if not exists public.passport_profiles (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 120),
  professional_title text not null default '' check (length(professional_title) <= 120),
  country text not null default '' check (length(country) <= 80),
  specialty text not null default '' check (length(specialty) <= 120),
  summary text not null default '' check (length(summary) <= 1500),
  reminders_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.passport_registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  regulator text not null check (length(trim(regulator)) between 1 and 160),
  jurisdiction text not null default '' check (length(jurisdiction) <= 80),
  category text not null default '' check (length(category) <= 120),
  registration_number text not null default '' check (length(registration_number) <= 80),
  status text not null default '' check (status in ('', 'Active', 'Pending', 'Lapsed', 'Expired')),
  issue_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  check (expiry_date is null or issue_date is null or expiry_date >= issue_date)
);

create table if not exists public.passport_qualifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  institution text not null default '' check (length(institution) <= 160),
  country text not null default '' check (length(country) <= 80),
  completed_on date,
  created_at timestamptz not null default now()
);

create table if not exists public.passport_employment (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  role text not null check (length(trim(role)) between 1 and 160),
  employer text not null check (length(trim(employer)) between 1 and 160),
  department text not null default '' check (length(department) <= 120),
  country text not null default '' check (length(country) <= 80),
  start_date date,
  end_date date,
  description text not null default '' check (length(description) <= 1500),
  created_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.passport_trainings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  provider text not null default '' check (length(provider) <= 160),
  certificate_ref text not null default '' check (length(certificate_ref) <= 80),
  issue_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  check (expiry_date is null or issue_date is null or expiry_date >= issue_date)
);

do $$
declare t text;
begin
  foreach t in array array['passport_profiles','passport_registrations','passport_qualifications','passport_employment','passport_trainings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_own', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['passport_registrations','passport_qualifications','passport_employment','passport_trainings'] loop
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user', t);
  end loop;
end $$;

-- Same daily worker as before, plus licence and training expiry at 90, 30, 7 and 0 days.
create or replace function public.queue_learning_reminders() returns integer language plpgsql security definer set search_path=public as $$
declare r record; sent integer:=0;
begin
 for r in
   select user_id,id,'cpd'::text kind,title,expires_on due_on,'CPD Centre'::text destination from public.cpd_records where source='external' and expires_on between current_date and current_date+30
   union all
   select user_id,id,'competency',title,coalesce(expires_on,due_on),'Competencies' from public.competency_assignments where coalesce(expires_on,due_on) between current_date and current_date+30
   union all
   select user_id,id,'certificate',title,expires_at::date,'Certificates' from public.user_certificates where status='active' and expires_at::date between current_date and current_date+30
   union all
   select author_id,id,'content_review',title,next_review_on,'Learning Content' from public.learning_items where status='published' and next_review_on between current_date and current_date+30
   union all
   select x.user_id,x.id,'registration',trim(x.category||' registration, '||x.regulator),x.expiry_date,'Professional Passport' from public.passport_registrations x
     where x.expiry_date between current_date and current_date+90
       and not exists(select 1 from public.passport_profiles p where p.user_id=x.user_id and not p.reminders_enabled)
   union all
   select x.user_id,x.id,'training',x.name,x.expiry_date,'Professional Passport' from public.passport_trainings x
     where x.expiry_date between current_date and current_date+90
       and not exists(select 1 from public.passport_profiles p where p.user_id=x.user_id and not p.reminders_enabled)
 loop
   if r.due_on-current_date not in (0,7,30) and not (r.kind in ('registration','training') and r.due_on-current_date=90) then continue; end if;
   insert into public.learning_reminder_log(user_id,source_id,kind,due_on) values(r.user_id,r.id,r.kind,r.due_on) on conflict do nothing;
   if found then
     insert into public.notifications(user_id,title,message,type,link) values(r.user_id,'Learning renewal reminder',r.title||' — due '||r.due_on,'warning','/#/'||replace(r.destination,' ','%20'));
     sent:=sent+1;
   end if;
 end loop;
 return sent;
end; $$;
revoke all on function public.queue_learning_reminders() from public,anon,authenticated;
grant execute on function public.queue_learning_reminders() to service_role;

commit;
