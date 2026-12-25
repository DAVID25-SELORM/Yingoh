// Applies the FULL migration chain to an isolated synthetic PostgreSQL (no credentials, host mounts or network),
// then checks Professional Passport privacy and reminders under the real security rules.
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

test('Passport records are private and expiry reminders are queued', { timeout: 900000 }, async () => {
  let container;
  try {
    container = await docker(['run', '--detach', '--rm', '--network', 'none', '--user', 'postgres', '--name', 'nclex-passport-' + randomUUID(),
      '--label', 'com.nursefaculty.test=passport', '--tmpfs', '/tmp:rw,mode=1777', '--entrypoint', 'sh', 'public.ecr.aws/supabase/postgres:17.6.1.167', '-c',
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

    await as(STUDENT, `insert into passport_profiles(display_name) values('Ama') on conflict (user_id) do update set display_name='Ama';
      insert into passport_registrations(regulator,category,registration_number,expiry_date) values('Council','Nurse','SECRET-1',current_date+90),('Council','Midwife','',current_date+38);
      insert into passport_qualifications(title) values('BSc Nursing');
      insert into passport_employment(role,employer) values('Staff Nurse','Hospital');
      insert into passport_trainings(name,expiry_date) values('Life support',current_date+7);`);
    const tables = ['passport_profiles','passport_registrations','passport_qualifications','passport_employment','passport_trainings'];
    for (const table of tables) {
      assert.notEqual(await as(STUDENT, `select count(*) from ${table};`), '0');
      for (const other of [STUDENT2, ADMIN, SUPER, INSTRUCTOR]) assert.equal(await as(other, `select count(*) from ${table};`), '0', `${table} is private to its owner`);
      await assert.rejects(sql(`set role anon; select * from ${table};`, 'fresh'), /permission denied/);
      await as(STUDENT2, `delete from ${table};`);
      assert.notEqual(await as(STUDENT, `select count(*) from ${table};`), '0', 'another user cannot delete');
    }
    await assert.rejects(as(STUDENT2, `insert into passport_qualifications(user_id,title) values('${STUDENT}','Fake');`), /row-level security/);
    await assert.rejects(as(STUDENT, `update passport_qualifications set user_id='${STUDENT2}';`), /row-level security/);
    await assert.rejects(as(STUDENT, `insert into passport_trainings(name,issue_date,expiry_date) values('x',current_date,current_date-1);`), /check constraint/);
    await assert.rejects(as(STUDENT, `select public.queue_learning_reminders();`), /permission denied/);

    const reminders = () => sql(`select string_agg(title||message||link, ';' order by message) from notifications where user_id='${STUDENT}' and title='Learning renewal reminder';`, 'fresh');
    await sql('select public.queue_learning_reminders(); select public.queue_learning_reminders();', 'fresh');
    const sent = await reminders();
    assert.equal(sent.split(';').length, 2, 'the 90-day and 7-day items, once each');
    assert.match(sent, /Nurse registration, Council/); assert.match(sent, /Life support/); assert.match(sent, /#\/Professional%20Passport/);
    assert.doesNotMatch(sent, /SECRET-1|Midwife/);

    await as(STUDENT, `update passport_profiles set reminders_enabled=false; insert into passport_trainings(name,expiry_date) values('Muted',current_date+30);`);
    await sql('select public.queue_learning_reminders();', 'fresh');
    assert.doesNotMatch(await reminders(), /Muted/);

    // Share links
    const anon = statement => sql(`set role anon; ${statement}`, 'fresh');
    const view = async token => JSON.parse(await anon(`select public.view_shared_passport('${token}');`) || 'null');
    const create = (who, sections, { numbers = false, email = false, days = 30 } = {}) =>
      as(who, `select public.create_passport_share('Hospital', array[${sections.map(s => `'${s}'`).join(',')}]::text[], ${numbers}, ${email}, ${days});`);

    const token = await create(STUDENT, ['registration', 'qualification']);
    assert.match(token, /^[a-f0-9]{48}$/);
    assert.equal(await sql(`select count(*) from passport_share_links where token_hash='${token}';`, 'fresh'), '0', 'only a hash is stored');
    const shared = await view(token);
    assert.equal(shared.name, 'Ama');
    assert.equal(shared.registration.length, 2);
    assert.equal(shared.qualification[0].title, 'BSc Nursing');
    assert.doesNotMatch(JSON.stringify(shared), /SECRET-1|@x\.com|Staff Nurse|Life support/, 'nothing that was not chosen');
    for (const key of ['email', 'summary', 'employment', 'training', 'certificates', 'cpd_hours']) assert.ok(!(key in shared), key);

    const full = await view(await create(STUDENT, ['summary', 'registration', 'employment', 'training', 'cpd'], { numbers: true, email: true, days: 7 }));
    assert.match(JSON.stringify(full), /SECRET-1/);
    assert.equal(full.email, `${STUDENT.slice(-4)}@x.com`);
    assert.equal(full.employment[0].role, 'Staff Nurse');
    assert.equal(full.cpd_hours, 0);

    const mine = () => as(STUDENT, `select string_agg(open_count::text, ',' order by created_at) from passport_share_links;`);
    assert.equal(await mine(), '1,1');
    for (const other of [STUDENT2, ADMIN, SUPER]) assert.equal(await as(other, 'select count(*) from passport_share_links;'), '0');
    await assert.rejects(anon('select * from passport_share_links;'), /permission denied/);
    await assert.rejects(anon(`select public.create_passport_share('x', array['summary'], false, false, 7);`), /permission denied/);
    await assert.rejects(as(STUDENT, `update passport_share_links set expires_at=now()+interval '10 years';`), /permission denied/);
    await assert.rejects(create(STUDENT, ['summary'], { days: 3650 }), /Choose 7, 30 or 90 days/);
    await assert.rejects(create(STUDENT, []), /check constraint/);
    await assert.rejects(create(STUDENT, ['passwords']), /check constraint/);

    assert.equal(await view('0'.repeat(48)), null);
    const id = await sql(`select id from passport_share_links order by created_at limit 1;`, 'fresh');
    await as(STUDENT2, `select public.revoke_passport_share('${id}');`);
    assert.notEqual(await view(token), null, 'only the owner can turn a link off');
    await as(STUDENT, `select public.revoke_passport_share('${id}');`);
    assert.equal(await view(token), null);
    const ended = await create(STUDENT, ['summary']);
    await sql(`update passport_share_links set expires_at=now()-interval '1 second' where revoked_at is null;`, 'fresh');
    assert.equal(await view(ended), null);
  } finally {
    if (container) await docker(['rm', '--force', container]).catch(() => {});
  }
});
