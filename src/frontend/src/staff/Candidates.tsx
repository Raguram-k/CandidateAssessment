import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../api';
import type { CandidateFilters, IssuedCode } from '../api/types';
import {
  ErrorAlert, FlagBadge, IssuedCodePanel, Loading, Modal, PageHeader, StatusBadge, errorMessage, fmtDate, maskPhone, useLoad,
} from '../components/ui';
import { FilterBar, ScoreCell } from './shared';
import { ReadinessWarning } from './ReadinessWarning';
import { hasRole, useStaff } from './StaffApp';

export default function Candidates() {
  const user = useStaff();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<CandidateFilters>({});
  const onFilters = useCallback((f: CandidateFilters) => setFilters(f), []);
  const { data, error, loading, reload } = useLoad(() => staffApi.searchCandidates(filters), [filters]);
  const [registering, setRegistering] = useState(false);
  const canRegister = hasRole(user, 'Admin');

  return (
    <>
      <PageHeader
        title="Candidates"
        subtitle="One row per attempt. Open a row to see answers, proctoring and feedback."
        actions={canRegister && <button className="btn btn-primary" onClick={() => setRegistering(true)}>+ Register candidate</button>}
      />
      <ReadinessWarning />
      <div className="card">
        <FilterBar value={filters} onChange={onFilters} />
        <ErrorAlert message={error} onRetry={reload} />
        {loading && !data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th><th>Phone</th><th>Attempt</th><th>Status</th>
                  <th>Technical</th><th>SQL</th><th>Aptitude</th><th>Proctoring</th><th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {data?.map((r) => (
                  <tr key={r.attemptId} className="row-link" tabIndex={0}
                    onClick={() => navigate(`/staff/attempts/${r.attemptId}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/staff/attempts/${r.attemptId}`)}>
                    <td><Link to={`/staff/candidates/${r.candidateId}`} className="cand-name-link" title="Open candidate profile" onClick={(e) => e.stopPropagation()}><b>{r.name}</b></Link>{r.email && <div className="small muted">{r.email}</div>}</td>
                    <td className="mono nowrap">{maskPhone(r.phone)}</td>
                    <td>#{r.attemptNo}</td>
                    <td><StatusBadge status={r.status} />{r.resumeCount > 0 && <div className="small muted">Resumed {r.resumeCount}×</div>}</td>
                    <td><ScoreCell s={r.scores.TECH} showLanguage /></td>
                    <td><ScoreCell s={r.scores.SQL} /></td>
                    <td><ScoreCell s={r.scores.APT} /></td>
                    <td>{r.flagged ? <FlagBadge /> : <span className="muted">—</span>}</td>
                    <td className="nowrap">{fmtDate(r.registeredAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data?.length === 0 && <div className="empty">No candidates match these filters.</div>}
            {!!data?.length && <div className="table-footer">{data.length} attempt{data.length === 1 ? '' : 's'}</div>}
          </div>
        )}
      </div>
      {registering && <RegisterDialog onClose={() => setRegistering(false)} onDone={reload} />}
    </>
  );
}

function RegisterDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode>();
  const phoneError = phone.length === 10 && !/^[6-9]/.test(phone) ? 'Must start with 6, 7, 8 or 9.' : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      setIssued(await staffApi.registerCandidate({ name, phone, email: email || undefined }));
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (issued) {
    return (
      <Modal title="Candidate registered" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
        <IssuedCodePanel name={name} code={issued.accessCode} expiresAt={issued.expiresAt} />
      </Modal>
    );
  }

  return (
    <Modal title="Register a candidate" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="register-form" disabled={busy || !name.trim() || phone.length !== 10 || !!phoneError}>
          {busy ? 'Registering…' : 'Register and issue code'}
        </button>
      </>}>
      <form id="register-form" onSubmit={submit} noValidate>
        <ErrorAlert message={error} />
        <div className="field">
          <label htmlFor="r-name">Full name</label>
          <input id="r-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="r-phone">Mobile number</label>
          <input id="r-phone" className="input" inputMode="numeric" maxLength={10} value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={!!phoneError} aria-describedby="r-phone-hint" />
          <span id="r-phone-hint" className={phoneError ? 'error' : 'hint'}>{phoneError ?? '10 digits, starting with 6–9. Each number can be registered once.'}</span>
        </div>
        <div className="field">
          <label htmlFor="r-email">Email <span className="muted">(optional)</span></label>
          <input id="r-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <p className="small muted">Registering creates attempt 1 and an access code that is valid for 72 hours.</p>
      </form>
    </Modal>
  );
}
