import React, { useEffect, useState } from 'react';
import { learningRequest as request } from '../services/lifelong';
import { PassportSheet } from './PassportExport';

// What someone with a share link sees. The server has already left out everything the nurse did not choose.
export default function SharedPassport({ token }) {
  const [shared, setShared] = useState(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    request((db) => db.rpc('view_shared_passport', { p_token: token }))
      .then((result) => { if (current) setShared(result ?? null); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [token]);

  if (!shared) {
    return (
      <main className="pp-public">
        <div className="sd-card pp-gone">
          {failed ? <><h3>This page could not be loaded</h3><p className="sd-label">Check your connection and refresh.</p></>
            : shared === null ? <><h3>This link is no longer available</h3><p className="sd-label">It has ended or the nurse turned it off. Ask them for a new one.</p></>
              : <p role="status">Loading…</p>}
        </div>
      </main>
    );
  }

  const data = {
    profile: shared,
    records: {
      registration: shared.registration ?? [], qualification: shared.qualification ?? [],
      employment: shared.employment ?? [], training: shared.training ?? [],
    },
    certificates: shared.certificates ?? [],
    cpdHours: Number(shared.cpd_hours ?? 0),
    cpdSelfReported: shared.cpd_self_reported,
  };
  const chosen = { ...Object.fromEntries(shared.sections.map((key) => [key, true])), numbers: true, email: Boolean(shared.email) };

  return (
    <main className="pp-public">
      <p className="sd-label">NurseFaculty · Shared Professional Passport</p>
      <PassportSheet name={shared.name} email={shared.email} data={data} chosen={chosen}>
        Shared by the nurse from their own NurseFaculty records. This is not a licence or a verification from any regulator. Check licences with the issuing body.
        <br />This link ends on {new Date(shared.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
      </PassportSheet>
    </main>
  );
}
