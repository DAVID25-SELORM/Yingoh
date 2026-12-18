// Applies the FULL migration chain to an isolated synthetic PostgreSQL (no credentials, host mounts or network),
// then exercises validate_promo_code exactly as the checkout does: as a signed-in learner and as the
// service role used by create-paystack-order. Codes mirror the production list (YINGOH10, NCLEX25, NEWSTUDENT, NURSE10).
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
const LEARNER = uid(1), NEWBIE = uid(2), EXISTING = uid(3), SUPER = uid(4), ADMIN = uid(5);

test('legacy promo codes validate correctly through the full migration chain', { timeout: 900000 }, async () => {
  let container;
  try {
    container = await docker(['run', '--detach', '--rm', '--network', 'none', '--user', 'postgres', '--name', 'nclex-promo-' + randomUUID(),
      '--label', 'com.nursefaculty.test=promo-legacy', '--tmpfs', '/tmp:rw,mode=1777', '--entrypoint', 'sh', 'public.ecr.aws/supabase/postgres:17.6.1.167', '-c',
      "initdb -D /tmp/pg -U postgres -A trust --no-locale >/dev/null && exec postgres -D /tmp/pg -k /tmp -c listen_addresses='' -c fsync=off"]);
    assert.match(container, /^[a-f0-9]{64}$/);
    const sql = (input, database = 'postgres') => docker(['exec', '-i', container, 'psql', '-h', '/tmp', '-U', 'postgres', '-d', database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], input);
    for (let i = 0, ready = false; !ready && i < 80; i++) { try { await sql('select 1'); ready = true; } catch { await new Promise(r => setTimeout(r, 250)); } }
    await sql('create role anon;create role authenticated;create role service_role bypassrls;create database fresh;');
    await sql([
      'create schema auth;create schema extensions;',
      'alter database fresh set search_path=public,extensions;set search_path=public,extensions;',
      "create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz,invited_at timestamptz,encrypted_password text,last_sign_in_at timestamptz);",
      "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;",
      "create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;",
      "create function auth.role() returns text language sql stable as $$ select current_user::text $$;",
      'grant usage on schema public,auth to authenticated,service_role;',
    ].join('\n'), 'fresh');
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const files = (await readdir(directory)).filter(f => f.endsWith('.sql')).sort();
    let script = 'set client_min_messages=warning;\nset search_path=public,extensions;\n';
    for (const file of files) script += '\\echo MIGRATION ' + file + '\n' + await readFile(new URL(file, directory), 'utf8') + '\n';
    await sql(script, 'fresh');

    // Production-like data: the three starter codes + one custom code, and a learner who already subscribed.
    await sql(`
      insert into auth.users(id,email,email_confirmed_at) values('${LEARNER}','l@x.com',now()),('${NEWBIE}','n@x.com',now()),('${EXISTING}','e@x.com',now());
      insert into profiles(id,email,full_name) values('${LEARNER}','l@x.com','L'),('${NEWBIE}','n@x.com','N'),('${EXISTING}','e@x.com','E') on conflict do nothing;
      insert into subscriptions(user_id,plan_name,status,current_period_end) values('${EXISTING}','30-Day Pass','active',now()+interval '10 days');
      delete from promo_codes;
      insert into promo_codes(code,name,discount_pct,max_uses,expires_at) values
        ('NCLEX25','NCLEX25',25,100,'2026-09-22T00:00:00Z'),('NEWSTUDENT','NEWSTUDENT',50,200,'2026-07-24T00:00:00Z');
      insert into promo_codes(code,name,discount_pct) values('YINGOH10','YINGOH10',10),('NURSE10','NURSE10',10);
      insert into promo_codes(code,name,discount_type,discount_value,discount_pct,max_uses,applies_to_plans) values('ONLY90','ONLY90','percentage',20,20,1,array['ninety_day']);
      insert into promo_codes(code,name,discount_type,discount_value,max_per_user,eligibility) values('NEWONLY','NEWONLY','fixed_amount',5,1,'new_users');
      insert into promo_codes(code,name,discount_type,discount_value,minimum_purchase_usd) values('BIGSPEND','BIGSPEND','fixed_amount',5,100);
      insert into promo_codes(code,name,is_active,discount_pct) values('OFFCODE','OFFCODE',false,10);
    `, 'fresh');

    const validate = async (who, code, plan = 'thirty_day', amount = 19, asService = false) => {
      const role = asService ? 'service_role' : 'authenticated';
      const out = await sql(`set test.uid='${who ?? ''}'; set role ${role};
        select public.validate_promo_code('${code}','${plan}',${amount},${who ? `'${who}'::uuid` : 'null'})::text;`, 'fresh');
      return JSON.parse(out.split('\n').filter(l => l.startsWith('{')).at(-1));
    };

    // the codes from the production screenshot
    const yingoh = await validate(LEARNER, 'YINGOH10');
    assert.equal(yingoh.valid, true); assert.equal(yingoh.discount_amount_usd, 1.9); assert.equal(yingoh.final_amount_usd, 17.1);
    assert.equal((await validate(LEARNER, 'nurse10')).valid, true, 'lookup is case-insensitive');
    assert.equal((await validate(LEARNER, ' NURSE10 ')).valid, true, 'surrounding spaces are ignored');
    assert.deepEqual([(await validate(LEARNER, 'NCLEX25')).reason, (await validate(LEARNER, 'NEWSTUDENT')).reason], ['Promo code has expired.', 'Promo code has expired.']);
    // checkout runs the same check as the service role (create-paystack-order)
    const asService = await validate(LEARNER, 'YINGOH10', 'thirty_day', 19, true);
    assert.equal(asService.valid, true); assert.equal(asService.final_amount_usd, 17.1);
    // rules
    assert.equal((await validate(LEARNER, 'DOESNOTEXIST')).reason, 'Promo code does not exist.');
    assert.equal((await validate(LEARNER, 'OFFCODE')).reason, 'Promo code is inactive.');
    assert.equal((await validate(LEARNER, 'ONLY90', 'thirty_day')).reason, 'Promo code is not valid for this subscription plan.');
    assert.equal((await validate(LEARNER, 'ONLY90', 'ninety_day', 49)).valid, true);
    assert.equal((await validate(LEARNER, 'BIGSPEND')).reason, 'Promo code requires a higher purchase amount.');
    assert.equal((await validate(NEWBIE, 'NEWONLY')).valid, true);
    assert.equal((await validate(EXISTING, 'NEWONLY')).reason, 'Promo code is only for new subscribers.');
    // no sign-in: the learner-facing apply step needs a session, anon cannot call it at all
    await assert.rejects(sql(`set role anon; select public.validate_promo_code('YINGOH10','thirty_day',19,null);`, 'fresh'), /permission denied/);
    // ---- creating a code exactly as the admin form does (generated code, date-only fields), under the real security rules ----
    await sql(`
      insert into auth.users(id,email,email_confirmed_at) values('${SUPER}','s@x.com',now()),('${ADMIN}','a@x.com',now());
      insert into profiles(id,email,full_name) values('${SUPER}','s@x.com','S'),('${ADMIN}','a@x.com','A') on conflict do nothing;
      insert into user_roles(user_id,role_id) select '${SUPER}',id from roles where name='super_admin';
      insert into user_roles(user_id,role_id) select '${ADMIN}',id from roles where name='admin';`, 'fresh');
    const formInsert = (who, code, extra = '') => sql(`set test.uid='${who}'; set role authenticated;
      insert into promo_codes(code,name,description,discount_type,discount_value,discount_amount,discount_pct,applies_to_plans,valid_from,max_uses,max_per_user,eligibility,minimum_purchase_usd,expires_at,is_active,used_count,created_by)
      values('${code}','${code}',null,'percentage',15,15,15,array[]::text[],null,null,1,'all',null,${extra || 'null'},true,0,'${SUPER}') returning code;`, 'fresh');
    const created = await formInsert(SUPER, 'NF-7K3M9Q');
    assert.match(created, /NF-7K3M9Q/, 'a super admin can create a generated code');
    const generated = await validate(LEARNER, 'NF-7K3M9Q');
    assert.equal(generated.valid, true, JSON.stringify(generated)); assert.equal(generated.discount_amount_usd, 2.85); assert.equal(generated.final_amount_usd, 16.15);
    assert.equal((await validate(LEARNER, 'nf-7k3m9q')).valid, true, 'generated codes work in any letter case');
    assert.equal((await validate(NEWBIE, 'NF-7K3M9Q', 'ninety_day', 49, true)).final_amount_usd, 41.65, 'and for the service role at checkout');
    // a code whose expiry is a plain date (as the form saves it) stops working at the START of that day
    await formInsert(SUPER, 'NF-DATED2', "'2026-12-31'");
    assert.equal((await sql(`select expires_at::text from promo_codes where code='NF-DATED2'`, 'fresh')).trim().startsWith('2026-12-31 00:00:00'), true);
    // an admin can create, see and switch codes, but only under their own name; learners still cannot
    const adminInsert = (who, code, author = who) => sql(`set test.uid='${who}'; set role authenticated;
      insert into promo_codes(code,name,discount_type,discount_value,created_by) values('${code}','${code}','percentage',100,'${author}') returning code;`, 'fresh');
    assert.match(await adminInsert(ADMIN, 'NF-ADMINX'), /NF-ADMINX/);
    await assert.rejects(adminInsert(ADMIN, 'NF-FORGED', SUPER), /row-level security/i);
    await assert.rejects(adminInsert(LEARNER, 'NF-LEARNR'), /row-level security/i);
    const asUser = (who, statement) => sql(`set test.uid='${who}'; set role authenticated; ${statement}`, 'fresh');
    assert.equal(await asUser(ADMIN, `select count(*) from promo_codes where code in ('NF-7K3M9Q','NF-ADMINX');`), '2');
    assert.equal(await asUser(ADMIN, `update promo_codes set is_active=false where code='NF-ADMINX' returning code;`), 'NF-ADMINX');
    assert.equal(await asUser(LEARNER, `update promo_codes set is_active=true where code='NF-ADMINX' returning code;`), '');
    assert.equal(await asUser(ADMIN, `delete from promo_codes where code='NF-ADMINX' returning code;`), '', 'admins cannot delete codes');
    // duplicates are rejected by the unique rule, in any case or spacing
    await assert.rejects(formInsert(SUPER, 'nf-7k3m9q'), /duplicate|unique/i);

    // a code created with the NEW promotion system is not usable in the legacy checkout
    await sql(`insert into promo_codes(code,name,discount_pct,benefit_type,benefit_units) values('NEWSTYLE','NEWSTYLE',10,'percentage_discount',1000);`, 'fresh');
    assert.equal((await validate(LEARNER, 'NEWSTYLE')).reason, 'Use the new promotion checkout for this code.');

    // ---- Paystack checkout against the real billing tables: discounted payment, then a free code ----
    const service = async (statement) => (await sql(`set test.uid=''; set role service_role; ${statement}`, 'fresh')).split('\n').at(-1);
    const paid = JSON.parse(await service(`select public.create_paystack_order('${LEARNER}','ref-paid','thirty_day','NF-7K3M9Q',true)::text;`));
    assert.equal(paid.amount_minor, 18314, JSON.stringify(paid));
    assert.equal(await service(`select public.settle_paystack_order('ref-paid',18314,'GHS');`), 'paid');
    await sql(`insert into promo_codes(code,name,discount_type,discount_value) values('FREE100','FREE100','percentage',100);`, 'fresh');
    const free = JSON.parse(await service(`select public.create_paystack_order('${NEWBIE}','ref-free','ninety_day','FREE100',false)::text;`));
    assert.equal(free.activated, true, JSON.stringify(free));
    assert.equal(await sql(`select count(*)||','||count(*) filter (where provider='promo') from subscriptions where provider_reference in ('ref-paid','ref-free');`, 'fresh'), '2,1');
    assert.equal(await sql(`select count(*) from billing_transactions where provider_reference='ref-paid' and status='paid';`, 'fresh'), '1');
    assert.equal((await validate(LEARNER, 'NF-7K3M9Q')).reason, 'You have already used this promo code.');
    // a signed-in learner cannot check eligibility as somebody else
    const spoofed = await sql(`set test.uid='${LEARNER}'; set role authenticated; select public.validate_promo_code('NF-7K3M9Q','thirty_day',19,'${EXISTING}')::text;`, 'fresh');
    assert.match(spoofed, /already used/);

    // ---- manual payments, under the real security rules and billing tables ----
    const record = (who, reference, extra = {}) => sql(`set test.uid='${who}'; set role authenticated;
      select public.admin_record_manual_payment('${extra.email ?? ' E@X.com '}',(select id from payment_plans where name='30-Day Pass' and is_active limit 1),
      ${extra.amount ?? 215.46},'GHS','cash','${reference}',current_date)::text;`, 'fresh');
    await assert.rejects(record(ADMIN, 'RCPT-1'), /Only a Super Admin or Finance/);
    await assert.rejects(record(LEARNER, 'RCPT-1'), /Only a Super Admin or Finance/);
    await assert.rejects(record(SUPER, 'RCPT-1', { email: 'nobody@x.com' }), /No single account/);
    await assert.rejects(record(SUPER, 'RCPT-1', { amount: 0 }), /greater than zero/);
    assert.match(await record(SUPER, 'RCPT-1'), /30-Day Pass/);
    await assert.rejects(record(SUPER, ' rcpt-1 '), /already been recorded/);
    // 10 days left on the same plan + 30 new days
    assert.equal(await sql(`select round(extract(epoch from current_period_end-now())/86400) from subscriptions where provider='manual'`, 'fresh'), '40');
    assert.equal(await sql(`select i.amount_usd::text||' '||t.currency||' '||t.amount::text from invoices i join billing_transactions t on t.invoice_id=i.id where t.provider='manual'`, 'fresh'), '19.00 GHS 215.46');
    await sql(`insert into user_roles(user_id,role_id) select '${NEWBIE}',id from roles where name='finance';`, 'fresh');
    assert.match(await record(NEWBIE, 'RCPT-2'), /30-Day Pass/);
    assert.equal(await sql(`set test.uid='${NEWBIE}'; set role authenticated; select count(*)>0 from invoices where user_id='${EXISTING}';`, 'fresh'), 't', 'Finance can see invoices');

    // ---- reply and view counts, saved by the database for ordinary members ----
    const member = (who, statement) => sql(`set test.uid='${who}'; set role authenticated; ${statement}`, 'fresh');
    await sql(`insert into forum_threads(id,title,content,author_id) values('00000000-0000-0000-0000-0000000000f1','t','c','${SUPER}');
      insert into video_lessons(id,title,topic,video_url,is_published) values('00000000-0000-0000-0000-0000000000f2','v','Pharmacology','https://x',true);`, 'fresh');
    const replies = () => sql(`select reply_count from forum_threads where id='00000000-0000-0000-0000-0000000000f1'`, 'fresh');
    await member(LEARNER, `insert into forum_replies(thread_id,author_id,content) values('00000000-0000-0000-0000-0000000000f1','${LEARNER}','hi');`);
    assert.equal(await replies(), '1', 'a reply to another person\'s thread is counted');
    await sql(`delete from forum_replies where thread_id='00000000-0000-0000-0000-0000000000f1';`, 'fresh');
    assert.equal(await replies(), '0');
    await member(LEARNER, `select public.record_video_view('00000000-0000-0000-0000-0000000000f2');`);
    assert.equal(await sql(`select view_count from video_lessons where id='00000000-0000-0000-0000-0000000000f2'`, 'fresh'), '1');
    await assert.rejects(sql(`set role anon; select public.record_video_view('00000000-0000-0000-0000-0000000000f2');`, 'fresh'), /permission denied/);

    // ---- automatic enrollment and assignment notices ----
    const COURSE = '00000000-0000-0000-0000-0000000000c1';
    await sql(`insert into courses(id,title,course_code) values('${COURSE}','Adult Health','ADH-1');`, 'fresh');
    const membership = (who) => sql(`select status from course_memberships where course_id='${COURSE}' and user_id='${who}'`, 'fresh');
    const pay = (who, plan) => sql(`insert into subscriptions(user_id,plan_name,status,provider,current_period_end) values('${who}','${plan}','active','manual',now()+interval '90 days');`, 'fresh');
    await assert.rejects(member(LEARNER, `select public.set_course_auto_enroll('${COURSE}',3);`), /Only an Admin/);
    await pay(LEARNER, '180-Day Master Plan');
    assert.equal(await membership(LEARNER), '', 'nothing happens until a course is chosen');
    assert.match(await member(SUPER, `select public.set_course_auto_enroll('${COURSE}',3);`), /^[1-9]/);
    assert.equal(await membership(LEARNER), 'enrolled', 'people already on the plan are added');
    await sql(`delete from subscriptions where user_id='${EXISTING}';`, 'fresh');
    await pay(EXISTING, '30-Day Pass');
    assert.equal(await membership(EXISTING), '', 'a lower plan is not enrolled');
    await pay(EXISTING, '365-Day Faculty Pass');
    assert.equal(await membership(EXISTING), 'enrolled', 'buying a qualifying plan enrolls');
    await sql(`update course_memberships set status='removed' where course_id='${COURSE}' and user_id='${EXISTING}';`, 'fresh');
    await pay(EXISTING, '365-Day Faculty Pass');
    assert.equal(await membership(EXISTING), 'removed', 'a removed student stays removed');

    await sql(`insert into assignments(title,course_id,due_date,status) values('Triage','${COURSE}',now()+interval '1 day','open');`, 'fresh');
    const notices = (title) => sql(`select count(*) from notifications where user_id='${LEARNER}' and title='${title}'`, 'fresh');
    assert.equal(await notices('New assignment'), '1');
    assert.equal(await sql(`select count(*) from notifications where user_id='${EXISTING}' and title='New assignment'`, 'fresh'), '0');
    await sql(`select public.queue_assignment_reminders(); select public.queue_assignment_reminders();`, 'fresh');
    assert.equal(await notices('Assignment due soon'), '1', 'reminded once only');
    await assert.rejects(member(LEARNER, `select public.queue_assignment_reminders();`), /permission denied/);

    // ---- a cheaper pass added later must not lower a higher plan ----
    await sql(`insert into subscriptions(user_id,plan_name,status,provider,current_period_end,created_at)
      values('${LEARNER}','30-Day Pass','active','promo',now()+interval '30 days',now()+interval '1 second');`, 'fresh');
    const asLearner = (statement) => sql(`set test.uid='${LEARNER}'; set role authenticated; ${statement}`, 'fresh');
    assert.equal(await asLearner(`select public.current_subscription_level();`), '3');
    assert.equal(await asLearner(`select public.my_effective_access()->>'plan_key';`), 'master');
    assert.equal(await sql(`select public.subscription_level_of('${LEARNER}');`, 'fresh'), '3');
  } finally {
    if (container && /^[a-f0-9]{64}$/.test(container)) await docker(['stop', '--time', '1', container]);
  }
});
