// Applies the FULL migration chain to an isolated synthetic PostgreSQL (no credentials, host mounts or network),
// then checks achievement badges, certificate issuing and the diagnostic form builder under the real security rules.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';

function docker(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', v => { out += v; }); child.stderr.on('data', v => { err += v; });
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve(out.trim()) : reject(new Error((out.match(/^MIGRATION .+$/gm)?.at(-1) ?? '') + '\n' + (err || out)))));
    child.stdin.on('error', () => {}); child.stdin.end(input);
  });
}
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const STUDENT = uid(1), STUDENT2 = uid(2), OUTSIDER = uid(3), INSTRUCTOR = uid(4), OTHER_INSTRUCTOR = uid(5), ADMIN = uid(6);
const ASSISTANT = uid(7);
const SUPER = '5b11d966-7566-4687-928d-0667ae9980cc'; // the id the form-builder script runs as
const COURSE = uid(100), OTHER_COURSE = uid(101);

test('badges, certificates and the diagnostic form builder', { timeout: 900000 }, async () => {
  let container;
  try {
    container = await docker(['run', '--detach', '--rm', '--network', 'none', '--user', 'postgres', '--name', 'nclex-cert-' + randomUUID(),
      '--label', 'com.nursefaculty.test=certificates', '--tmpfs', '/tmp:rw,mode=1777', '--entrypoint', 'sh', 'public.ecr.aws/supabase/postgres:17.6.1.167', '-c',
      "initdb -D /tmp/pg -U postgres -A trust --no-locale >/dev/null && exec postgres -D /tmp/pg -k /tmp -c listen_addresses='' -c fsync=off"]);
    assert.match(container, /^[a-f0-9]{64}$/);
    const sql = (input, database = 'postgres') => docker(['exec', '-i', container, 'psql', '-h', '/tmp', '-U', 'postgres', '-d', database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], input);
    for (let i = 0, ready = false; !ready && i < 80; i++) { try { await sql('select 1'); ready = true; } catch { await new Promise(r => setTimeout(r, 250)); } }
    await sql('create role anon;create role authenticated;create role service_role bypassrls;create database fresh;');
    await sql([
      'create schema auth;create schema extensions;',
      'alter database fresh set search_path=public,extensions;set search_path=public,extensions;',
      "create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz,invited_at timestamptz,encrypted_password text,last_sign_in_at timestamptz);",
      "create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('test.uid',true),''),nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub',''))::uuid $$;",
      "create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;",
      "create function auth.role() returns text language sql stable as $$ select current_user::text $$;",
      'grant usage on schema public,auth to authenticated,service_role;',
    ].join('\n'), 'fresh');
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const files = (await readdir(directory)).filter(f => f.endsWith('.sql')).sort();
    let script = 'set client_min_messages=warning;\nset search_path=public,extensions;\n';
    for (const file of files) script += '\\echo MIGRATION ' + file + '\n' + await readFile(new URL(file, directory), 'utf8') + '\n';
    await sql(script, 'fresh');

    const as = (who, statement) => sql(`set test.uid='${who}'; set role authenticated; ${statement}`, 'fresh');
    const names = { [STUDENT]: 'Ama Student', [STUDENT2]: 'Kofi Student', [OUTSIDER]: 'Out Sider', [INSTRUCTOR]: 'Ivy Instructor', [OTHER_INSTRUCTOR]: 'Otto Other', [ADMIN]: 'Ada Admin', [ASSISTANT]: 'Tess Assistant', [SUPER]: 'Sue Super' };
    const people = Object.entries(names);
    await sql(`
      insert into auth.users(id,email,email_confirmed_at) values ${people.map(([id]) => `('${id}','${id.slice(-4)}@x.com',now())`).join(',')};
      insert into profiles(id,email,full_name) values ${people.map(([id, n]) => `('${id}','${id.slice(-4)}@x.com','${n}')`).join(',')} on conflict (id) do update set full_name=excluded.full_name;
      insert into user_roles(user_id,role_id) select '${INSTRUCTOR}',id from roles where name='instructor';
      insert into user_roles(user_id,role_id) select '${OTHER_INSTRUCTOR}',id from roles where name='instructor';
      insert into user_roles(user_id,role_id) select '${ADMIN}',id from roles where name='admin';
      insert into user_roles(user_id,role_id) select '${SUPER}',id from roles where name='super_admin';
      insert into courses(id,title,course_code) values ('${COURSE}','Adult Health','ADH-1'),('${OTHER_COURSE}','Pharmacology','PH-1');
      insert into course_memberships(course_id,user_id,membership_role,status) values
        ('${COURSE}','${INSTRUCTOR}','course_owner','enrolled'),('${OTHER_COURSE}','${OTHER_INSTRUCTOR}','course_owner','enrolled'),('${COURSE}','${ASSISTANT}','teaching_assistant','enrolled'),
        ('${COURSE}','${STUDENT}','student','enrolled'),('${COURSE}','${STUDENT2}','student','removed');`, 'fresh');

    // ---- badges ----
    assert.equal(await as(STUDENT, `select public.award_my_badges()::text;`), '[]', 'nothing earned yet');
    await sql(`insert into user_progress(user_id,completed_questions,current_streak) values('${STUDENT}',620,30) on conflict (user_id) do update set completed_questions=620,current_streak=30;
      insert into exam_sessions(user_id,mode,status,question_ids,total_questions,correct_count,score_pct,pass_probability)
        values('${STUDENT}','timed','completed','[]'::jsonb,25,25,100,90);`, 'fresh');
    const first = JSON.parse(await as(STUDENT, `select public.award_my_badges()::text;`));
    assert.deepEqual([...first].sort(), ['completion', 'perfect_quiz', 'readiness', 'streak']);
    assert.equal(await as(STUDENT, `select public.award_my_badges()::text;`), '[]', 'each badge is awarded once');
    assert.equal(await as(STUDENT, `select count(*) from user_certificates where category='achievement';`), '4');
    assert.equal(await as(STUDENT, `select count(*) from notifications where title like 'Badge earned%';`), '4');
    await assert.rejects(sql(`set role anon; select public.award_my_badges();`, 'fresh'), /permission denied/);

    // ---- issuing and revoking ----
    const issue = (who, user, course, extra = {}) => as(who, `select public.issue_certificate('${user}','${course}','${extra.category ?? 'academic'}','${extra.title ?? 'Adult Health: Completion'}',${extra.grade ? `'${extra.grade}'` : 'null'},${extra.hours ?? 'null'});`);
    await assert.rejects(issue(STUDENT, STUDENT, COURSE), /Only this course/, 'a student cannot issue to themselves');
    await assert.rejects(issue(OTHER_INSTRUCTOR, STUDENT, COURSE), /Only this course/, 'another course\'s instructor cannot');
    await assert.rejects(issue(ASSISTANT, STUDENT, COURSE), /Only this course/, 'teaching assistants cannot issue');
    await assert.rejects(issue(INSTRUCTOR, OUTSIDER, COURSE), /not an enrolled student/);
    await assert.rejects(issue(INSTRUCTOR, STUDENT2, COURSE), /not an enrolled student/, 'removed students are not eligible');
    await assert.rejects(issue(INSTRUCTOR, STUDENT, COURSE, { category: 'achievement' }), /Choose Academic/);
    await assert.rejects(issue(INSTRUCTOR, STUDENT, COURSE, { title: 'ab' }), /3 to 150/);
    const certId = await issue(INSTRUCTOR, STUDENT, COURSE, { grade: 'Pass', hours: 12 });
    assert.match(certId, /^[0-9a-f-]{36}$/);
    await assert.rejects(issue(INSTRUCTOR, STUDENT, COURSE), /already has an active certificate/);
    assert.equal(await as(STUDENT, `select title||'|'||instructor_name||'|'||course_name||'|'||grade||'|'||credit_hours from user_certificates where id='${certId}';`),
      'Adult Health: Completion|Ivy Instructor|Adult Health|Pass|12.00');
    assert.equal(await as(STUDENT, `select count(*) from transcript_records where certificate_id='${certId}';`), '1');
    assert.equal(await as(STUDENT, `select count(*) from notifications where title='Certificate issued';`), '1');
    assert.equal(await as(OUTSIDER, `select count(*) from user_certificates where id='${certId}';`), '0', 'others cannot read it');
    assert.equal(await sql(`select count(*) from admin_audit_logs where action='CERTIFICATE_ISSUED';`, 'fresh'), '1');
    // the public verification page still works
    assert.match(await sql(`select is_verified from verify_certificate((select verification_code from user_certificates where id='${certId}')) limit 1;`, 'fresh'), /t/);

    const listing = JSON.parse(await as(INSTRUCTOR, `select public.course_certificates('${COURSE}')::text;`));
    assert.deepEqual(listing.students.map(s => s.name), ['Ama Student']);
    assert.equal(listing.certificates.length, 1);
    await assert.rejects(as(OTHER_INSTRUCTOR, `select public.course_certificates('${COURSE}');`), /Only this course/);
    assert.equal(JSON.parse(await as(ADMIN, `select public.course_certificates('${COURSE}')::text;`)).certificates.length, 1, 'admins see every course');

    await assert.rejects(as(OTHER_INSTRUCTOR, `select public.revoke_certificate('${certId}','mistake in grade');`), /Only this course/);
    await assert.rejects(as(INSTRUCTOR, `select public.revoke_certificate('${certId}','no');`), /reason/);
    await as(INSTRUCTOR, `select public.revoke_certificate('${certId}','Issued to the wrong student');`);
    assert.match(await as(STUDENT, `select status||'|'||revoke_reason from user_certificates where id='${certId}';`), /^revoked\|Issued to the wrong student/);
    assert.match(await sql(`select status from verify_certificate((select verification_code from user_certificates where id='${certId}')) limit 1;`, 'fresh'), /revoked/);
    // after a revocation the corrected certificate can be issued
    assert.match(await issue(INSTRUCTOR, STUDENT, COURSE, { grade: 'Distinction' }), /^[0-9a-f-]{36}$/);

    // ---- public plan prices ----
    const prices = await sql(`set role anon; select string_agg(name || '=' || price_usd::int, ', ') from public.public_plans();`, 'fresh');
    assert.match(prices, /Explorer Pass=0, 30-Day Pass=19, 90-Day Success Plan=49, 180-Day Master Plan=79, 365-Day Faculty Pass=129/);
    await assert.rejects(sql(`set role anon; select * from public.payment_plans;`, 'fresh'), /permission denied/, 'the plan table itself stays closed');

    // ---- earlier daily questions are closed ----
    const ids = (await sql(`select id from questions where status='published' and question_type='mcq' order by id limit 2;`, 'fresh')).split('\n');
    const delivery = (offset, question) => sql(`insert into daily_question_deliveries(user_id,question_id,scheduled_date,timezone,status,scheduled_for)
      values('${STUDENT}','${question}',(now() at time zone 'Africa/Accra')::date - ${offset},'Africa/Accra','sent',now()) returning id;`, 'fresh');
    const today = await delivery(0, ids[0]), yesterday = await delivery(1, ids[1]);
    assert.match(await as(STUDENT, `select public.get_daily_delivery('${today}')::text;`), /"prompt"/);
    await assert.rejects(as(STUDENT, `select public.get_daily_delivery('${yesterday}');`), /has closed/);
    await assert.rejects(as(STUDENT, `select public.answer_daily_delivery('${yesterday}', array['a']);`), /has closed/);
    await sql(`update daily_question_deliveries set answered_at=now(), selected_answer='{"ids":["a"]}', is_correct=false where id='${yesterday}';`, 'fresh');
    await assert.rejects(as(STUDENT, `select public.get_daily_delivery('${yesterday}');`), /has closed/, 'answered ones are closed too');

    // ---- diagnostic form builder ----
    const eligible = Number(await sql(`select count(*) from questions q where public.diagnostic_question_ok(q);`, 'fresh'));
    assert.ok(eligible > 200, `enough reviewed questions to build a form (${eligible})`);
    assert.equal(await sql(`select count(*) from questions where source_batch='diagnostic-calculations-01' and status='draft' and clinical_review_status='pending';`, 'fresh'), '10',
      'the ten calculation questions are drafts awaiting review');
    assert.equal(await sql(`select count(*) from questions q where source_batch='diagnostic-calculations-01' and public.diagnostic_question_ok(q);`, 'fresh'), '0', 'drafts cannot be used before review');
    assert.equal(await sql(`select string_agg(n::text,',' order by k) from (select correct_answer->'ids'->>0 k, count(*) n from questions where source_batch='diagnostic-calculations-01' group by 1) d;`, 'fresh'), '3,2,2,3', 'correct answers are spread over A to D');
    assert.equal(await sql(`select count(*) from questions q where source_batch='diagnostic-calculations-01' and (q.option_explanations->(q.correct_answer->'ids'->>0)->>'is_correct') = 'true' and (select count(*) from jsonb_each(q.option_explanations) e where e.value->>'is_correct' = 'true') = 1;`, 'fresh'), '10', 'explanations follow their options');
    const builder = await readFile(new URL('../supabase/content/build-diagnostic-draft.sql', import.meta.url), 'utf8');
    await sql(builder, 'fresh');
    await sql(builder, 'fresh'); // running it twice changes nothing
    assert.equal(await sql(`select count(*) from diagnostic_forms where name='NCLEX Readiness Diagnostic' and status='draft';`, 'fresh'), '1');
    const form = await sql(`select id from diagnostic_forms where name='NCLEX Readiness Diagnostic';`, 'fresh');
    const check = JSON.parse(await as(SUPER, `select public.admin_diagnostic_validate_form('${form}')::text;`));
    assert.deepEqual(check.parts, { A: 100, B: 30, D: 10 });
    assert.equal(check.valid, false, 'not publishable until the calculation questions are added');
    assert.equal(await sql(`select count(*) from (select question_id from diagnostic_items where form_id='${form}' group by 1 having count(*)>1) d;`, 'fresh'), '0', 'no question twice');
    assert.equal(await sql(`select count(distinct cj_step) from diagnostic_items where form_id='${form}' and part='B';`, 'fresh') >= '4', true, 'judgment items span several steps');

    // a reviewer approves the calculation questions; they are then added and the form validates
    await assert.rejects(as(STUDENT, `select public.review_question((select id from questions where source_batch='diagnostic-calculations-01' limit 1),'approved','https://example.org/ref');`), /Not authorized/);
    // approval needs a structured reference on the question, which the reviewer adds in Question Manager
    await assert.rejects(as(ADMIN, `select public.review_question(id,'approved','') from questions where source_batch='diagnostic-calculations-01' limit 1;`), /structured HTTPS clinical reference/);
    await sql(`update questions set reference_urls='[{"title":"Medication calculation reference","organization":"Test Authority","url":"https://example.org/ref","accessed_at":"2026-12-18"}]'::jsonb where source_batch='diagnostic-calculations-01';`, 'fresh');
    await as(ADMIN, `select public.review_question(id,'approved','') from questions where source_batch='diagnostic-calculations-01';`);
    assert.equal(await sql(`select count(*) from questions q where source_batch='diagnostic-calculations-01' and public.diagnostic_question_ok(q);`, 'fresh'), '10');
    const calc = (await sql(`select id from questions where source_batch='diagnostic-calculations-01' order by created_at, id;`, 'fresh')).split('\n');
    for (const [i, id] of calc.entries()) {
      await as(SUPER, `select public.admin_diagnostic_set_item('${form}',${131 + i},'${id}','C','Pharmacological and Parenteral Therapies','Medication Calculations',null,null);`);
    }
    const complete = JSON.parse(await as(SUPER, `select public.admin_diagnostic_validate_form('${form}')::text;`));
    assert.deepEqual(complete.problems, []);
    assert.equal(complete.valid, true);
    assert.deepEqual(complete.parts, { A: 100, B: 30, C: 10, D: 10 });
    await as(SUPER, `select public.admin_diagnostic_publish_form('${form}');`);
    assert.equal(await sql(`select status from diagnostic_forms where id='${form}';`, 'fresh'), 'published');
    assert.equal(await as(SUPER, `select public.admin_diagnostic_assign('${form}', array['${STUDENT}']::uuid[], 1);`), '1');
    assert.match(await as(STUDENT, `select public.start_diagnostic('${form}')::text;`), /^[0-9a-f-]{36}$/);
  } finally {
    if (container && /^[a-f0-9]{64}$/.test(container)) await docker(['stop', '--time', '1', container]);
  }
});
