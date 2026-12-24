// @vitest-environment jsdom
// Plan prices on the public home page.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const supabase = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../src/services/supabase', () => ({ supabase }));
import PublicPricing from '../src/components/PublicPricing';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('public pricing', () => {
  it('lists the live plans with dollar and cedi prices and opens sign up', async () => {
    supabase.rpc.mockResolvedValue({ data: [
      { name: 'Explorer Pass', audience: 'student', price_usd: 0, duration_days: 36500 },
      { name: '30-Day Pass', audience: 'student', price_usd: 19, duration_days: 30 },
    ] });
    const choose = vi.fn();
    render(<PublicPricing onChoose={choose} />);
    await screen.findByText('$19');
    expect(screen.getByText(/for 30 days · .*215\.46/)).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();
    expect(screen.queryByText(/36500/)).toBeNull();
    fireEvent.click(screen.getByText('Start free'));
    expect(choose).toHaveBeenCalled();
  });

  it('shows no empty price section when prices cannot be loaded', async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'unavailable' } });
    const { container } = render(<PublicPricing />);
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('public_plans'));
    expect(container.textContent).toBe('');
  });
});
