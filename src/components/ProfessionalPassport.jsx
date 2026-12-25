import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Award, Bell, Briefcase, Download, GraduationCap, Lock, Pencil, Plus, ScrollText, Share2, Trash2 } from 'lucide-react';
import { learningRequest as request } from '../services/lifelong';
import PassportExport from './PassportExport';
import PassportShare from './PassportShare';

const text = (key, label, extra = {}) => ({ key, label, type: 'text', max: 160, ...extra });
const date = (key, label) => ({ key, label, type: 'date' });

export const KINDS = {
  registration: {
    table: 'passport_registrations', title: 'Registration and licence', one: 'registration or licence', icon: ScrollText,
    empty: 'Keep your expiry date and get a reminder.',
    fields: [
      text('regulator', 'Regulator or body', { required: true }), text('jurisdiction', 'Country or state', { max: 80 }),
      text('category', 'Category', { max: 120 }),
      { key: 'status', label: 'Status (as you report it)', type: 'select', options: ['Active', 'Pending', 'Lapsed', 'Expired'] },
      text('registration_number', 'Registration number (kept private)', { type: 'secret', max: 80 }),
      date('issue_date', 'Issue date'), date('expiry_date', 'Expiry date'),
    ],
    heading: (r) => r.category || 'Registration',
    detail: (r) => [r.regulator, r.expiry_date && `expires ${show(r.expiry_date)}`],
  },
  qualification: {
    table: 'passport_qualifications', title: 'Qualifications', one: 'qualification', icon: GraduationCap,
    empty: 'Your nursing degrees and diplomas.',
    fields: [text('title', 'Qualification', { required: true }), text('institution', 'Institution'), text('country', 'Country', { max: 80 }), date('completed_on', 'Completion date')],
    heading: (r) => r.title,
    detail: (r) => [r.institution, r.country, r.completed_on?.slice(0, 4)],
  },
  employment: {
    table: 'passport_employment', title: 'Work experience', one: 'work experience', icon: Briefcase,
    empty: 'Where you have worked.',
    fields: [
      text('role', 'Role or title', { required: true }), text('employer', 'Employer or facility', { required: true }),
      text('department', 'Department or specialty', { max: 120 }), text('country', 'Country', { max: 80 }),
      date('start_date', 'Start date'), date('end_date', 'End date (leave empty if current)'),
      { key: 'description', label: 'Summary of responsibilities', type: 'area', max: 1500 },
    ],
    heading: (r) => r.role,
    detail: (r) => [r.employer, r.start_date && `${r.start_date.slice(0, 4)} to ${r.end_date ? r.end_date.slice(0, 4) : 'now'}`],
  },
  training: {
    table: 'passport_trainings', title: 'Certificates and training', one: 'certificate or training', icon: Award,
    empty: 'Courses and certificates you have earned.',
    fields: [
      text('name', 'Certificate or course name', { required: true }), text('provider', 'Provider'),
      text('certificate_ref', 'Certificate ID', { max: 80 }), date('issue_date', 'Issue date'), date('expiry_date', 'Expiry date'),
    ],
    heading: (r) => r.name,
    detail: (r) => [r.provider, r.expiry_date && `expires ${show(r.expiry_date)}`],
  },
};

const PROFILE_FIELDS = [
  text('display_name', 'Name', { max: 120 }), text('professional_title', 'Professional title', { max: 120 }),
  text('country', 'Country', { max: 80 }), text('specialty', 'Practice area', { max: 120 }),
  { key: 'summary', label: 'Professional summary', type: 'area', max: 1500 },
];

