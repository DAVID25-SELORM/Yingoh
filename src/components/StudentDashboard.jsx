import React, { useEffect, useState } from 'react';
import {
  Activity, Brain, CheckCircle2, ChevronRight, Flame, PlayCircle, Target, TrendingUp,
} from 'lucide-react';
import { calculatePassProbability, getRecentAttempts, getStudyPlan, getUserProgress } from '../services/supabase';
import { UpgradeCTA } from './SubscriptionGate';
import { useSubscription } from '../hooks/useSubscription';

const EMPTY_CORRECTION_PLAN = { total: 0, missed: 0, accuracy: 0, weakTopics: [], tasks: [] };

function getRecentCorrectionPlan(attempts) {
  if (!attempts?.length) return EMPTY_CORRECTION_PLAN;
  const byTopic = {};
  attempts.forEach((attempt) => {
    const topic = attempt.questions?.topic ?? 'Mixed Topics';
    if (!byTopic[topic]) byTopic[topic] = { topic, correct: 0, total: 0, missed: 0 };
    byTopic[topic].total += 1;
    if (attempt.is_correct) byTopic[topic].correct += 1;
    else byTopic[topic].missed += 1;
  });

  const total = attempts.length;
  const missed = attempts.filter((attempt) => !attempt.is_correct).length;
  const accuracy = Math.round(((total - missed) / total) * 100);
  const weakTopics = Object.values(byTopic)
    .map((topic) => ({ ...topic, pct: Math.round((topic.correct / topic.total) * 100) }))
    .filter((topic) => topic.pct < 72 || topic.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.pct - b.pct)
    .slice(0, 3);
  const topTopic = weakTopics[0]?.topic ?? 'mixed NCLEX topics';

  return {
    total,
    missed,
    accuracy,
    weakTopics,
    tasks: missed > 0
      ? [
          `Review ${Math.min(missed, 5)} missed rationale${missed === 1 ? '' : 's'} today.`,
          `Practice 10 focused questions in ${topTopic}.`,
          'Use Study Coach on one wrong answer before ending practice.',
        ]
      : [
          `Do 10 harder questions in ${topTopic}.`,
          'Complete one NGN case to protect readiness.',
          'Save one high-yield rationale for final review.',
        ],
  };
}

function greeting(isNew, name) {
  const hour = new Date().getHours();
  const hello = isNew ? 'Welcome' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${hello}, ${name}` : hello;
}

function topicColor(pct) {
  return pct >= 72 ? '#29b7a3' : pct >= 60 ? '#e3a72f' : '#e85d4f';
}

function ReadinessRing({ value }) {
  const circumference = 2 * Math.PI * 40;
  const hasValue = value !== null;
  return (
    <svg className="sd-ring" viewBox="0 0 100 100" role="img" aria-label={hasValue ? `Pass probability ${value}%` : 'Pass probability not available yet'}>
      <circle cx="50" cy="50" r="40" fill="none" stroke="#2c7a6e" strokeWidth="10" />
      {hasValue && (
        <circle
          cx="50" cy="50" r="40" fill="none" stroke="#5fe0c9" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${(Math.min(100, value) / 100) * circumference} ${circumference}`}
          transform="rotate(-90 50 50)"
        />
      )}
      <text x="50" y="51" textAnchor="middle" fontSize="21" fontWeight="700" fill="#fff">{hasValue ? `${value}%` : '—'}</text>
      <text x="50" y="66" textAnchor="middle" fontSize="10" fill="#c3e9e1">{hasValue ? 'readiness' : 'not yet'}</text>
    </svg>
  );
}

function Stat({ icon: Icon, tone, label, value, children }) {
  return (
    <div className="sd-card">
      <span className={`sd-icon sd-icon-${tone}`}><Icon size={19} /></span>
      <span className="sd-label">{label}</span>
      <strong className="sd-number">{value}</strong>
      {children}
    </div>
  );
}

