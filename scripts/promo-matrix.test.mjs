// Every Payments promo-code type and rule, created exactly as the admin form creates it,
// then priced by the same database functions the checkout uses.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, describe, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { install, student, other, admin } from './fixtures/promotion-database.mjs';
import { buildPromoPayload } from '../src/utils/promoForm.js';
import { formatGhs } from '../src/utils/money.js';

const PLANS = { thirty_day: ['30-Day Pass', 19, 30], ninety_day: ['90-Day Success Plan', 49, 90],
  master_180: ['180-Day Master Plan', 79, 180], faculty_365: ['365-Day Faculty Pass', 129, 365] };
let db, next = 0;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

before(async () => {
  db = new PGlite();
  await install((sql) => db.exec(sql));
  await db.exec(`
    alter table payment_plans add column sort_order integer default 0, add column created_at timestamptz default now();
    alter table invoices alter column id set default gen_random_uuid(), add column user_id uuid, add column plan_id uuid,
      add column amount_usd numeric, add column subtotal_usd numeric, add column discount_usd numeric, add column status text,
      add column payment_method text, add column payment_reference text, add column provider_reference text,
      add column invoice_number text, add column receipt_email text, add column paid_at timestamptz;
    create table billing_transactions(id uuid primary key default gen_random_uuid(),invoice_id uuid,user_id uuid,amount numeric,
      currency text,provider text,provider_reference text,payment_method text,status text,paid_at timestamptz);
    -- the real column rule from the first migration
    alter table promo_codes add constraint promo_codes_discount_pct_check check (discount_pct between 0 and 100);
    delete from payment_plans;
  `);
  for (const [name, usd, days] of Object.values(PLANS)) {
    await db.query('insert into payment_plans(id,name,price_usd,duration_days,is_active) values(gen_random_uuid(),$1,$2,$3,true)', [name, usd, days]);
  }
  await db.exec(await readFile(new URL('../supabase/migrations/20261214000000_paystack_promo_checkout.sql', import.meta.url), 'utf8'));
});
after(() => db.close());
beforeEach(() => db.exec('delete from paystack_orders; delete from promo_redemptions; delete from billing_transactions; delete from invoices; delete from subscriptions; delete from promo_codes;'));

// What the admin types into the form.
async function create(fields) {
  const form = { code: 'T' + ++next + 'CODE', name: '', description: '', discount_type: 'percentage', discount_value: '10',
    applies_to_plans: [], valid_from: '', expires_at: '', max_uses: '', max_per_user: '1', eligibility: 'all', minimum_purchase_usd: '', ...fields };
  const { payload, error } = buildPromoPayload(form, { userId: admin });
  if (error) return { error };
  const keys = Object.keys(payload);
  // PostgREST sends JSON; values are typed by the column, as here.
  await db.query(`insert into promo_codes(${keys}) select ${keys} from jsonb_populate_record(null::promo_codes,$1::jsonb)`, [JSON.stringify(payload)]);
  return { code: payload.code };
}
const check = async (code, plan = 'thirty_day', user = student) =>
  (await one('select validate_promo_code($1,$2,$3,$4) r', [code, plan, PLANS[plan][1], user])).r;
const checkout = async (code, plan = 'thirty_day', user = student) =>
  (await one('select create_paystack_order($1,$2,$3,$4,true) r', [user, 'ref-' + ++next, plan, code])).r;
const buy = async (code, user = student, plan = 'thirty_day') => {
  const order = await checkout(code, plan, user);
  if (!order.error && !order.activated) await db.query('select settle_paystack_order($1,$2,$3)', ['ref-' + next, order.amount_minor, 'GHS']);
  return order;
};

// Independent arithmetic in whole cents.
async function assertPriced(fields, discountCentsFor) {
  const { code, error } = await create(fields);
  assert.equal(error, undefined, error);
  for (const [plan, [, usd]] of Object.entries(PLANS)) {
    await db.exec('delete from paystack_orders; delete from promo_redemptions; delete from subscriptions; delete from invoices; delete from billing_transactions;');
    const price = usd * 100;
    const discount = Math.min(price, discountCentsFor(price));
    const total = price - discount;
    const pesewas = total === 0 ? 0 : Math.max(100, Math.floor((total * 1134 + 50) / 100));
    const preview = await check(code, plan);
    assert.equal(preview.valid, true, preview.reason);
    assert.equal(Math.round(preview.discount_amount_usd * 100), discount, `${plan} discount`);
    assert.equal(Math.round(preview.final_amount_usd * 100), total, `${plan} total`);
    const order = await checkout(code, plan);
    assert.equal(order.amount_minor, pesewas, `${plan} charge`);
    assert.equal(order.activated, total === 0, `${plan} free activation`);
    // The screen must show what is charged.
    if (total > 0) assert.equal(Number(formatGhs(preview.final_amount_usd).replace(/[^0-9.]/g, '')), pesewas / 100, `${plan} shown amount`);
  }
}