function show(value) {
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function daysUntil(value) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${value}T00:00:00`) - today) / 86400000);
}

function expiryLabel(days) {
  if (days < 0) return 'Expired';
  if (days === 0) return 'Expires today';
  return `Expires in ${days} day${days === 1 ? '' : 's'}`;
}

function RecordForm({ heading, fields, initial, busy, error, onSave, onCancel, onDelete }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? ''])));
  const [reveal, setReveal] = useState(false);
  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));
  return (
    <section className="sd">
      <div>
        <button className="sd-link" onClick={onCancel}><ArrowLeft size={15} /> Back to Passport</button>
        <h1 className="pp-title">{heading}</h1>
      </div>
      <form className="sd-card pp-form" onSubmit={(event) => { event.preventDefault(); onSave(draft); }}>
        {fields.map((f) => (
          <label key={f.key} className={f.type === 'area' || f.type === 'secret' ? 'pp-wide' : undefined}>
            {f.label}
            {f.type === 'select' ? (
              <select value={draft[f.key]} onChange={set(f.key)}>
                <option value="">Choose…</option>
                {f.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : f.type === 'area' ? (
              <textarea rows={4} maxLength={f.max} value={draft[f.key]} onChange={set(f.key)} />
            ) : (
              <input
                type={f.type === 'secret' ? (reveal ? 'text' : 'password') : f.type}
                autoComplete="off" maxLength={f.max} required={f.required}
                value={draft[f.key]} onChange={set(f.key)}
              />
            )}
            {f.type === 'secret' && (
              <button type="button" className="sd-link" onClick={() => setReveal((v) => !v)}>{reveal ? 'Hide number' : 'Show number'}</button>
            )}
          </label>
        ))}
        {error && <p role="alert" className="pp-error pp-wide">{error}</p>}
        <div className="sd-actions pp-wide">
          <button className="primary-btn" disabled={busy}>Save</button>
          <button type="button" className="ghost-btn" onClick={onCancel}>Cancel</button>
          {onDelete && <button type="button" className="ghost-btn pp-delete" disabled={busy} onClick={onDelete}><Trash2 size={15} /> Delete</button>}
        </div>
      </form>
    </section>
  );
}

export default function ProfessionalPassport({ session, onNavigate }) {
  const userId = session.user.id;
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const year = new Date().getFullYear();
    const mine = (table, columns = '*') => request((db) => db.from(table).select(columns).eq('user_id', userId));
    const [profile, certificates, cpd, ...lists] = await Promise.all([
      request((db) => db.from('passport_profiles').select('*').eq('user_id', userId).maybeSingle()),
      mine('user_certificates', 'id,title,category,issued_at,status'),
      mine('cpd_records', 'hours,completed_on,source'),
      ...Object.values(KINDS).map((kind) => mine(kind.table)),
    ]);
    setData({
      profile: profile ?? {},
      certificates: (certificates ?? []).filter((c) => c.status === 'active' && c.category !== 'achievement'),
      cpdHours: (cpd ?? []).filter((r) => r.completed_on?.startsWith(String(year))).reduce((sum, r) => sum + Number(r.hours || 0), 0),
      cpdSelfReported: (cpd ?? []).some((r) => r.completed_on?.startsWith(String(year)) && r.source === 'external'),
      records: Object.fromEntries(Object.keys(KINDS).map((key, i) => [key, lists[i] ?? []])),
    });
  }, [userId]);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  async function act(work) {
    setBusy(true); setError('');
    try { await work(); await load(); setEditing(null); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (!data) {
    return <section className="content-band">{error ? <p role="alert" className="pp-error">{error}</p> : <p role="status">Loading your Passport…</p>}</section>;
  }

  const { profile, records, certificates, cpdHours } = data;
  const name = profile.display_name || session.user.user_metadata?.full_name || '';
  const cancel = () => { setError(''); setEditing(null); };

  if (editing?.kind === 'export') {
    return <PassportExport name={name} email={session.user.email} data={data} onBack={cancel} />;
  }

  if (editing?.kind === 'share') {
    return <PassportShare userId={userId} data={data} onBack={cancel} />;
  }

  if (editing?.kind === 'profile') {
    return (
      <RecordForm
        heading="Edit profile" fields={PROFILE_FIELDS} initial={{ ...profile, display_name: name }}
        busy={busy} error={error} onCancel={cancel}
        onSave={(draft) => act(() => request((db) => db.from('passport_profiles').upsert({ ...draft, user_id: userId, updated_at: new Date().toISOString() })))}
      />
    );
  }

  if (editing) {
    const kind = KINDS[editing.kind];
    const { record } = editing;
    const save = (draft) => {
      const row = Object.fromEntries(kind.fields.map((f) => [f.key, f.type === 'date' ? draft[f.key] || null : draft[f.key].trim()]));
      return act(() => request((db) => (record
        ? db.from(kind.table).update(row).eq('id', record.id)
        : db.from(kind.table).insert({ ...row, user_id: userId }))));
    };
    return (
      <RecordForm
        key={record?.id ?? editing.kind}
        heading={`${record ? 'Edit' : 'Add'} ${kind.one}`} fields={kind.fields} initial={record}
        busy={busy} error={error} onCancel={cancel} onSave={save}
        onDelete={record ? () => {
          if (window.confirm(`Delete this ${kind.one}? This cannot be undone.`)) act(() => request((db) => db.from(kind.table).delete().eq('id', record.id)));
        } : undefined}
      />
    );
  }

  const expiring = ['registration', 'training']
    .flatMap((key) => records[key].filter((r) => r.expiry_date).map((r) => ({ key, record: r, days: daysUntil(r.expiry_date) })))
    .filter((x) => x.days <= 90)
    .sort((a, b) => a.days - b.days);
  const reminders = profile.reminders_enabled !== false;
  const hasProfile = Boolean(profile.professional_title || profile.summary);
  const filled = [hasProfile, records.registration.length, records.qualification.length, records.employment.length, records.training.length + certificates.length].filter(Boolean).length;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'RN';

  return (
    <section className="sd">
      <div className="sd-greeting">
        <h1>Professional Passport</h1>
        <p><Lock size={13} /> Your Passport is private. It is your own record, not a licence issued by a regulator.</p>
        <button className="ghost-btn pp-export-btn" onClick={() => setEditing({ kind: 'export' })}><Download size={15} /> Export to PDF</button>
        <button className="ghost-btn pp-export-btn" onClick={() => setEditing({ kind: 'share' })}><Share2 size={15} /> Share link</button>
      </div>
      {error && <p role="alert" className="pp-error">{error}</p>}

      <div className="sd-hero">
        <div className="pp-who">
          <span className="pp-avatar" aria-hidden="true">{initials}</span>
          <div>
            <h2>{name || 'Your name'}</h2>
            <p>{[profile.professional_title, profile.country, profile.specialty].filter(Boolean).join(' · ') || 'Add your title, country and practice area.'}</p>
            <small>{filled} of 5 sections filled</small>
            <div className="pp-meter"><span style={{ width: `${filled * 20}%` }} /></div>
          </div>
        </div>
        <button className="sd-btn sd-btn-light" onClick={() => setEditing({ kind: 'profile' })}><Pencil size={15} /> Edit profile</button>
      </div>
      {profile.summary && <p className="sd-card pp-summary">{profile.summary}</p>}

      <div className="sd-stats">
        {[['Qualifications', records.qualification.length], ['Registrations', records.registration.length], ['Certificates', records.training.length + certificates.length], ['CPD hours this year', cpdHours]].map(([label, value]) => (
          <div className="sd-card" key={label}><span className="sd-label">{label}</span><strong className="sd-number">{value}</strong></div>
        ))}
      </div>

      {expiring.length > 0 && (
        <div className="sd-card pp-warning">
          <Bell size={18} />
          <div>
            {expiring.map((x) => (
              <p key={x.record.id}><strong>{KINDS[x.key].heading(x.record)}: {expiryLabel(x.days).toLowerCase()}</strong></p>
            ))}
          </div>
        </div>
      )}

      <div className="sd-pair">
        {Object.entries(KINDS).map(([key, kind]) => {
          const Icon = kind.icon;
          const own = key === 'training' ? certificates : [];
          return (
            <section className="sd-card" key={key} aria-label={kind.title}>
              <div className="pp-head">
                <h3>{kind.title}</h3>
                <button className="ghost-btn" aria-label={`Add ${kind.one}`} onClick={() => setEditing({ kind: key })}><Plus size={15} /> Add</button>
              </div>
              {own.map((c) => (
                <div className="pp-item" key={c.id}>
                  <span className="sd-icon sd-icon-teal"><Icon size={18} /></span>
                  <div>
                    <strong>{c.title}</strong>
                    <span className="sd-label">NurseFaculty{c.issued_at ? ` · ${show(c.issued_at)}` : ''}</span>
                    <span className="pp-tag pp-tag-own">NurseFaculty course completion</span>
                  </div>
                </div>
              ))}
              {records[key].map((r) => {
                const days = r.expiry_date ? daysUntil(r.expiry_date) : null;
                return (
                  <div className="pp-item" key={r.id}>
                    <span className="sd-icon sd-icon-teal"><Icon size={18} /></span>
                    <div>
                      <strong>{kind.heading(r)}</strong>
                      <span className="sd-label">{kind.detail(r).filter(Boolean).join(' · ')}</span>
                      <span className="pp-tag">Entered by you</span>
                      {days !== null && days <= 90 && <span className="pp-tag pp-tag-warn">{expiryLabel(days)}</span>}
                      {r.registration_number && <span className="pp-tag">Number hidden</span>}
                    </div>
                    <button className="pp-edit" aria-label={`Edit ${kind.heading(r)}`} onClick={() => setEditing({ kind: key, record: r })}><Pencil size={15} /></button>
                  </div>
                );
              })}
              {!records[key].length && !own.length && <p className="sd-label">{kind.empty}</p>}
            </section>
          );
        })}
      </div>

      <section className="sd-card">
        <label className="pp-check">
          <input
            type="checkbox" checked={reminders} disabled={busy}
            onChange={() => act(() => request((db) => db.from('passport_profiles').upsert({ user_id: userId, reminders_enabled: !reminders })))}
          />
          Remind me in the app 90, 30 and 7 days before a licence or certificate expires
        </label>
        <div className="sd-actions">
          <button className="ghost-btn" onClick={() => onNavigate('CPD Centre')}>My CPD record</button>
          <button className="ghost-btn" onClick={() => onNavigate('Certificates')}>My certificates</button>
          <button className="ghost-btn" onClick={() => onNavigate('Professional CV')}>Build my CV</button>
        </div>
      </section>
    </section>
  );
}
