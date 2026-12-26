import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { staffApi } from '../api';
import type { AttemptStatus, CandidateFilters, CandidateRow, IssuedCode, ReferralSource } from '../api/types';
import {
  ErrorAlert, IssuedCodePanel, Loading, Modal, StatusBadge, errorMessage, fmtDate, statusLabel, useLoad,
} from '../components/ui';
import { FilterBar } from './shared';
import { ReadinessWarning } from './ReadinessWarning';
import { hasRole, useStaff } from './StaffApp';
import HeroArt from './HeroArt';
import { CvPicker, ReferralFields } from './CandidateExtras';
import './dashboard.css';

const STATUS_ORDER: AttemptStatus[] = ['Invited', 'InProgress', 'Completed', 'Blocked', 'Expired', 'Malpractice'];
const STATUS_DOT: Record<AttemptStatus, string> = {
  Invited: 'var(--dash-invited)', InProgress: 'var(--brand)', Completed: 'var(--dash-ok)',
  Blocked: 'var(--dash-warn)', Malpractice: 'var(--dash-danger)', Expired: 'var(--dash-muted)',
};
// Avatar colours: picked from the name so each person keeps the same colour.
const AVATAR = ['#2563eb', '#6b7bea', '#12a9b8', '#22a565', '#e59a1a', '#d6557a', '#1d4ed8', '#8a63d2'];
const avatarColour = (name: string) => AVATAR[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVATAR.length];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

function overall(r: CandidateRow) {
  const s = Object.values(r.scores).filter((x) => !!x);
  const max = s.reduce((n, x) => n + x!.maxScore, 0);
  return max ? Math.round((s.reduce((n, x) => n + x!.score, 0) / max) * 100) : null;
}

