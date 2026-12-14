import React, { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

const OPTIONS = [['', 'Off'], ['1', '30-Day plan or higher'], ['2', '90-Day plan or higher'], ['3', '180-Day plan or higher'], ['4', '365-Day plan only']];

// Admins choose which paying learners join this course automatically.
export default function CourseAutoEnroll({ courseId, onSaved }) {
  const [level, setLevel] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('course_auto_enroll').select('min_level').eq('course_id', courseId).then(({ data, error: failure }) => {
      if (failure) setError('Could not load automatic enrollment.');
      else setLevel(String(data?.[0]?.min_level ?? ''));
      setBusy(false);
    });
  }, [courseId]);

  async function change(event) {
    const next = event.target.value;
    setBusy(true);
    setMessage('');
    setError('');
    const { data, error: failure } = await supabase.rpc('set_course_auto_enroll', { p_course: courseId, p_level: next ? Number(next) : null });
    setBusy(false);
    if (failure) return setError(failure.code === 'P0001' ? failure.message : 'Automatic enrollment could not be changed.');
    setLevel(next);
    onSaved?.();
    setMessage(next ? `Saved. ${data} current learner${data === 1 ? '' : 's'} added.` : 'Automatic enrollment is off. Nobody was removed.');
  }

  return (
    <div style={{ marginTop: 10, fontSize: '0.82rem', color: '#42585e' }}>
      <label>Enroll automatically: <select value={level} onChange={change} disabled={busy}>
        {OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {level && Number(level) < 3 && <p style={{ margin: '6px 0 0', color: '#875f08' }}>Assignments only open on the 180-Day plan or higher.</p>}
      {message && <p role="status" style={{ margin: '6px 0 0' }}>{message}</p>}
      {error && <p role="alert" className="save-error">{error}</p>}
    </div>
  );
}
