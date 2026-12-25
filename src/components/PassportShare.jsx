import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy } from 'lucide-react';
import { learningRequest as request } from '../services/lifelong';
import { sections } from './PassportExport';

const day = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const opened = (link) => {
  if (!link.open_count) return 'Not opened yet';
  return `Opened ${link.open_count === 1 ? 'once' : `${link.open_count} times`}, last on ${day(link.last_opened_at)}`;
};
const state = (link) => {
  if (link.revoked_at) return 'Off';
  return new Date(link.expires_at) <= new Date() ? 'Ended' : 'Active';
};

export default function PassportShare({ userId, data, onBack }) {
  const available = sections(data, {});
  const [chosen, setChosen] = useState(() => Object.fromEntries(available.map(([key]) => [key, true])));
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(30);
  const [links, setLinks] = useState([]);
  const [created, setCreated] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const picked = available.map(([key]) => key).filter((key) => chosen[key]);
  const toggle = (key) => () => setChosen((current) => ({ ...current, [key]: !current[key] }));

  const load = useCallback(async () => {
    const rows = await request((db) => db.from('passport_share_links')
      .select('id,label,sections,show_numbers,show_email,created_at,expires_at,revoked_at,open_count,last_opened_at')
      .eq('user_id', userId).order('created_at', { ascending: false }));
    setLinks(rows ?? []);
  }, [userId]);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  async function act(work) {
    setBusy(true); setError('');
    try { await work(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const create = () => act(async () => {
    const token = await request((db) => db.rpc('create_passport_share', {
      p_label: label, p_sections: picked, p_show_numbers: Boolean(chosen.numbers), p_show_email: Boolean(chosen.email), p_days: days,
    }));
    setCreated(`${window.location.origin}/#/SharedPassport/${token}`);
    setCopied(false);
    setLabel('');
  });

  const turnOff = (link) => {
    if (window.confirm('Turn off this link? Anyone who has it will no longer see your Passport.')) {
      act(() => request((db) => db.rpc('revoke_passport_share', { p_id: link.id })));
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(created); setCopied(true); } catch { setError('Could not copy. Select the link and copy it yourself.'); }
  };

  const option = (key, text) => (
    <label className="pp-option" key={key}>
      <input type="checkbox" checked={Boolean(chosen[key])} onChange={toggle(key)} />
      <span>{text}</span>
    </label>
  );

  const until = new Date(); until.setDate(until.getDate() + days);

  return (
    <section className="sd">
      <div>
        <button className="sd-link" onClick={onBack}><ArrowLeft size={15} /> Back to Passport</button>
        <h1 className="pp-title">Share your Passport</h1>
        <p className="sd-label">Anyone who has the link can see what you choose here, without signing in.</p>
      </div>
      {error && <p role="alert" className="pp-error">{error}</p>}

      {created && (
        <div className="sd-card pp-ready">
          <h3>Your link is ready</h3>
          <div className="pp-link">
            <input readOnly aria-label="Share link" value={created} onFocus={(event) => event.target.select()} />
            <button className="sd-btn pp-save" onClick={copy}><Copy size={15} /> {copied ? 'Copied' : 'Copy link'}</button>
          </div>
          <p className="sd-label">Copy it now. For your safety we don&rsquo;t keep the link itself, so it can&rsquo;t be shown again.</p>
        </div>
      )}

      <form className="pp-share" onSubmit={(event) => { event.preventDefault(); create(); }}>
        <div className="sd-card">
          <h3>Sections to share</h3>
          {available.map(([key, title]) => option(key, title))}
          {!available.length && <p className="sd-label">Add records to your Passport first.</p>}
        </div>
        <div className="pp-choices">
          <div className="sd-card">
            <h3>Private details</h3>
            <p className="sd-label">Left out unless you turn them on.</p>
            {data.records.registration.some((r) => r.registration_number) && option('numbers', 'Registration numbers')}
            {option('email', 'Email address')}
          </div>
          <div className="sd-card">
            <label className="pp-field">
              Who is it for? (only you see this)
              <input maxLength={120} value={label} onChange={(event) => setLabel(event.target.value)} />
            </label>
            <fieldset className="pp-days">
              <legend>Link stops working after</legend>
              {[7, 30, 90].map((n) => (
                <label key={n}><input type="radio" name="days" checked={days === n} onChange={() => setDays(n)} /> {n} days</label>
              ))}
            </fieldset>
            <p className="sd-label">{day(until)}</p>
          </div>
          <button className="sd-btn pp-save" disabled={busy || !picked.length}>Create link</button>
        </div>
      </form>

      {links.length > 0 && (
        <div className="sd-card">
          <h3>Your links</h3>
          {links.map((link) => (
            <div className="pp-shared" key={link.id}>
              <div>
                <strong>{link.label || 'Shared link'}</strong> <span className={state(link) === 'Active' ? 'pp-tag pp-tag-own' : 'pp-tag'}>{state(link)}</span>
                <span className="sd-label">
                  {[
                    link.revoked_at ? `Turned off ${day(link.revoked_at)}` : `${state(link) === 'Ended' ? 'Ended' : 'Ends'} ${day(link.expires_at)}`,
                    opened(link),
                    `${link.sections.length} section${link.sections.length === 1 ? '' : 's'}`,
                    link.show_numbers && 'registration numbers shown',
                    link.show_email && 'email shown',
                  ].filter(Boolean).join(' · ')}
                </span>
              </div>
              {state(link) === 'Active' && <button className="ghost-btn pp-delete" disabled={busy} onClick={() => turnOff(link)}>Turn off</button>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
