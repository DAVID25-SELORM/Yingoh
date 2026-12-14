// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const supabase = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../src/services/supabase', () => ({ supabase }));
import RecordPaymentForm from '../src/components/RecordPaymentForm';

const plans = [{ id: 'plan-1', name: '30-Day Pass', price_usd: 19 }];
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function fill() {
  fireEvent.change(screen.getByLabelText('User email'), { target: { value: ' learner@example.test ' } });
  fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'plan-1' } });
  fireEvent.change(screen.getByLabelText('Amount received'), { target: { value: '215.46' } });
  fireEvent.change(screen.getByLabelText('Receipt or transaction reference'), { target: { value: 'RCPT-1' } });
  fireEvent.submit(screen.getByRole('form'));
}

describe('record payment form', () => {
  it('asks for confirmation before recording anything', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<RecordPaymentForm plans={plans} onRecorded={() => {}} />);
    fill();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('records the payment and reports the new expiry', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    supabase.rpc.mockResolvedValue({ data: { plan_name: '30-Day Pass', expires_at: '2027-01-13T00:00:00Z' } });
    const onRecorded = vi.fn();
    render(<RecordPaymentForm plans={plans} onRecorded={onRecorded} />);
    fill();
    await waitFor(() => expect(onRecorded).toHaveBeenCalled());
    expect(supabase.rpc.mock.calls[0][1]).toMatchObject({ p_email: 'learner@example.test', p_plan: 'plan-1', p_amount: 215.46, p_currency: 'GHS', p_method: 'mobile_money', p_reference: 'RCPT-1' });
    expect(screen.getByLabelText('User email').value).toBe('');
  });

  it('shows the reason a payment was refused', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    supabase.rpc.mockResolvedValue({ error: { code: 'P0001', message: 'That reference has already been recorded.' } });
    render(<RecordPaymentForm plans={plans} onRecorded={() => {}} />);
    fill();
    await screen.findByText('That reference has already been recorded.');
  });
});
