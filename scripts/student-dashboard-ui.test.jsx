// @vitest-environment jsdom
// The student dashboard for a brand new student and one with results.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => ({
  getRecentAttempts: vi.fn(), getStudyPlan: vi.fn(), getUserProgress: vi.fn(),
  calculatePassProbability: vi.fn((attempts) => (attempts.length ? 68 : null)),
}));
const plan = vi.hoisted(() => ({ isBasic: true }));
vi.mock('../src/services/supabase', () => api);
vi.mock('../src/hooks/useSubscription', () => ({ useSubscription: () => plan }));
vi.mock('../src/components/SubscriptionGate', () => ({ UpgradeCTA: () => <div>Upgrade your plan</div> }));
import StudentDashboard from '../src/components/StudentDashboard';

const session = { user: { id: 'u1', user_metadata: { full_name: 'Ama Mensah' } } };
const attempt = (topic, is_correct) => ({ is_correct, created_at: new Date().toISOString(), questions: { topic } });

beforeEach(() => {
  plan.isBasic = true;
  api.getRecentAttempts.mockResolvedValue({ data: [] });
  api.getStudyPlan.mockResolvedValue({ data: null });
  api.getUserProgress.mockResolvedValue({ data: null });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('student dashboard', () => {
  it('invites a new student to start, with no made-up scores', async () => {
    const go = vi.fn();
    render(<StudentDashboard session={session} onNavigate={go} />);
    await screen.findByText('Take your first practice set');
    expect(screen.getByText('Welcome, Ama')).toBeTruthy();
    expect(screen.getByLabelText('Pass probability not available yet')).toBeTruthy();
    expect(screen.getByText('no answers yet')).toBeTruthy();
    fireEvent.click(screen.getByText('Set exam date'));
    expect(go).toHaveBeenCalledWith('Planner');
  });

  it('shows what is left today and the weakest topic', async () => {
    api.getRecentAttempts.mockResolvedValue({ data: [
      attempt('Pharmacology', false), attempt('Pharmacology', true), attempt('Maternity', true),
    ] });
    api.getStudyPlan.mockResolvedValue({ data: {
      daily_question_target: 10, exam_date: new Date(Date.now() + 5 * 86400000).toISOString(),
    } });
    const go = vi.fn();
    render(<StudentDashboard session={session} onNavigate={go} />);
    await screen.findByText("7 questions to finish today's goal");
    expect(screen.getByText('Start with Pharmacology, where you have missed the most.')).toBeTruthy();
    expect(screen.getByLabelText('Pass probability 68%')).toBeTruthy();
    expect(screen.getByText('67%')).toBeTruthy();
    expect(screen.getByText('3/10')).toBeTruthy();
    expect(await screen.findByText('days to your exam')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    fireEvent.click(screen.getByText("Answer today's question"));
    expect(go).toHaveBeenCalledWith('Question of the Day');
  });

  it('offers an upgrade instead of the daily question without a plan', async () => {
    plan.isBasic = false;
    render(<StudentDashboard session={session} onNavigate={() => {}} />);
    await screen.findByText('Upgrade your plan');
    expect(screen.queryByText("Answer today's question")).toBeNull();
  });
});
