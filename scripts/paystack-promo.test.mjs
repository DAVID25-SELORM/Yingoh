// Paystack checkout with promo codes, on in-memory PostgreSQL, plus the provider helpers.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { install, student, other, admin } from './fixtures/promotion-database.mjs';
import { confirmPaystackPayment, validPaystackSignature } from '../supabase/functions/_shared/paystack.js';

async function database() {
  const db = new PGlite();
  await install((sql) => db.exec(sql));
  await db.exec(`
    alter table payment_plans add column sort_order integer default 0, add column created_at timestamptz default now();
    alter table invoices alter column id set default gen_random_uuid(), add column user_id uuid, add column plan_id uuid,
      add column amount_usd numeric, add column subtotal_usd numeric, add column discount_usd numeric, add column status text,
      add column payment_method text, add column payment_reference text, add column provider_reference text,
      add column invoice_number text, add column receipt_email text, add column paid_at timestamptz;
    create table billing_transactions(id uuid primary key default gen_random_uuid(),invoice_id uuid,user_id uuid,amount numeric,
      currency text,provider text,provider_reference text,payment_method text,status text,paid_at timestamptz);
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261214000000_paystack_promo_checkout.sql', import.meta.url), 'utf8'));
  const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  const order = async (user, reference, code = null, paymentsAvailable = true) =>
    (await one('select create_paystack_order($1,$2,$3,$4,$5) r', [user, reference, 'thirty_day', code, paymentsAvailable])).r;
  const settle = async (reference, amount, currency = 'GHS') =>
    (await one('select settle_paystack_order($1,$2,$3) r', [reference, amount, currency])).r;
  const code = (name, extra = {}) => db.query(
    'insert into promo_codes(code,name,discount_type,discount_value,max_uses) values($1,$1,$2,$3,$4)',
    [name, extra.type ?? 'percentage', extra.value ?? 10, extra.maxUses ?? null]);
  const count = async (table) => Number((await one(`select count(*) n from ${table}`)).n);
  return { db, one, order, settle, code, count };
}

test('an abandoned checkout does not use up the code', async () => {
  const { order, code, count } = await database();
  await code('SAVE10');
  const first = await order(student, 'ref-1', 'save10');
  assert.equal(first.amount_minor, 19391); // $17.10 x 11.34
  assert.equal((await order(student, 'ref-2', 'SAVE10')).error, undefined, 'the same learner can try again');
  assert.equal(await count('subscriptions'), 0, 'nothing unlocks before payment');
});

test('a verified payment activates the plan once and uses the code once', async () => {
  const { order, settle, code, one, count } = await database();
  await code('SAVE10');
  await order(student, 'ref-1', 'SAVE10');
  await assert.rejects(settle('ref-1', 100), /verification mismatch/);
  await assert.rejects(settle('ref-1', 19391, 'USD'), /verification mismatch/);
  assert.equal(await settle('ref-1', 19391), 'paid');
  assert.equal(await settle('ref-1', 19391), 'paid', 'webhook and return page may both report it');
  assert.deepEqual([await count('subscriptions'), await count('invoices'), await count('billing_transactions')], [1, 1, 1]);
  const promo = await one("select used_count,successful_payments_count from promo_codes where code='SAVE10'");
  assert.deepEqual([promo.used_count, promo.successful_payments_count], [1, 1]);
  assert.equal((await order(student, 'ref-2', 'SAVE10')).error, 'You have already used this promo code.');
});

test('a 100% code activates immediately without the payment provider', async () => {
  const { order, code, one, count } = await database();
  await code('FREE100', { value: 100 });
  const result = await order(student, 'ref-free', 'FREE100', false);
  assert.equal(result.activated, true);
  assert.equal(result.amount_minor, 0);
  assert.equal((await one('select provider from subscriptions')).provider, 'promo');
  assert.equal(await count('billing_transactions'), 0);
  assert.match((await order(student, 'ref-again', 'FREE100', false)).error, /already used/);
});

test('limited codes are held briefly, then released', async () => {
  const { db, order, code } = await database();
  await code('ONCE', { maxUses: 1 });
  await order(student, 'ref-1', 'ONCE');
  assert.match((await order(other, 'ref-2', 'ONCE')).error, /limit has been reached/);
  await db.exec("update promo_redemptions set redeemed_at=now()-interval '31 minutes'");
  assert.equal((await order(other, 'ref-3', 'ONCE')).error, undefined);
});

test('without a provider key nothing is reserved, and learners cannot call the settlement functions', async () => {
  const { db, order, code, count } = await database();
  await code('SAVE10');
  assert.match((await order(student, 'ref-1', 'SAVE10', false)).error, /not available yet/);
  assert.equal(await count('promo_redemptions'), 0);
  await db.exec(`set test.uid='${admin}'; set role authenticated;`);
  await assert.rejects(db.query("select settle_paystack_order('ref-1',0,'GHS')"), /permission denied/);
  await assert.rejects(db.query(`select create_paystack_order('${student}','x','thirty_day',null,true)`), /permission denied/);
});

test('only Paystack-signed webhooks and Paystack-confirmed payments are accepted', async () => {
  const body = '{"event":"charge.success"}';
  const signature = createHmac('sha512', 'sk_test_x').update(body).digest('hex');
  assert.equal(await validPaystackSignature(body, signature, 'sk_test_x'), true);
  assert.equal(await validPaystackSignature(body + ' ', signature, 'sk_test_x'), false);
  assert.equal(await validPaystackSignature(body, signature, ''), false);

  const calls = [];
  const supabase = { rpc: async (name, args) => { calls.push([name, args]); return { data: 'paid', error: null }; } };
  const reply = (data) => async () => ({ ok: true, json: async () => ({ status: true, data }) });
  assert.equal(await confirmPaystackPayment(supabase, 'k', 'r1', reply({ status: 'abandoned', reference: 'r1' })), 'abandoned');
  assert.equal(calls.length, 0);
  const success = { status: 'success', reference: 'r1', amount: 20000, requested_amount: 19391, currency: 'GHS' };
  assert.equal(await confirmPaystackPayment(supabase, 'k', 'r1', reply(success)), 'paid');
  assert.equal(calls[0][1].p_amount_minor, 19391);
});
