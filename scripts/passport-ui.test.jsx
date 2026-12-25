// @vitest-environment jsdom
// The Professional Passport screen.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const store = vi.hoisted(() => ({ tables: {}, writes: [], shared: null }));
vi.mock('../src/services/lifelong', () => ({
  learningRequest: async (query) => {
    const db = { from: (table) => {
      const rows = () => store.tables[table] ?? [];
      const read = { eq: () => read, order: () => read, maybeSingle: () => rows()[0] ?? null, then: (done) => done(rows()) };
      return {
        select: () => read,
        insert: (row) => { store.writes.push(['insert', table, row]); store.tables[table] = [...rows(), { id: 'new', ...row }]; return null; },
        upsert: (row) => { store.writes.push(['upsert', table, row]); store.tables[table] = [{ ...rows()[0], ...row }]; return null; },
        update: (row) => ({ eq: (_, id) => { store.writes.push(['update', table, id, row]); return null; } }),
        delete: () => ({ eq: (_, id) => { store.writes.push(['delete', table, id]); store.tables[table] = rows().filter((r) => r.id !== id); return null; } }),
      };
    },
    rpc: (name, args) => {
      store.writes.push([name, args]);
      if (name === 'create_passport_share') { store.tables.passport_share_links = [{ id: 's1', label: args.p_label, sections: args.p_sections, expires_at: '2999-01-01', open_count: 0 }]; return 'abc123'; }
      if (name === 'revoke_passport_share') { store.tables.passport_share_links = [{ ...store.tables.passport_share_links[0], revoked_at: '2026-01-01' }]; return null; }
      return store.shared;
    } };
    return query(db);
  },
}));
import ProfessionalPassport from '../src/components/ProfessionalPassport';
import SharedPassport from '../src/components/SharedPassport';

const session = { user: { id: 'u1', email: 'ama@x.com', user_metadata: { full_name: 'Ama Mensah' } } };
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const open = () => render(<ProfessionalPassport session={session} onNavigate={() => {}} />);

beforeEach(() => { store.tables = {}; store.writes = []; store.shared = null; });
afterEach(cleanup);

describe('professional passport', () => {
  it('starts empty and saves a registration with empty dates as null', async () => {
    open();
    fireEvent.click(await screen.findByLabelText('Add registration or licence'));
    fireEvent.change(screen.getByLabelText('Regulator or body'), { target: { value: ' Council ' } });
    const number = screen.getByLabelText(/Registration number/);
    expect(number.type).toBe('password');
    fireEvent.change(number, { target: { value: 'AB-99' } });
    fireEvent.click(screen.getByText('Save'));
    await screen.findByText('Number hidden');
    expect(screen.queryByText('AB-99')).toBeNull();
    expect(store.writes[0]).toEqual(['insert', 'passport_registrations', expect.objectContaining({ regulator: 'Council', registration_number: 'AB-99', issue_date: null, user_id: 'u1' })]);
  });

  it('labels sources, warns about expiry and hides badges and revoked certificates', async () => {
    store.tables.passport_registrations = [{ id: 'r1', regulator: 'Council', category: 'Registered Nurse', expiry_date: inDays(38) }];
    store.tables.user_certificates = [
      { id: 'c1', title: 'NCLEX course', category: 'academic', status: 'active' },
      { id: 'c2', title: 'Streak badge', category: 'achievement', status: 'active' },
      { id: 'c3', title: 'Withdrawn', category: 'academic', status: 'revoked' },
    ];
    open();
    await screen.findByText('NCLEX course');
    expect(screen.getByText('NurseFaculty course completion')).toBeTruthy();
    expect(screen.getByText('Entered by you')).toBeTruthy();
    expect(screen.getByText('Registered Nurse: expires in 38 days')).toBeTruthy();
    expect(screen.queryByText('Streak badge')).toBeNull();
    expect(screen.queryByText('Withdrawn')).toBeNull();
  });

  it('turns reminders off and deletes only after confirming', async () => {
    store.tables.passport_qualifications = [{ id: 'q1', title: 'BSc Nursing' }];
    open();
    fireEvent.click(await screen.findByLabelText(/Remind me in the app/));
    await waitFor(() => expect(store.writes[0]).toEqual(['upsert', 'passport_profiles', { user_id: 'u1', reminders_enabled: false }]));
    fireEvent.click(await screen.findByLabelText('Edit BSc Nursing'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByText('Delete'));
    expect(store.writes).toHaveLength(1);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText('Delete'));
    await screen.findByText('Your nursing degrees and diplomas.');
  });

  it('exports chosen sections and leaves private details out by default', async () => {
    store.tables.passport_registrations = [{ id: 'r1', regulator: 'Council', category: 'Nurse', registration_number: 'AB-99' }];
    store.tables.passport_qualifications = [{ id: 'q1', title: 'BSc Nursing' }];
    const print = vi.fn(); window.print = print;
    open();
    fireEvent.click(await screen.findByText('Export to PDF'));
    const page = () => document.querySelector('.pp-print').textContent;
    expect(page()).toContain('BSc Nursing');
    expect(page()).toContain('not a licence or a verification');
    expect(page()).not.toContain('AB-99');
    expect(page()).not.toContain('ama@x.com');
    expect(screen.queryByLabelText('Work experience')).toBeNull();
    fireEvent.click(screen.getByLabelText('Registration numbers'));
    fireEvent.click(screen.getByLabelText('Email address'));
    fireEvent.click(screen.getByLabelText('Qualifications'));
    expect(page()).toContain('AB-99');
    expect(page()).toContain('ama@x.com');
    expect(page()).not.toContain('BSc Nursing');
    expect(document.title).toBe('Ama Mensah - Professional Passport');
    fireEvent.click(screen.getByText('Save as PDF'));
    expect(print).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Back to Passport'));
    expect(document.querySelector('.pp-print')).toBeNull();
  });

  it('creates a share link with private details off, then turns it off', async () => {
    store.tables.passport_registrations = [{ id: 'r1', regulator: 'Council', registration_number: 'AB-99' }];
    open();
    fireEvent.click(await screen.findByText('Share link'));
    fireEvent.change(screen.getByLabelText(/Who is it for/), { target: { value: 'St. Luke' } });
    fireEvent.click(screen.getByLabelText('7 days'));
    fireEvent.click(screen.getByText('Create link'));
    expect((await screen.findByLabelText('Share link')).value).toMatch(/#\/SharedPassport\/abc123$/);
    expect(store.writes[0]).toEqual(['create_passport_share', { p_label: 'St. Luke', p_sections: ['registration'], p_show_numbers: false, p_show_email: false, p_days: 7 }]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(await screen.findByText('Turn off'));
    await screen.findByText('Off');
    expect(screen.queryByText('Turn off')).toBeNull();
  });

  it('shows a shared Passport, or says the link is gone', async () => {
    store.shared = { name: 'Ama Mensah', sections: ['qualification'], expires_at: '2999-01-01T00:00:00Z', qualification: [{ id: 'q1', title: 'BSc Nursing' }] };
    render(<SharedPassport token="t" />);
    await screen.findByText('BSc Nursing');
    expect(screen.queryByText('Registration and licence')).toBeNull();
    cleanup();
    store.shared = null;
    render(<SharedPassport token="t" />);
    await screen.findByText('This link is no longer available');
  });
});
