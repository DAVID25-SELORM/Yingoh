-- Achievement badges are awarded automatically, and course staff can issue and revoke certificates.
-- Badges: each is earned once per learner. Certificates: staff can only act on their own courses
-- (admins on all), and only for students enrolled in that course.
begin;

-- One badge of each kind per learner, even if two screens ask at the same moment.
create unique index if not exists user_certificates_one_badge
  on public.user_certificates (user_id, type)
  where category = 'achievement' and coalesce(metadata->>'badge', '') = 'true';

-- Only a course's owner or co-instructor (or an Admin) may issue or revoke its certificates; teaching assistants may not.
create or replace function public.can_issue_certificates(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(array['admin', 'super_admin']) or exists (
    select 1 from public.course_memberships m
    where m.course_id = p_course and m.user_id = auth.uid() and m.status = 'enrolled'
      and m.membership_role in ('course_owner', 'co_instructor'));
$$;

create or replace function public.award_my_badges() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  awarded jsonb := '[]'::jsonb;
  progress record;
  answered integer;
  def record;
  earned boolean;
  code text;
  stamp timestamptz := now();
begin
  if me is null then raise exception 'Sign in to see your achievements'; end if;

  select coalesce(max(completed_questions), 0) as questions, coalesce(max(current_streak), 0) as streak
    into progress from public.user_progress where user_id = me;
  select count(*) into answered from public.attempts where user_id = me;

  for def in
    select * from (values
      ('readiness',   'NCLEX Readiness',        'Pass probability reached 85% or higher.'),
      ('completion',  'Question Bank Champion', 'Completed 500 or more practice questions.'),
      ('streak',      '30-Day Study Streak',    'Studied for 30 days in a row.'),
      ('attendance',  'Live Session Attendance','Attended 5 or more live sessions.'),
      ('perfect_quiz','Perfect Quiz',           'Scored 100% on a quiz of 10 or more questions.')
    ) as t(type, title, detail)
  loop
    if exists (select 1 from public.user_certificates c
               where c.user_id = me and c.type = def.type and c.category = 'achievement'
                 and coalesce(c.metadata->>'badge', '') = 'true') then
      continue;
    end if;

    earned := case def.type
      when 'readiness' then exists (select 1 from public.exam_sessions s
        where s.user_id = me and s.status = 'completed' and coalesce(s.pass_probability, 0) >= 85 and coalesce(s.correct_count, 0) >= 20)
      when 'completion' then greatest(progress.questions, answered) >= 500
      when 'streak' then progress.streak >= 30
      when 'attendance' then (select count(*) from public.attendance a where a.user_id = me) >= 5
      when 'perfect_quiz' then exists (select 1 from public.exam_sessions s
        where s.user_id = me and s.status = 'completed' and s.mode <> 'cat' and s.score_pct = 100 and coalesce(s.correct_count, 0) >= 10)
      else false end;
    if not earned then continue; end if;

    code := 'NF-' || upper(replace(gen_random_uuid()::text, '-', ''));
    insert into public.user_certificates(user_id, type, category, title, metadata, issued_at, verification_code, certificate_number,
      verification_url, qr_payload, status)
    values (me, def.type, 'achievement', def.title, jsonb_build_object('badge', 'true', 'detail', def.detail), stamp, code, code,
      'https://nursefaculty.org/#/VerifyCertificate/' || code, 'https://nursefaculty.org/#/VerifyCertificate/' || code, 'active')
    on conflict do nothing;
    if found then
      insert into public.notifications(user_id, title, message, type, link)
      values (me, 'Badge earned: ' || def.title, def.detail, 'success', '/#/Certificates');
      awarded := awarded || to_jsonb(def.type);
    end if;
  end loop;
  return awarded;
end $$;

create or replace function public.issue_certificate(
  p_user uuid, p_course uuid, p_category text, p_title text, p_grade text default null, p_hours numeric default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  course public.courses%rowtype;
  issuer text;
  cert uuid;
  code text := 'NF-' || upper(replace(gen_random_uuid()::text, '-', ''));
  clean_title text := btrim(coalesce(p_title, ''));
begin
  if actor is null or not public.can_issue_certificates(p_course) then
    raise exception 'Only this course''s instructors or an Admin can issue certificates';
  end if;
  if p_category not in ('academic', 'professional', 'attendance') then raise exception 'Choose Academic, Professional or Attendance'; end if;
  if length(clean_title) not between 3 and 150 then raise exception 'The certificate title must be 3 to 150 characters'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 1000) then raise exception 'Credit hours must be between 0 and 1000'; end if;
  select * into course from public.courses where id = p_course;
  if not found then raise exception 'Course not found'; end if;
  if not exists (select 1 from public.course_memberships m where m.course_id = p_course and m.user_id = p_user
                 and m.membership_role = 'student' and m.status in ('enrolled', 'completed')) then
    raise exception 'This person is not an enrolled student of this course';
  end if;
  if exists (select 1 from public.user_certificates c where c.user_id = p_user and c.course_id = p_course
             and c.category = p_category and lower(c.title) = lower(clean_title) and c.status = 'active') then
    raise exception 'This student already has an active certificate with this title';
  end if;
  select coalesce(nullif(btrim(full_name), ''), email) into issuer from public.profiles where id = actor;

  insert into public.user_certificates(user_id, type, category, title, course_id, course_name, instructor_name, completion_date,
    grade, credit_hours, issued_at, status, verification_code, certificate_number, verification_url, qr_payload, metadata)
  values (p_user, p_category, p_category, clean_title, p_course, course.title, issuer, current_date,
    nullif(btrim(p_grade), ''), p_hours, now(), 'active', code, code,
    'https://nursefaculty.org/#/VerifyCertificate/' || code, 'https://nursefaculty.org/#/VerifyCertificate/' || code,
    jsonb_build_object('issued_by', actor))
  returning id into cert;

  insert into public.transcript_records(user_id, course_id, certificate_id, course_name, grade, credit_hours, status, completed_at)
  values (p_user, p_course, cert, course.title, nullif(btrim(p_grade), ''), p_hours, 'completed', now());

  insert into public.notifications(user_id, title, message, type, link)
  values (p_user, 'Certificate issued', clean_title || ' for ' || course.title, 'success', '/#/Certificates');
  insert into public.admin_audit_logs(admin_id, action, target_table, target_id, details)
  values (actor, 'CERTIFICATE_ISSUED', 'user_certificates', cert, jsonb_build_object('user_id', p_user, 'course_id', p_course, 'category', p_category));
  return cert;
end $$;

create or replace function public.revoke_certificate(p_certificate uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare actor uuid := auth.uid(); cert public.user_certificates%rowtype;
begin
  select * into cert from public.user_certificates where id = p_certificate for update;
  if not found then raise exception 'Certificate not found'; end if;
  if actor is null or cert.course_id is null or not public.can_issue_certificates(cert.course_id) then
    raise exception 'Only this course''s instructors or an Admin can revoke certificates';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Give a reason of at least 5 characters'; end if;
  if cert.status = 'revoked' then return; end if;
  update public.user_certificates set status = 'revoked', revoked_at = now(), revoked_by = actor,
    revoke_reason = btrim(p_reason), updated_at = now() where id = p_certificate;
  insert into public.admin_audit_logs(admin_id, action, target_table, target_id, details)
  values (actor, 'CERTIFICATE_REVOKED', 'user_certificates', p_certificate, jsonb_build_object('reason', btrim(p_reason)));
end $$;

create or replace function public.course_certificates(p_course uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_issue_certificates(p_course) then
    raise exception 'Only this course''s instructors or an Admin can see its certificates';
  end if;
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(btrim(p.full_name), ''), p.email), 'email', p.email)
        order by coalesce(nullif(btrim(p.full_name), ''), p.email))
      from public.course_memberships m join public.profiles p on p.id = m.user_id
      where m.course_id = p_course and m.membership_role = 'student' and m.status in ('enrolled', 'completed')), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'student', coalesce(nullif(btrim(p.full_name), ''), p.email),
        'title', c.title, 'category', c.category, 'status', c.status, 'issued_at', c.issued_at, 'number', c.certificate_number)
        order by c.issued_at desc)
      from public.user_certificates c join public.profiles p on p.id = c.user_id where c.course_id = p_course), '[]'::jsonb));
end $$;

revoke all on function public.can_issue_certificates(uuid), public.award_my_badges(), public.issue_certificate(uuid, uuid, text, text, text, numeric),
  public.revoke_certificate(uuid, text), public.course_certificates(uuid) from public, anon;
grant execute on function public.award_my_badges(), public.issue_certificate(uuid, uuid, text, text, text, numeric),
  public.revoke_certificate(uuid, text), public.course_certificates(uuid) to authenticated;
commit;
