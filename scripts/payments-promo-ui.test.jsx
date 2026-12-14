// @vitest-environment jsdom
// The learner's promo journey on the Billing screen, and the refresh that used to wipe it.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

const supabase = vi.hoisted(() => {
  const query = () => {
    const builder = {};
    for (const name of ['select', 'order', 'eq', 'or', 'limit']) builder[name] = () => builder;
    builder.maybeSingle = async () => ({ data: null });
    builder.then = (resolve) => resolve({ data: [] });
    return builder;
  };
  return { from: query, rpc: vi.fn(), functions: { invoke: vi.fn() } };
});
vi.mock('../src/services/supabase', () => ({ supabase, recordLegalAcceptance: async () => ({}) }));

import PaymentsView from '../src/components/PaymentsView';
import { useSubscription } from '../src/hooks/useSubscription';

const session = { user: { id: 'u1', email: 'learner@example.test' } };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function applyCode(discount, total) {
  supabase.rpc.mockImplementation(async (name) => (name === 'validate_promo_code'
    ? { data: { valid: true, code: 'GIFT', original_amount_usd: 19, discount_amount_usd: discount, final_amount_usd: total } }
    : { data: null }));
  render(<PaymentsView session={session} />);
  fireEvent.click(screen.getByText('Payment Methods'));
  fireEvent.click(screen.getByText('Ghana Mobile Money'));
  fireEvent.change(screen.getByPlaceholderText('WELCOME50'), { target: { value: 'gift' } });
  fireEvent.click(screen.getByText('Apply'));
  await screen.findByText(/GIFT applied/);
  fireEvent.click(screen.getByRole('checkbox'));
}

describe('promo codes on the Billing screen', () => {
  it('activates a 100% code without asking for a phone number', async () => {
    supabase.functions.invoke.mockResolvedValue({ data: { activated: true, planName: '30-Day Pass' } });
    await applyCode(19, 0);
    expect(screen.queryByPlaceholderText('e.g. 0244123456')).toBeNull();
    fireEvent.click(screen.getByText('Activate free access'));
    await screen.findByText(/30-Day Pass is now active/);
    expect(supabase.functions.invoke.mock.calls[0][1].body.promoCode).toBe('GIFT');
  });

  it('drops the applied discount when the code is edited', async () => {
    await applyCode(5, 14);
    fireEvent.change(screen.getByPlaceholderText('WELCOME50'), { target: { value: 'GIFTX' } });
    expect(screen.queryByText(/GIFT applied/)).toBeNull();
    expect(screen.getByText('Apply')).toBeTruthy();
  });

  it('shows the reason the server refused the payment', async () => {
    supabase.functions.invoke.mockResolvedValue({
      error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ error: 'Promo code has expired.' }) } },
    });
    await applyCode(5, 14);
    fireEvent.change(screen.getByPlaceholderText('e.g. 0244123456'), { target: { value: '0244123456' } });
    fireEvent.click(screen.getByText('Pay with Mobile Money'));
    await screen.findByText('Promo code has expired.');
  });

  it('does not return to loading when the window regains focus', async () => {
    supabase.rpc.mockResolvedValue({ data: [] });
    const seen = [];
    const { result } = renderHook(() => { const value = useSubscription(session); seen.push(value.loading); return value; });
    await waitFor(() => expect(result.current.loading).toBe(false));
    seen.length = 0;
    await act(async () => { window.dispatchEvent(new Event('focus')); });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain(true);
  });
});