describe('percentage codes', () => {
  for (const percent of ['1', '10', '15', '25', '33', '50', '75', '99', '100', '12.5', '33.33']) {
    test(`${percent}% on every plan`, () => assertPriced({ discount_value: percent },
      (price) => Math.floor((price * Math.round(Number(percent) * 100) + 5000) / 10000)));
  }
});

describe('fixed USD codes', () => {
  for (const usd of ['1', '5', '10.75', '18.25', '19', '20', '49', '128.99', '500']) {
    test(`$${usd} off every plan`, () => assertPriced({ discount_type: 'fixed_amount', discount_value: usd }, () => Math.round(Number(usd) * 100)));
  }
});

describe('form validation', () => {
  for (const [label, fields] of [['zero', { discount_value: '0' }], ['negative', { discount_value: '-5' }], ['over 100%', { discount_value: '101' }],
    ['not a number', { discount_value: 'abc' }], ['fraction of a cent', { discount_type: 'fixed_amount', discount_value: '0.001' }],
    ['expiry before start', { valid_from: '2027-01-02', expires_at: '2027-01-01' }], ['zero max uses', { max_uses: '0' }]]) {
    test(`refuses ${label} with a message`, async () => assert.ok((await create(fields)).error));
  }
});

describe('rules', () => {
  const day = (offset) => new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA');
  const reason = async (code, plan, user) => (await check(code, plan, user)).reason ?? 'accepted';

  test('unknown, switched off, not started, expired, last day', async () => {
    assert.match(await reason('NOPE'), /does not exist/);
    const off = await create({});
    await db.query('update promo_codes set is_active=false where code=$1', [off.code]);
    assert.match(await reason(off.code), /inactive/);
    assert.match(await reason((await create({ valid_from: day(2) })).code), /not active yet/);
    assert.match(await reason((await create({ expires_at: day(-2) })).code), /expired/);
    assert.equal(await reason((await create({ valid_from: day(0), expires_at: day(0) })).code), 'accepted');
  });
  test('letter case and spaces are ignored', async () => {
    const { code } = await create({ code: 'welcome-10' });
    assert.equal(await reason('  Welcome-10 '), 'accepted', code);
  });
  test('plan restriction', async () => {
    const { code } = await create({ applies_to_plans: ['ninety_day', 'faculty_365'] });
    assert.equal(await reason(code, 'ninety_day'), 'accepted');
    assert.equal(await reason(code, 'faculty_365'), 'accepted');
    assert.match(await reason(code, 'thirty_day'), /not valid for this subscription plan/);
    assert.match((await checkout(code, 'master_180')).error, /not valid/);
  });
  test('minimum purchase', async () => {
    const { code } = await create({ minimum_purchase_usd: '49' });
    assert.match(await reason(code, 'thirty_day'), /higher purchase amount/);
    assert.equal(await reason(code, 'ninety_day'), 'accepted');
  });
  test('total limit', async () => {
    const { code } = await create({ max_uses: '1' });
    await buy(code, student);
    assert.match(await reason(code, 'thirty_day', other), /limit has been reached/);
  });
  test('per-user limit of two', async () => {
    const { code } = await create({ max_per_user: '2' });
    await buy(code); await buy(code);
    assert.match(await reason(code), /already used/);
    assert.equal(await reason(code, 'thirty_day', other), 'accepted');
  });
  test('new and existing subscribers', async () => {
    const fresh = await create({ eligibility: 'new_users' });
    const loyal = await create({ eligibility: 'existing_users' });
    assert.equal(await reason(fresh.code), 'accepted');
    assert.match(await reason(loyal.code), /only for existing/);
    await buy(null);
    assert.match(await reason(fresh.code), /only for new/);
    assert.equal(await reason(loyal.code), 'accepted');
  });
});
