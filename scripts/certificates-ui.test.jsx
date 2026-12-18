// @vitest-environment jsdom
// Staff issuing and revoking certificates, and the learner's Credentials Center.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const supabase = vi.hoisted(() => {
  const query = () => {
    const builder = {};
    for (const name of ['select', 'order', 'eq']) builder[name] = () => builder;
    builder.then = (resolve) => resolve({ data: [] });
    return builder;
  };
  return { from: vi.fn(query), rpc: vi.fn(), functions: { invoke: vi.fn() } };
});
vi.mock('../src/services/supabase', () => ({ supabase }));
vi.mock('qrcode', () => ({ default: { toDataURL: async () => '' } }));

import CourseCertificates from '../src/components/CourseCertificates';
import CertificatesView from '../src/components/CertificatesView';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const course = { id: 'c1', title: 'Adult Health' };
const roster = {
  students: [{ id: 's1', name: 'Ama Student', email: 'ama@example.test' }],
  certificates: [{ id: 'k1', student: 'Ama Student', title: 'Old certificate', category: 'academic', status: 'active', issued_at: '2026-12-01T00:00:00Z' }],
};

describe('course certificates', () => {
  it('issues a certificate to an enrolled student and refreshes the list', async () => {
    supabase.rpc.mockImplementation(async (name) => (name === 'course_certificates' ? { data: roster } : { data: 'new-id' }));
    render(<CourseCertificates course={course} />);
    await screen.findByText(/1 issued · 0 revoked · 1 enrolled student/);
    fireEvent.change(screen.getByLabelText('Student'), { target: { value: 's1' } });
    fireEvent.change(screen.getByLabelText('Certificate title'), { target: { value: 'Adult Health: Completion' } });
    fireEvent.change(screen.getByLabelText('Credit hours (optional)'), { target: { value: '12' } });
    fireEvent.click(screen.getByText('Issue certificate'));
    await screen.findByText(/Certificate issued\. The student has been notified/);
    expect(supabase.rpc).toHaveBeenCalledWith('issue_certificate', {
      p_user: 's1', p_course: 'c1', p_category: 'academic', p_title: 'Adult Health: Completion', p_grade: null, p_hours: 12,
    });
    expect(supabase.rpc.mock.calls.filter(([name]) => name === 'course_certificates').length).toBe(2);
  });

  it('shows the reason when the server refuses', async () => {
    supabase.rpc.mockImplementation(async (name) => (name === 'course_certificates' ? { data: roster }
      : { error: { code: 'P0001', message: 'This student already has an active certificate with this title' } }));
    render(<CourseCertificates course={course} />);
    await screen.findByText(/enrolled student/);
    fireEvent.change(screen.getByLabelText('Student'), { target: { value: 's1' } });
    fireEvent.change(screen.getByLabelText('Certificate title'), { target: { value: 'Old certificate' } });
    fireEvent.click(screen.getByText('Issue certificate'));
    await screen.findByText('This student already has an active certificate with this title');
  });

  it('revokes with a reason and says nothing when the reason is skipped', async () => {
    supabase.rpc.mockImplementation(async (name) => (name === 'course_certificates' ? { data: roster } : { data: null }));
    render(<CourseCertificates course={course} />);
    await screen.findByText('Revoke');
    vi.spyOn(window, 'prompt').mockReturnValueOnce('');
    fireEvent.click(screen.getByText('Revoke'));
    expect(supabase.rpc.mock.calls.some(([name]) => name === 'revoke_certificate')).toBe(false);
    vi.spyOn(window, 'prompt').mockReturnValueOnce('Issued to the wrong student');
    fireEvent.click(screen.getByText('Revoke'));
    await screen.findByText('Certificate revoked.');
    expect(supabase.rpc).toHaveBeenCalledWith('revoke_certificate', { p_certificate: 'k1', p_reason: 'Issued to the wrong student' });
  });

  it('explains when nobody is enrolled', async () => {
    supabase.rpc.mockResolvedValue({ data: { students: [], certificates: [] } });
    render(<CourseCertificates course={course} />);
    await screen.findByText(/nobody to issue a certificate to/);
  });
});

describe('credentials center', () => {
  it('asks for badges first, then lists what the learner has, without made-up numbers', async () => {
    supabase.rpc.mockResolvedValue({ data: ['streak'] });
    const rows = [{ id: 'b1', type: 'streak', category: 'achievement', title: '30-Day Study Streak', issued_at: '2026-12-10T00:00:00Z', verification_code: 'NF-1' }];
    supabase.from.mockImplementation(() => {
      const builder = {};
      for (const name of ['select', 'order', 'eq']) builder[name] = () => builder;
      builder.then = (resolve) => resolve({ data: rows });
      return builder;
    });
    render(<CertificatesView session={{ user: { id: 'u1', email: 'ama@example.test' } }} />);
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('award_my_badges'));
    await screen.findByText('Earned');
    expect(screen.queryByText('In Progress')).toBeNull();
    expect(screen.getByText('How certificates are issued')).toBeTruthy();
    expect(screen.queryByText('Medication Safety Certificate')).toBeNull();
  });
});