export default function Candidates() {
  const user = useStaff();
  const navigate = useNavigate();
  // The dashboard cards link here with ?status=…, so start from that and keep the address in step.
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<CandidateFilters>(() => {
    const s = params.get('status') as AttemptStatus | null;
    return s && STATUS_ORDER.includes(s) ? { status: s } : {};
  });
  useEffect(() => {
    const want = filters.status || null;
    if (params.get('status') === want) return;
    const next = new URLSearchParams(params);
    if (want) next.set('status', want); else next.delete('status');
    setParams(next, { replace: true });
  }, [filters.status, params, setParams]);
  const onFilters = useCallback((f: CandidateFilters) => setFilters(f), []);
  // Status is filtered here rather than on the server, so the chips can show a count for every status.
  const serverFilters = useMemo(() => ({ ...filters, status: '' as const }), [filters]);
  const { data: all, error, loading, reload } = useLoad(() => staffApi.searchCandidates(serverFilters), [serverFilters]);
  const [registering, setRegistering] = useState(false);
  const canRegister = hasRole(user, 'Admin');

  const counts = useMemo(() => {
    const c: Partial<Record<AttemptStatus, number>> = {};
    all?.forEach((r) => { c[r.status] = (c[r.status] ?? 0) + 1; });
    return c;
  }, [all]);
  const rows = filters.status ? all?.filter((r) => r.status === filters.status) : all;
  const setStatus = (status: AttemptStatus | '') => setFilters((f) => ({ ...f, status }));

  return (
    <div className="dash">
      <section className="dash-hero compact dash-rise" aria-labelledby="cand-title">
        <HeroArt />
        <div className="dash-hero-text">
          <p className="dash-hero-date">Recruitment pipeline</p>
          <h1 id="cand-title">Candidates</h1>
          <p className="dash-hero-sub">One row per attempt. Open a row to see answers, proctoring and feedback.</p>
        </div>
        {canRegister && (
          <div className="dash-hero-actions">
            <button type="button" className="dash-hero-btn primary" onClick={() => setRegistering(true)}>+ Register candidate</button>
          </div>
        )}
      </section>

      <ReadinessWarning />

      <div className="status-chips dash-rise" role="group" aria-label="Show attempts by status" style={{ animationDelay: '0.05s' }}>
        <button type="button" className="status-chip" aria-pressed={!filters.status} onClick={() => setStatus('')}>
          All <b>{all?.length ?? '…'}</b>
        </button>
        {STATUS_ORDER.map((s) => (
          <button key={s} type="button" className="status-chip" aria-pressed={filters.status === s} onClick={() => setStatus(filters.status === s ? '' : s)}>
            <span className="chip-dot" style={{ background: STATUS_DOT[s] }} />{statusLabel(s)} <b>{counts[s] ?? 0}</b>
          </button>
        ))}
      </div>

      <section className="card dash-card dash-rise" style={{ animationDelay: '0.1s' }}>
        <FilterBar value={filters} onChange={onFilters} hideStatus />
        <ErrorAlert message={error} onRetry={reload} />
        {loading && !all ? <Loading /> : (
          <div className="table-wrap">
            <table className="table cand-table">
              <thead>
                <tr>
                  <th>Candidate</th><th>Status</th><th className="num">Overall</th><th>Proctoring</th><th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {rows?.map((r) => {
                  const o = overall(r);
                  return (
                    <tr key={r.attemptId} className="row-link" tabIndex={0}
                      onClick={() => navigate(`/staff/attempts/${r.attemptId}`)}
                      onKeyDown={(e) => e.key === 'Enter' && navigate(`/staff/attempts/${r.attemptId}`)}>
                      <td>
                        <div className="cand-cell">
                          <span className="cand-avatar" style={{ background: avatarColour(r.name) }} aria-hidden="true">{initials(r.name)}</span>
                          <div className="cand-who">
                            <Link to={`/staff/candidates/${r.candidateId}`} className="cand-name-link" title="Open candidate profile" onClick={(e) => e.stopPropagation()}><b>{r.name}</b></Link>
                            <div className="small muted cand-sub">{r.attemptNo > 1 && <span className="attempt-chip">Attempt #{r.attemptNo}</span>}{r.email}</div>
                          </div>
                        </div>
                      </td>
                      <td><StatusBadge status={r.status} />{r.resumeCount > 0 && <div className="small muted">Resumed {r.resumeCount}×</div>}</td>
                      <td className="num">{o === null ? <span className="overall none" title="No score yet">—</span> : <span className={`overall ${o >= 70 ? 'good' : o < 40 ? 'low' : ''}`}>{o}%</span>}</td>
                      <td>{r.flagged ? <span className="flag-pill" title="Proctoring threshold exceeded">⚑ Flagged</span> : <span className="clean-pill">Clean</span>}</td>
                      <td className="nowrap muted">{fmtDate(r.registeredAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows?.length === 0 && (
              <div className="empty cand-empty">
                <b>No candidates match these filters.</b>
                {(filters.status || filters.q) && <button type="button" className="link-btn" onClick={() => setFilters({})}>Clear filters</button>}
              </div>
            )}
            {!!rows?.length && <div className="table-footer">{rows.length} attempt{rows.length === 1 ? '' : 's'}{filters.status ? ` · ${statusLabel(filters.status)}` : ''}</div>}
          </div>
        )}
      </section>
      {registering && <RegisterDialog onClose={() => setRegistering(false)} onDone={reload} />}
    </div>
  );
}

/** Decorative circles behind the page banner. */
function RegisterDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [referral, setReferral] = useState<ReferralSource | ''>('');
  const [referredBy, setReferredBy] = useState('');
  const [cv, setCv] = useState<File>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode>();
  const [cvError, setCvError] = useState<string>();
  const phoneError = phone.length === 10 && !/^[6-9]/.test(phone) ? 'Must start with 6, 7, 8 or 9.' : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const code = await staffApi.registerCandidate({
        name, phone, email: email || undefined, referral: referral || undefined, referredBy: referral ? referredBy.trim() || undefined : undefined,
      });
      if (cv) {
        // The candidate exists now; a failed upload must not hide the access code.
        try { await staffApi.uploadCandidateCv(code.candidateId, cv); }
        catch (err) { setCvError(errorMessage(err)); }
      }
      setIssued(code);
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
        {cvError && (
          <div className="alert alert-warn" role="alert">
            The candidate is registered, but the CV was not saved: {cvError} Upload it again from their profile.
          </div>
        )}
        <IssuedCodePanel name={name} code={issued.accessCode} expiresAt={issued.expiresAt} />
      </Modal>
    );
  }

  return (
    <Modal title="Register a candidate" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="register-form" disabled={busy || !name.trim() || phone.length !== 10 || !!phoneError}>
          {busy ? (cv ? 'Registering and uploading…' : 'Registering…') : 'Register and issue code'}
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
        <ReferralFields idPrefix="r" referral={referral} referredBy={referredBy} onReferral={setReferral} onReferredBy={setReferredBy} />
        <CvPicker id="r-cv" file={cv} onChange={setCv} />
        <p className="small muted">Registering creates attempt 1 and an access code that is valid for 72 hours.</p>
      </form>
    </Modal>
  );
}