function WeeklyActivity({ data }) {
  const max = Math.max(...data, 1);
  // The last bar is today, so label each bar with its real weekday.
  const days = data.map((_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (data.length - 1 - i));
    return i === data.length - 1 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' });
  });
  return (
    <div className="sd-chart">
      {data.map((count, i) => (
        <div key={days[i]} className="sd-chart-col" title={`${count} questions`}>
          <div className="sd-chart-track"><div className="sd-chart-bar" style={{ height: `${(count / max) * 100}%` }} /></div>
          <span>{days[i]}</span>
        </div>
      ))}
    </div>
  );
}

export default function StudentDashboard({ session, onNavigate }) {
  const subscription = useSubscription(session);
  const [loaded, setLoaded] = useState(false);
  const [passProbability, setPassProbability] = useState(null);
  const [streak, setStreak] = useState(0);
  const [savedToday, setSavedToday] = useState(0);
  const [attemptsToday, setAttemptsToday] = useState(null);
  const [dailyTarget, setDailyTarget] = useState(25);
  const [examDate, setExamDate] = useState(null);
  const [daysUntilExam, setDaysUntilExam] = useState(null);
  const [correctionPlan, setCorrectionPlan] = useState(EMPTY_CORRECTION_PLAN);
  const [weeklyActivity, setWeeklyActivity] = useState(Array(7).fill(0));

  useEffect(() => {
    if (!session?.user) return;
    const userId = session.user.id;

    getUserProgress(userId).then(({ data }) => {
      if (!data) return;
      setStreak(data.current_streak ?? 0);
      setSavedToday(data.daily_goal_completed ?? 0);
      setDailyTarget(data.daily_goal_target ?? 25);
    });

    // 500 so that "this week" is not cut off; scores still use the latest 75.
    getRecentAttempts(userId, 500).then(({ data, error }) => {
      if (error) return;
      const attempts = data ?? [];
      const recent = attempts.slice(0, 75);
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const days = Array(7).fill(0);
      attempts.forEach((attempt) => {
        const diff = Math.round((start - new Date(attempt.created_at).setHours(0, 0, 0, 0)) / 86400000);
        if (diff >= 0 && diff < 7) days[6 - diff] += 1;
      });
      setPassProbability(calculatePassProbability(recent));
      setCorrectionPlan(getRecentCorrectionPlan(recent));
      setAttemptsToday(attempts.length ? days[6] : null);
      setWeeklyActivity(days);
      setLoaded(true);
    });

    getStudyPlan(userId).then(({ data }) => {
      if (!data) return;
      if (data.daily_question_target) setDailyTarget(data.daily_question_target);
      if (!data.exam_date) return;
      setExamDate(data.exam_date);
      setDaysUntilExam(Math.max(0, Math.ceil((new Date(data.exam_date) - new Date()) / 86400000)));
    });
  }, [session]);

  const doneToday = attemptsToday ?? savedToday;
  const goalPct = dailyTarget ? Math.min(100, Math.round((doneToday / dailyTarget) * 100)) : 0;
  const remaining = Math.max(0, dailyTarget - doneToday);
  const hasPerformance = correctionPlan.total > 0;
  const isNew = loaded && !hasPerformance;
  const weakest = correctionPlan.weakTopics.find((topic) => topic.missed > 0);
  const firstName = session?.user?.user_metadata?.full_name?.trim().split(/\s+/)[0];

  let heroTitle = 'Your study day';
  let heroText = 'Practice questions and track your readiness.';
  if (isNew) {
    heroTitle = 'Take your first practice set';
    heroText = 'Answer a few questions. Your readiness picture starts from your real results.';
  } else if (loaded) {
    heroTitle = remaining
      ? `${remaining} question${remaining === 1 ? '' : 's'} to finish today's goal`
      : "Today's goal is done";
    heroText = weakest
      ? `Start with ${weakest.topic}, where you have missed the most.`
      : 'Try some harder questions or a timed exam.';
  }

  return (
    <section className="sd">
      <div className="sd-greeting">
        <h1>{greeting(isNew, firstName)}</h1>
        <p>{new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>

      <div className="sd-top">
        <div className="sd-hero">
          <div>
            <h2>{heroTitle}</h2>
            <p>{heroText}</p>
            <div className="sd-actions">
              <button className="sd-btn sd-btn-light" onClick={() => onNavigate('Questions')}>
                <PlayCircle size={17} /> Start practicing
              </button>
              {isNew ? (
                <button className="sd-btn sd-btn-outline" onClick={() => onNavigate('Planner')}>Set exam date</button>
              ) : (
                <button className="sd-btn sd-btn-outline" onClick={() => onNavigate('Exam')}>
                  <Target size={17} /> Take exam
                </button>
              )}
            </div>
          </div>
          <ReadinessRing value={hasPerformance ? passProbability : null} />
        </div>

        <div className="sd-card sd-exam">
          <strong className="sd-countdown">{daysUntilExam ?? '—'}</strong>
          {examDate
            ? <span className="sd-label">days to your exam</span>
            : <button className="sd-link" onClick={() => onNavigate('Planner')}>Set your exam date in Planner</button>}
          {subscription.isBasic && (
            <div className="sd-daily">
              <h3>Question of the day</h3>
              <p className="sd-label">A new question with a full rationale.</p>
              <button className="sd-btn sd-btn-tint" onClick={() => onNavigate('Question of the Day')}>
                Answer today's question <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="sd-stats">
        <Stat icon={Target} tone="coral" label="Daily goal" value={`${doneToday}/${dailyTarget}`}>
          <div className="sd-bar"><span style={{ width: `${goalPct}%`, background: '#e85d4f' }} /></div>
        </Stat>
        <Stat icon={Flame} tone="gold" label="Study streak" value={streak}>
          <span className="sd-label">{streak === 1 ? 'day' : 'days'} in a row</span>
        </Stat>
        <Stat icon={CheckCircle2} tone="teal" label="Recent accuracy" value={hasPerformance ? `${correctionPlan.accuracy}%` : '—'}>
          <span className="sd-label">{hasPerformance ? `last ${correctionPlan.total} answers` : 'no answers yet'}</span>
        </Stat>
        <Stat icon={Activity} tone="violet" label="This week" value={weeklyActivity.reduce((a, b) => a + b, 0)}>
          <span className="sd-label">questions</span>
        </Stat>
      </div>

      <div className="sd-pair">
        <section className="sd-card">
          <h3>Weak areas</h3>
          {correctionPlan.weakTopics.map((topic) => (
            <div className="sd-topic" key={topic.topic}>
              <div><span>{topic.topic}</span><strong>{topic.pct}%</strong></div>
              <div className="sd-bar"><span style={{ width: `${topic.pct}%`, background: topicColor(topic.pct) }} /></div>
            </div>
          ))}
          {!correctionPlan.weakTopics.length && (
            <p className="sd-label">{hasPerformance ? 'No weak topics in your recent answers.' : 'Your focus topics appear here after a few questions.'}</p>
          )}
          <button className="sd-link" onClick={() => onNavigate('Analytics')}>
            <TrendingUp size={15} /> View full analytics
          </button>
        </section>

        <section className="sd-card">
          <h3>Last 7 days</h3>
          {weeklyActivity.some(Boolean)
            ? <WeeklyActivity data={weeklyActivity} />
            : <p className="sd-label">Your daily practice will show here.</p>}
        </section>
      </div>

      <section className="sd-card">
        <h3>Today&apos;s correction plan</h3>
        {hasPerformance ? (
          <>
            <ul className="sd-tasks">
              {correctionPlan.tasks.map((task) => <li key={task}>{task}</li>)}
            </ul>
            <div className="sd-actions">
              <button className="primary-btn" onClick={() => onNavigate('Questions')}><Target size={16} /> Practice</button>
              <button className="ghost-btn" onClick={() => onNavigate('Study Coach')}><Brain size={16} /> Ask Coach</button>
            </div>
          </>
        ) : (
          <p className="sd-label">Your personalized correction plan will appear after your first practice session.</p>
        )}
      </section>

      {!subscription.isBasic && (
        <UpgradeCTA
          session={session}
          requiredPlan="basic"
          onUpgrade={() => onNavigate('Billing')}
          style={{ marginBottom: 0 }}
        />
      )}
    </section>
  );
}
