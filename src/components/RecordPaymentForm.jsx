import React, { useState } from 'react';
import { supabase } from '../services/supabase';
import { formatGhs, ghsMinor } from '../utils/money';

const METHODS = [['mobile_money', 'Mobile Money'], ['cash', 'Cash'], ['bank_transfer', 'Bank transfer'], ['other', 'Other']];
const today = () => new Date().toLocaleDateString('en-CA');
const empty = () => ({ email: '', plan: '', currency: 'GHS', amount: '', method: 'mobile_money', reference: '', paidOn: today() });
const field = { height: 38, borderRadius: 8, border: '1px solid #dbe6e4', padding: '0 12px' };

// Payments received outside the app. The database function checks the role and every value.
export default function RecordPaymentForm({ plans, onRecorded }) {
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const plan = plans.find((item) => item.id === form.plan);
  const listPrice = plan ? (form.currency === 'USD' ? Number(plan.price_usd) : ghsMinor(plan.price_usd) / 100) : null;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (!window.confirm(`Record ${form.currency} ${form.amount} from ${form.email.trim()} and activate ${plan.name}?`)) return;
    setBusy(true);
    const { data, error: failure } = await supabase.rpc('admin_record_manual_payment', {
      p_email: form.email.trim(), p_plan: form.plan, p_amount: Number(form.amount), p_currency: form.currency,
      p_method: form.method, p_reference: form.reference.trim(), p_paid_on: form.paidOn,
    });
    setBusy(false);
    // P0001 is a message raised on purpose by the function; anything else is not for the screen.
    if (failure) return setError(failure.code === 'P0001' ? failure.message : 'The payment could not be recorded. Please try again.');
    setForm(empty());
    onRecorded(`Payment recorded. ${data.plan_name} is active until ${new Date(data.expires_at).toLocaleDateString()}.`);
  }

  return (
    <form className="qm-editor" style={{ marginBottom: 16 }} onSubmit={submit} aria-label="Record payment">
      <div className="qm-editor-header"><strong>Record a payment received outside the app</strong></div>
      <div className="qm-form-grid">
        <label className="qm-form-row">User email<input type="email" required value={form.email} onChange={set('email')} style={field} /></label>
        <label className="qm-form-row">Plan<select required value={form.plan} onChange={set('plan')} style={field}>
          <option value="">Choose a plan</option>
          {plans.map((item) => <option key={item.id} value={item.id}>{item.name} — ${item.price_usd} / {formatGhs(item.price_usd)}</option>)}
        </select></label>
        <label className="qm-form-row">Currency<select value={form.currency} onChange={set('currency')} style={field}><option>GHS</option><option>USD</option></select></label>
        <label className="qm-form-row">Amount received<input type="number" required min="0.01" step="0.01" value={form.amount} onChange={set('amount')} placeholder={listPrice?.toFixed(2) ?? ''} style={field} /></label>
        <label className="qm-form-row">Payment method<select value={form.method} onChange={set('method')} style={field}>
          {METHODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="qm-form-row">Receipt or transaction reference<input required minLength={3} maxLength={100} value={form.reference} onChange={set('reference')} style={field} /></label>
        <label className="qm-form-row">Date paid<input type="date" required max={today()} value={form.paidOn} onChange={set('paidOn')} style={field} /></label>
      </div>
      {error && <p role="alert" style={{ margin: '12px 0 0', color: '#8a2c21', fontSize: '0.85rem', fontWeight: 700 }}>{error}</p>}
      <div className="editor-footer"><button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Recording…' : 'Record payment'}</button></div>
    </form>
  );
}
