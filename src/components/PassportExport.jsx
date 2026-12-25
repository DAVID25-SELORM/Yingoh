import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Download } from 'lucide-react';

const long = (value) => new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const expiry = (value) => (value ? `${new Date(`${value}T23:59:59`) < new Date() ? 'Expired' : 'Expires'} ${long(value)}` : '');
const OWN = 'Entered by the nurse';

function Entry({ title, lines, source, when }) {
  return (
    <div className="pp-row">
      <div>
        <strong>{title}</strong>
        {lines.filter(Boolean).map((line, i) => <div key={i}>{line}</div>)}
        <div className="pp-source">{source}</div>
      </div>
      <span>{when}</span>
    </div>
  );
}

// Each section is offered only when there is something to print.
export function sections({ profile, records, certificates, cpdHours, cpdSelfReported }, chosen) {
  const join = (...parts) => parts.filter(Boolean).join(', ');
  return [
    ['summary', 'Professional summary', profile.summary ? 1 : 0, () => <p className="pp-about">{profile.summary}</p>],
    ['registration', 'Registration and licence', records.registration.length, () => records.registration.map((r) => (
      <Entry key={r.id} title={r.category || 'Registration'} source={OWN} when={expiry(r.expiry_date)}
        lines={[join(r.regulator, r.jurisdiction), r.status && `Status as reported: ${r.status}`, chosen.numbers && r.registration_number && `Registration number: ${r.registration_number}`]} />
    ))],
    ['qualification', 'Qualifications', records.qualification.length, () => records.qualification.map((r) => (
      <Entry key={r.id} title={r.title} source={OWN} when={r.completed_on?.slice(0, 4)} lines={[join(r.institution, r.country)]} />
    ))],
    ['employment', 'Work experience', records.employment.length, () => records.employment.map((r) => (
      <Entry key={r.id} title={r.role} source={OWN}
        when={r.start_date ? `${r.start_date.slice(0, 4)} to ${r.end_date ? r.end_date.slice(0, 4) : 'now'}` : ''}
        lines={[join(r.employer, r.department, r.country), r.description]} />
    ))],
    ['training', 'Certificates and training', records.training.length + certificates.length, () => (
      <>
        {certificates.map((c) => <Entry key={c.id} title={c.title} source="NurseFaculty course completion" when={c.issued_at ? long(c.issued_at) : ''} lines={[]} />)}
        {records.training.map((r) => (
          <Entry key={r.id} title={r.name} source={OWN} when={expiry(r.expiry_date) || (r.issue_date ? long(r.issue_date) : '')}
            lines={[r.provider, r.certificate_ref && `Certificate ID: ${r.certificate_ref}`]} />
        ))}
      </>
    )],
    ['cpd', 'CPD', cpdHours ? 1 : 0, () => (
      <Entry title={`${cpdHours} hours recorded in ${new Date().getFullYear()}`} when=""
        lines={[]} source={cpdSelfReported ? 'Includes activities entered by the nurse' : 'Recorded by NurseFaculty'} />
    )],
  ].filter(([, , count]) => count);
}

// The printed page and the shared link show the same sheet; children are the footer note.
export function PassportSheet({ name, email, data, chosen, children }) {
  const { profile } = data;
  return (
    <article className="pp-sheet">
      <header>
        <div>
          <h2>{name || 'Name not added'}</h2>
          <div>{[profile.professional_title, profile.country, profile.specialty].filter(Boolean).join(' · ')}</div>
          {chosen.email && <div>{email}</div>}
        </div>
        <div className="pp-mark"><img src="/nursefaculty-mark.png" alt="" /><span>Professional Passport</span></div>
      </header>
      {sections(data, chosen).filter(([key]) => chosen[key]).map(([key, title, , body]) => (
        <section key={key}>
          {key !== 'summary' && <h4>{title}</h4>}
          {body()}
        </section>
      ))}
      <footer>{children}</footer>
    </article>
  );
}

export default function PassportExport({ name, email, data, onBack }) {
  const [chosen, setChosen] = useState({ summary: true, registration: true, qualification: true, employment: true, training: true, cpd: true, numbers: false, email: false });
  const toggle = (key) => () => setChosen((current) => ({ ...current, [key]: !current[key] }));
  const available = sections(data, chosen);
  const { records } = data;

  // The browser uses the page title as the suggested PDF file name.
  useEffect(() => {
    const previous = document.title;
    document.title = `${name || 'My'} - Professional Passport`;
    return () => { document.title = previous; };
  }, [name]);

  const sheet = (
    <PassportSheet name={name} email={email} data={data} chosen={chosen}>
      Prepared by the nurse on {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} from their own NurseFaculty records.
      This is not a licence or a verification from any regulator. Check licences with the issuing body.
    </PassportSheet>
  );

  const option = (key, label, note) => (
    <label className="pp-option" key={key}>
      <input type="checkbox" checked={chosen[key]} onChange={toggle(key)} />
      <span>{label}{note && <small>{note}</small>}</span>
    </label>
  );

  return (
    <section className="sd">
      <div>
        <button className="sd-link" onClick={onBack}><ArrowLeft size={15} /> Back to Passport</button>
        <h1 className="pp-title">Export to PDF</h1>
      </div>
      <div className="pp-export">
        <div className="pp-choices">
          <div className="sd-card">
            <h3>Sections to include</h3>
            {available.map(([key, label]) => option(key, label))}
            {!available.length && <p className="sd-label">Add records to your Passport first.</p>}
          </div>
          <div className="sd-card">
            <h3>Private details</h3>
            <p className="sd-label">Left out unless you turn them on.</p>
            {records.registration.some((r) => r.registration_number) && option('numbers', 'Registration numbers')}
            {option('email', 'Email address')}
          </div>
          <button className="sd-btn pp-save" onClick={() => window.print()}><Download size={16} /> Save as PDF</button>
          <p className="sd-label">Opens your device&rsquo;s print window. Choose &ldquo;Save as PDF&rdquo;.</p>
        </div>
        <div className="pp-preview" aria-label="Preview">{sheet}</div>
      </div>
      {createPortal(<div className="pp-print">{sheet}</div>, document.body)}
    </section>
  );
}
