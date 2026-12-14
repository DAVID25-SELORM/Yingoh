import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existingUsdToGhsMinor, getSubscriptionPrice } from '../supabase/functions/_shared/subscription-prices.js';
import { calculatePromotionPrice } from '../supabase/functions/_shared/promotion-pricing.js';

test('server-owned GHS prices match every existing Paystack plan and rate', async () => {
  // Paystack amounts come from payment_plans (USD) inside create_paystack_order, at this rate.
  const source = await readFile(new URL('../supabase/migrations/20261214000000_paystack_promo_checkout.sql', import.meta.url), 'utf8');
  const rate = Number(source.match(/round\(total\*(\d+)\)/)?.[1]) / 100;
  assert.equal(rate, 11.34, 'Review the new provider catalog if the existing rate changes');
  const entries = [...source.matchAll(/when '(\w+)' then '([^']+)'/g)];
  assert.equal(entries.length, 4);
  for (const [, key, name] of entries) assert.equal(getSubscriptionPrice(key).name, name);
  assert.deepEqual(entries.map(([, key]) => getSubscriptionPrice(key).amountMinor), [21546, 55566, 89586, 146286]);
});
test('unknown plans, prototype names and invalid monetary amounts fail closed', () => {
  for (const key of ['free', 'constructor', '__proto__', null, {}, 'master_180 ']) assert.throws(() => getSubscriptionPrice(key), /unknown_plan/);
  for (const amount of [-1, 1.1, NaN, Infinity, '1900', Number.MAX_SAFE_INTEGER]) assert.throws(() => existingUsdToGhsMinor(amount));
  assert.equal(existingUsdToGhsMinor(0), 0);
  assert.equal(existingUsdToGhsMinor(1), 11);
  assert.equal(existingUsdToGhsMinor(50), 567);
});
test('quotes are immutable and use integer promotion pricing without a minimum charge', () => {
  const quote = getSubscriptionPrice('thirty_day');
  assert.throws(() => { quote.amountMinor = 1; }, TypeError);
  const result = calculatePromotionPrice({ priceMinor: quote.amountMinor, currency: quote.currency,
    benefit: { type: 'percentage_discount', percentageBasisPoints: 10000 } });
  assert.equal(result.finalMinor, 0);
  assert.equal(result.requiresPayment, false);
  assert.equal(getSubscriptionPrice('thirty_day').amountMinor, 21546);
});
