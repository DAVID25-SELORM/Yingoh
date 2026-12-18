import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

const CATEGORIES = [['academic', 'Academic (course completion)'], ['professional', 'Professional'], ['attendance', 'Attendance']];
const blank = { student: '', category: 'academic', title: '', grade: '', hours: '' };

// Staff issue and revoke certificates for the students of one course.
export default function CourseCertificates({ course, onChanged }) {
  const [data, setData] = useState({ students: [], certificates: [] });
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data: result, error: failure } = await supabase.rpc('course_certificates', { p_course: course.id });
    setLoading(false);
    if (failure) return setError(failure.message);
    setData({ students: result?.students ?? [], certificates: result?.certificates ?? [] });
    onChanged?.(result?.certificates ?? []);
  }, [course.id, onChanged]);
  useEffect(() => { setForm(blank); setMessage(''); setError(''); load(); }, [load]);

  const problem = (failure) => (failure.code === 'P0001' ? failure.message : 'That could not be saved. Please try again.');

  async function issue(event) {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    const { error: failure } = await supabase.rpc('issue_certificate', {
      p_user: form.student, p_course: course.id, p_category: form.category, p_title: form.title,
      p_grade: form.grade || null, p_hours: form.hours === '' ? null : Number(form.hours),
    });
    setBusy(false);
    if (failure) return setError(problem(failure));
    setMessage('Certificate issued. The student has been notified.');
    setForm({ ...blank, category: form.category });
    load();
  }

  async function revoke(certificate) {
    const reason = window.prompt(`Why is "${certificate.title}" for ${certificate.student} being revoked?`);
    if (!reason?.trim()) return;
    setBusy(true); setMessage(''); setError('');
    const { error: failure } = await supabase.rpc('revoke_certificate', { p_certificate: certificate.id, p_reason: reason });
    setBusy(false);
    if (failure) return setError(problem(failure));
    setMessage('Certificate revoked.');
    load();
  }

  const issued = data.certificates.filter((item) => item.status === 'active').length;
  const revoked = data.certificates.filter((item) => item.status === 'revoked').length;

  return (
    <div className="instructor-panel instructor-wide-panel">
      <div className="instructor-panel-head"><h3>Certificates for {course.title}</h3></div>
      <p className="instructor-muted">{issued} issued · {revoked} revoked · {data.students.length} enrolled student{data.students.length === 1 ? '' : 's'}</p>
      {error && <p role="alert" className="save-error">{error}</p>}
      {message && <p role="status" style={{ color: '#135f55', fontWeight: 700 }}>{message}</p>}
      {loading ? <p className="instructor-muted">Loading…</p> : !data.students.length ? (
        <p className="instructor-muted">No students are enrolled in this course yet, so there is nobody to issue a certificate to.</p>
      ) : (
        <form onSubmit={issue} style={{ display: 'grid', gap: 10, maxWidth: 520, margin: '12px 0' }}>
          <label>Student
            <select required value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })}>
              <option value="">Choose a student</option>
              {data.students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
            </select></label>
          <label>Type
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
          <label>Certificate title
            <input required minLength={3} maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. NCLEX-RN Preparation: Completion" /></label>
          <label>Grade (optional)
            <input maxLength={40} value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} placeholder="e.g. Pass, 87%" /></label>
          <label>Credit hours (optional)
            <input type="number" min="0" max="1000" step="0.5" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></label>
          <button className="primary-btn" disabled={busy}>{busy ? 'Saving…' : 'Issue certificate'}</button>
        </form>
      )}
      {!!data.certificates.length && (
        <div className="transcript-table-wrap">
          <table className="transcript-table">
            <thead><tr><th>Student</th><th>Certificate</th><th>Type</th><th>Issued</th><th>Status</th><th /></tr></thead>
            <tbody>{data.certificates.map((item) => (
              <tr key={item.id}>
                <td>{item.student}</td><td>{item.title}</td><td>{item.category}</td>
                <td>{new Date(item.issued_at).toLocaleDateString()}</td><td>{item.status}</td>
                <td>{item.status === 'active' && <button className="ghost-btn" disabled={busy} onClick={() => revoke(item)}>Revoke</button>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
