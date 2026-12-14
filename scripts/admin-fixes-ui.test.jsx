// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Each table answers reads with `rows[table]` and writes with `writes[table]`.
const state = vi.hoisted(() => ({ rows: {}, writes: {}, inserted: [] }));
const supabase = vi.hoisted(() => ({
  from: (table) => {
    let write = false;
    const query = {
      then: (resolve, reject) => Promise.resolve(write ? state.writes[table] ?? { data: [] } : { data: state.rows[table] ?? [] }).then(resolve, reject),
    };
    for (const name of ['select', 'order', 'eq', 'limit', 'in', 'single']) query[name] = () => query;
    for (const name of ['insert', 'update', 'delete', 'upsert']) query[name] = (payload) => { write = true; state.inserted.push({ table, payload }); return query; };
    return query;
  },
  rpc: vi.fn(),
}));
const subscription = vi.hoisted(() => ({ value: {} }));
vi.mock('../src/services/supabase', () => ({ supabase }));
vi.mock('../src/hooks/useSubscription', () => ({ useSubscription: () => subscription.value, createCheckoutSession: vi.fn() }));

import AnnouncementsView from '../src/components/AnnouncementsView';
import CommunityForum from '../src/components/CommunityForum';
import AssignmentsView from '../src/components/AssignmentsView';
import AuditLogView from '../src/components/AuditLogView';
import CourseAutoEnroll from '../src/components/CourseAutoEnroll';

beforeEach(() => { state.rows = {}; state.writes = {}; state.inserted = []; subscription.value = {}; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const session = { user: { id: 'user-1', email: 'learner@example.test' } };

describe('failed saves are reported', () => {
  it('keeps an announcement open when the database refuses it', async () => {
    state.writes.announcements = { data: null, error: { message: 'new row violates row-level security policy' } };
    render(<AnnouncementsView />);
    fireEvent.click(screen.getByText('New Announcement'));
    fireEvent.change(screen.getByPlaceholderText('Announcement title…'), { target: { value: 'Exam week' } });
    fireEvent.change(screen.getByPlaceholderText('Announcement message…'), { target: { value: 'Read this' } });
    fireEvent.click(screen.getByText('Publish'));
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('row-level security');
    expect(screen.getByPlaceholderText('Announcement title…').value).toBe('Exam week');
  });

  it('keeps a delete that matched nothing on screen', async () => {
    state.rows.announcements = [{ id: 'a1', title: 'Old news', content: 'x', audience: 'all', is_active: true, created_at: '2026-01-01' }];
    state.writes.announcements = { data: [] };
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = render(<AnnouncementsView />);
    await screen.findByText('Old news');
    fireEvent.click(container.querySelectorAll('.announcement-card .icon-btn')[1]);
    await screen.findByText(/You may not have permission/);
    expect(screen.getByText('Old news')).toBeTruthy();
  });

  it('keeps a forum post that could not be saved', async () => {
    state.writes.forum_threads = { data: null, error: { message: 'denied' } };
    render(<CommunityForum session={session} />);
    fireEvent.click(screen.getByText('New Thread'));
    fireEvent.change(screen.getByPlaceholderText('Thread title…'), { target: { value: 'Help' } });
    fireEvent.change(screen.getByPlaceholderText('Share your question or topic…'), { target: { value: 'Question' } });
    fireEvent.click(screen.getByText('Post Thread'));
    await screen.findByText('Not saved: denied');
    expect(screen.getByPlaceholderText('Thread title…').value).toBe('Help');
  });
});

describe('assignments', () => {
  it('sends the learner account id, which the database requires', async () => {
    state.rows.assignments = [{ id: 'as1', title: 'Sepsis case', description: 'd', topic: 'Pharmacology', due_date: '2099-01-01', max_score: 100 }];
    state.writes.assignment_submissions = { data: [{ id: 's1', assignment_id: 'as1', user_email: session.user.email, status: 'submitted' }] };
    render(<AssignmentsView session={session} />);
    fireEvent.click(await screen.findByRole('button', { name: /Submit/ }));
    fireEvent.change(screen.getByPlaceholderText('Type your answer here…'), { target: { value: 'My answer' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Submit/ })[0]);
    await waitFor(() => expect(state.inserted.length).toBe(1));
    expect(state.inserted[0].payload.user_id).toBe('user-1');
  });
});

describe('staff assignments', () => {
  it('lets an admin create one only after choosing a course', async () => {
    subscription.value = { roles: ['super_admin'], loading: false };
    state.rows.courses = [{ id: 'c1', title: 'Adult Health' }];
    state.writes.assignments = { data: [{ id: 'as9', course_id: 'c1', title: 'Triage', due_date: '2099-01-01T10:00', max_score: 100 }] };
    render(<AssignmentsView session={session} />);
    fireEvent.click(screen.getByRole('button', { name: /New Assignment/ }));
    await screen.findByText('Adult Health');
    fireEvent.change(screen.getByPlaceholderText(/Sepsis/), { target: { value: 'Triage' } });
    fireEvent.change(document.querySelector('input[type="datetime-local"]'), { target: { value: '2099-01-01T10:00' } });
    const create = screen.getByRole('button', { name: 'Create Assignment' });
    expect(create.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'c1' } });
    fireEvent.click(create);
    await waitFor(() => expect(state.inserted.length).toBe(1));
    expect(state.inserted[0].payload.course_id).toBe('c1');
  });

  it('gives a learner no staff controls, whatever their email says', () => {
    subscription.value = { roles: ['student'], loading: false };
    render(<AssignmentsView session={{ user: { id: 'u2', email: 'instructor.fan@example.test' } }} />);
    expect(screen.queryByRole('button', { name: /New Assignment/ })).toBeNull();
  });
});

describe('automatic enrollment', () => {
  it('saves the chosen plan and says how many learners were added', async () => {
    supabase.rpc.mockResolvedValue({ data: 2 });
    render(<CourseAutoEnroll courseId="c1" />);
    const select = screen.getByLabelText('Enroll automatically:');
    await waitFor(() => expect(select.disabled).toBe(false));
    fireEvent.change(select, { target: { value: '3' } });
    await screen.findByText('Saved. 2 current learners added.');
    expect(supabase.rpc).toHaveBeenCalledWith('set_course_auto_enroll', { p_course: 'c1', p_level: 3 });
  });
});

describe('audit logs', () => {
  it('shows account and admin events together, newest first', async () => {
    state.rows.audit_logs = [{ id: '1', action: 'user_invited', user_email: 'a@example.test', created_at: '2026-12-01T00:00:00Z' }];
    state.rows.admin_audit_logs = [{ id: '2', action: 'MANUAL_PAYMENT_RECORDED', admin_id: 'f1', target_table: 'subscriptions', details: {}, created_at: '2026-12-02T00:00:00Z' }];
    state.rows.profiles = [{ id: 'f1', email: 'finance@example.test' }];
    const { container } = render(<AuditLogView />);
    await screen.findByText('finance@example.test');
    const rows = [...container.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(rows[0]).toContain('MANUAL_PAYMENT_RECORDED');
    expect(rows[1]).toContain('user_invited');
  });
});
