begin;
-- 1. Learners on a chosen plan (or higher) join a chosen course without an enrollment link.
-- 2. Enrolled students are told about new assignments and reminded before they are due.

create table public.course_auto_enroll (
  course_id uuid primary key references public.courses(id) on delete cascade,
  min_level smallint not null check (min_level between 1 and 4),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.course_auto_enroll enable row level security;
revoke all on public.course_auto_enroll from anon,authenticated;
grant select on public.course_auto_enroll to authenticated;
create policy "auto_enroll_admin_read" on public.course_auto_enroll for select to authenticated
  using (public.has_role(array['admin','super_admin']));

-- Same plan ranking as current_subscription_level(), for any account.
create function public.subscription_level_of(p_user uuid) returns integer
language sql stable security definer set search_path=public as $$
  select coalesce((
    select case
      when lower(s.plan_name) similar to '%(365|faculty)%' then 4
      when lower(s.plan_name) similar to '%(180|master|premium)%' then 3
      when lower(s.plan_name) similar to '%(90|success|pro)%' then 2
      when lower(s.plan_name) similar to '%(30-day|30 day|starter|basic)%' then 1
      else 0 end
    from public.subscriptions s
    where s.user_id=p_user and s.status='active' and (s.current_period_end is null or s.current_period_end>now())
    order by s.created_at desc limit 1),0);
$$;
revoke all on function public.subscription_level_of(uuid) from public,anon,authenticated;

-- Removed, rejected and completed students are left as they are. A full course takes no more.
create function public.auto_enroll_learner(p_user uuid,p_course uuid default null) returns integer
language plpgsql security definer set search_path=public as $$
declare setting record; added integer:=0; rows_changed integer;
begin
  for setting in
    select a.course_id,c.max_students from public.course_auto_enroll a join public.courses c on c.id=a.course_id
    where c.archived_at is null and (p_course is null or a.course_id=p_course)
      and a.min_level<=public.subscription_level_of(p_user)
  loop
    if setting.max_students>0 and setting.max_students<=(select count(*) from public.course_memberships m
      where m.course_id=setting.course_id and m.membership_role='student' and m.status='enrolled') then continue; end if;
    insert into public.course_memberships as m(course_id,user_id,membership_role,status)
    values(setting.course_id,p_user,'student','enrolled')
    on conflict(course_id,user_id) do update set status='enrolled',updated_at=now()
      where m.membership_role='student' and m.status in ('invited','pending_approval');
    get diagnostics rows_changed=row_count;
    added:=added+rows_changed;
  end loop;
  return added;
end $$;
revoke all on function public.auto_enroll_learner(uuid,uuid) from public,anon,authenticated;

create function public.auto_enroll_on_subscription() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  -- A problem with a course must never undo a payment.
  begin
    perform public.auto_enroll_learner(new.user_id);
  exception when others then
    raise warning 'Automatic enrollment failed for %: %',new.user_id,sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.auto_enroll_on_subscription() from public,anon,authenticated;
create trigger subscriptions_auto_enroll after insert or update of status,plan_name,current_period_end
  on public.subscriptions for each row execute function public.auto_enroll_on_subscription();

-- Choosing a plan also enrolls people already on it. A null plan turns the setting off.
create function public.set_course_auto_enroll(p_course uuid,p_level integer) returns integer
language plpgsql security definer set search_path=public as $$
declare learner uuid; added integer:=0;
begin
  if auth.uid() is null or not public.has_role(array['admin','super_admin']) then
    raise exception 'Only an Admin or Super Admin can change automatic enrollment.'; end if;
  if not exists(select 1 from public.courses where id=p_course) then raise exception 'Course not found.'; end if;
  if p_level is null then delete from public.course_auto_enroll where course_id=p_course;
  else
    if p_level not between 1 and 4 then raise exception 'Choose a plan.'; end if;
    insert into public.course_auto_enroll(course_id,min_level,updated_by) values(p_course,p_level,auth.uid())
    on conflict(course_id) do update set min_level=excluded.min_level,updated_by=excluded.updated_by,updated_at=now();
    for learner in select distinct user_id from public.subscriptions
      where status='active' and (current_period_end is null or current_period_end>now()) loop
      added:=added+public.auto_enroll_learner(learner,p_course);
    end loop;
  end if;
  insert into public.admin_audit_logs(admin_id,action,target_table,target_id,details)
  values(auth.uid(),'COURSE_AUTO_ENROLL_SET','courses',p_course,jsonb_build_object('min_level',p_level,'enrolled',added));
  return added;
end $$;
revoke all on function public.set_course_auto_enroll(uuid,integer) from public,anon;
grant execute on function public.set_course_auto_enroll(uuid,integer) to authenticated;

-- Notices go only to students who can open Assignments (180-Day plan or higher).
create function public.notify_new_assignment() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if new.course_id is null or new.status='draft' then return null; end if;
  insert into public.notifications(user_id,title,message,type,link)
  select m.user_id,'New assignment',new.title||coalesce(' — due '||to_char(new.due_date,'DD Mon YYYY'),''),'info','/#/Assignments'
  from public.course_memberships m
  where m.course_id=new.course_id and m.membership_role='student' and m.status='enrolled'
    and public.subscription_level_of(m.user_id)>=3;
  return null;
end $$;
revoke all on function public.notify_new_assignment() from public,anon,authenticated;
create trigger assignments_notify after insert on public.assignments
  for each row execute function public.notify_new_assignment();

-- Once per student and assignment, in the two days before it is due, if nothing was handed in.
create function public.queue_assignment_reminders() returns integer
language plpgsql security definer set search_path=public as $$
declare r record; sent integer:=0;
begin
  for r in
    select m.user_id,a.id,a.title,a.due_date from public.assignments a
    join public.course_memberships m on m.course_id=a.course_id and m.membership_role='student' and m.status='enrolled'
    where a.status is distinct from 'draft' and a.due_date>now() and a.due_date<=now()+interval '48 hours'
      and public.subscription_level_of(m.user_id)>=3
      and not exists(select 1 from public.assignment_submissions s where s.assignment_id=a.id and s.user_id=m.user_id)
      and not exists(select 1 from public.learning_reminder_log l where l.user_id=m.user_id and l.source_id=a.id and l.kind='assignment' and l.due_on=a.due_date::date)
  loop
    insert into public.learning_reminder_log(user_id,source_id,kind,due_on) values(r.user_id,r.id,'assignment',r.due_date::date) on conflict do nothing;
    if found then
      insert into public.notifications(user_id,title,message,type,link)
      values(r.user_id,'Assignment due soon',r.title||' — due '||to_char(r.due_date,'DD Mon YYYY, HH24:MI'),'warning','/#/Assignments');
      sent:=sent+1;
    end if;
  end loop;
  return sent;
end $$;
revoke all on function public.queue_assignment_reminders() from public,anon,authenticated;
grant execute on function public.queue_assignment_reminders() to service_role;

do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('nursefaculty-assignment-reminders','0 8 * * *','select public.queue_assignment_reminders()');
  end if;
end $$;
commit;
