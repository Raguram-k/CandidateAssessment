import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { staffApi } from '../api';
import type { CandidateCv, CandidateRow, SectionCode } from '../api/types';
import { ErrorAlert, FlagBadge, Loading, Modal, OutcomeBadge, PageHeader, StatusBadge, errorMessage, fmtDate, fmtDateTime, fmtTime, useLoad } from '../components/ui';
import { ScoreCell, BackButton } from './shared';
import { hasRole, useStaff } from './StaffApp';
import { EditCandidateDialog } from './EditCandidateDialog';
import { StatCard, IconAttempts, IconCheck, IconTrophy, IconShield } from './StatCard';
import { CV_ACCEPT, FileIcon, cvProblem, fmtBytes, referralLabel, referredByLabel } from './CandidateExtras';
import './dashboard.css';

const SECTIONS: SectionCode[] = ['TECH', 'SQL', 'APT'];
const total = (r: CandidateRow) => {
  const s = SECTIONS.map((c) => r.scores[c]).filter((x) => !!x);
  return s.length ? { score: s.reduce((n, x) => n + x!.score, 0), max: s.reduce((n, x) => n + x!.maxScore, 0) } : undefined;
};

/** One candidate: contact details and every attempt they've made, newest first. Rows open the attempt. */
export default function CandidateProfilePage() {
  const { candidateId } = useParams();
  const navigate = useNavigate();
  const isAdmin = hasRole(useStaff(), 'Admin');
  const [editing, setEditing] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const { data: c, error, reload } = useLoad(() => staffApi.getCandidate(Number(candidateId)), [candidateId]);

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!c) return <Loading />;

  const latest = c.attempts[0];
  const completed = c.attempts.filter((a) => a.status === 'Completed');
  const best = completed.map(total).filter((t) => !!t).sort((x, y) => y!.score / y!.max - x!.score / x!.max)[0];
  const flaggedCount = c.attempts.filter((a) => a.flagged).length;

  return (
    <>
      <BackButton to="/staff/candidates" label="Candidates" />
      <PageHeader
        title={<span className="row">{c.name}{latest && <StatusBadge status={latest.status} />}</span>}
        subtitle={`Registered ${fmtDate(c.registeredAt)} by ${c.registeredBy}`}
        actions={latest && <Link className="btn btn-soft" to={`/staff/attempts/${latest.attemptId}`}>Open latest attempt</Link>}
      />

      <div className="dash-kpis cprof-stats">
        <StatCard tone="blue" icon={<IconAttempts />} label="Attempts" value={c.attempts.length}
          sub={`${c.attempts.length - completed.length} not completed`} />
        <StatCard tone="green" icon={<IconCheck />} label="Completed" value={completed.length}
          sub={c.attempts.length ? `${Math.round((completed.length / c.attempts.length) * 100)}% of attempts` : 'No attempts yet'} />
        <StatCard tone="violet" icon={<IconTrophy />} label="Best total" value={best ? best.score : '—'}
          sub={best ? `out of ${best.max}` : 'No completed attempt yet'} />
        <StatCard tone={flaggedCount ? 'red' : c.proctorEvents ? 'amber' : 'cyan'} icon={<IconShield />} label="Proctoring events" value={c.proctorEvents}
          sub={<span title={`An attempt is flagged when the candidate leaves the tab more than ${c.flagThreshold} times in a section.`}>
            {flaggedCount} flagged attempt{flaggedCount === 1 ? '' : 's'} · flagged at {c.flagThreshold + 1}+ tab leaves
          </span>} />
      </div>

      <div className="cprof-grid">
        <section className="card" aria-labelledby="cprof-contact">
          <div className="card-header"><h3 id="cprof-contact">Contact</h3>{isAdmin && <button className="btn btn-sm btn-soft" onClick={() => setEditing(true)}>Edit details</button>}</div>
          <dl className="card-body kv">
            <dt>Name</dt><dd>{c.name}</dd>
            <dt>Phone</dt><dd className="mono">{c.phone}</dd>
            <dt>Email</dt><dd>{c.email ?? <span className="muted">—</span>}</dd>
            <dt>Referral mode</dt><dd>{referralLabel(c.referral) ?? <span className="muted">Not specified</span>}</dd>
            {c.referral && <><dt>{referredByLabel(c.referral)}</dt><dd>{c.referredBy ?? <span className="muted">—</span>}</dd></>}
            <dt>CV</dt><dd><CvRow candidateId={c.id} name={c.name} cv={c.cv} canChange={isAdmin} onChanged={reload} /></dd>
            <dt>Registered</dt><dd>{fmtDateTime(c.registeredAt)}</dd>
            <dt>Registered by</dt><dd>{c.registeredBy}</dd>
            <dt>Sign-in</dt>
            <dd>
              {c.isLocked ? (
                <div className="cprof-lock">
                  <span className="badge badge-warn">Locked until {fmtTime(c.lockedUntil ?? undefined)}</span>
                  <span className="small muted">Too many wrong access codes.</span>
                  {isAdmin && <button className="btn btn-sm btn-soft" onClick={() => setUnlocking(true)}>Unlock sign-in</button>}
                </div>
              ) : (
                <>
                  <span className="badge badge-ok">OK</span>
                  {c.failedSignIns > 0 && <span className="small muted"> · {c.failedSignIns} wrong code{c.failedSignIns === 1 ? '' : 's'} so far</span>}
                </>
              )}
            </dd>
          </dl>
        </section>

        <section className="card" aria-labelledby="cprof-attempts">
          <div className="card-header"><h3 id="cprof-attempts">Attempts</h3><span className="muted small">Newest first. Open a row for answers, proctoring and feedback.</span></div>
          {c.attempts.length === 0 ? <div className="empty">No attempts.</div> : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>#</th><th>Status</th><th>Technical</th><th>SQL</th><th>Aptitude</th><th className="num">Total</th><th>Flag</th><th>Rounds</th><th>Registered</th></tr>
                </thead>
                <tbody>
                  {c.attempts.map((r) => {
                    const t = total(r);
                    return (
                      <tr key={r.attemptId} className="row-link" tabIndex={0}
                        onClick={() => navigate(`/staff/attempts/${r.attemptId}`)}
                        onKeyDown={(e) => e.key === 'Enter' && navigate(`/staff/attempts/${r.attemptId}`)}>
                        <td><b>#{r.attemptNo}</b></td>
                        <td><StatusBadge status={r.status} />{r.resumeCount > 0 && <div className="small muted">Resumed {r.resumeCount}×</div>}</td>
                        <td><ScoreCell s={r.scores.TECH} showLanguage /></td>
                        <td><ScoreCell s={r.scores.SQL} /></td>
                        <td><ScoreCell s={r.scores.APT} /></td>
                        <td className="num">{t ? <b>{t.score}<span className="muted"> / {t.max}</span></b> : <span className="muted">—</span>}</td>
                        <td>{r.flagged ? <FlagBadge /> : <span className="muted">—</span>}</td>
                        <td>
                          <div className="row cprof-rounds">
                            {r.roundOutcomes.some((o) => o) ? r.roundOutcomes.map((o, i) => o && <span key={i} title={`Round ${i + 1}`}><OutcomeBadge outcome={o} /></span>)
                              : <span className="muted">—</span>}
                          </div>
                        </td>
                        <td className="nowrap">{fmtDate(r.registeredAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      {editing && <EditCandidateDialog candidate={c} onClose={() => setEditing(false)} onSaved={reload} />}
      {unlocking && <UnlockDialog candidateId={c.id} name={c.name} lockedUntil={c.lockedUntil} onClose={() => setUnlocking(false)} onDone={reload} />}
    </>
  );
}

/** The CV on file: download for anyone who can see the profile; upload, replace and remove for admins. */
function CvRow({ candidateId, name, cv, canChange, onChanged }: {
  candidateId: number; name: string; cv: CandidateCv | null; canChange: boolean; onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'download'>();
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState(false);

  async function run(kind: 'upload' | 'download', work: () => Promise<unknown>) {
    setBusy(kind);
    setError(undefined);
    try { await work(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(undefined); }
  }

  function upload(file: File | undefined) {
    if (input.current) input.current.value = '';
    if (!file) return;
    const p = cvProblem(file);
    if (p) { setError(p); return; }
    void run('upload', async () => { await staffApi.uploadCandidateCv(candidateId, file); onChanged(); });
  }

  return (
    <div className="cv-row">
      {cv ? (
        <div className="cv-file">
          <FileIcon />
          <div className="cv-chosen-text">
            <button type="button" className="link-btn cv-name" title={`Download ${cv.fileName}`} disabled={!!busy}
              onClick={() => run('download', () => staffApi.downloadCandidateCv(candidateId, cv.fileName))}>
              {busy === 'download' ? 'Downloading…' : cv.fileName}
            </button>
            <span className="small muted">{fmtBytes(cv.sizeBytes)} · uploaded {fmtDate(cv.uploadedAt)}</span>
          </div>
        </div>
      ) : <span className="muted">No CV on file</span>}
      {canChange && (
        <div className="row cv-actions">
          <button type="button" className="btn btn-sm btn-soft" disabled={!!busy} onClick={() => input.current?.click()}>
            {busy === 'upload' ? 'Uploading…' : cv ? 'Replace' : 'Upload CV'}
          </button>
          {cv && <button type="button" className="btn btn-sm btn-soft" disabled={!!busy} onClick={() => setRemoving(true)}>Remove</button>}
          <input ref={input} type="file" accept={CV_ACCEPT} className="sr-only" tabIndex={-1} aria-label={`CV file for ${name}`}
            onChange={(e) => upload(e.target.files?.[0])} />
        </div>
      )}
      {error && <span className="error" role="alert">{error}</span>}
      {removing && cv && <RemoveCvDialog candidateId={candidateId} name={name} fileName={cv.fileName} onClose={() => setRemoving(false)} onDone={onChanged} />}
    </div>
  );
}

function RemoveCvDialog({ candidateId, name, fileName, onClose, onDone }: {
  candidateId: number; name: string; fileName: string; onClose: () => void; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function remove() {
    setBusy(true);
    setError(undefined);
    try { await staffApi.deleteCandidateCv(candidateId); onDone(); onClose(); }
    catch (err) { setError(errorMessage(err)); setBusy(false); }
  }
  return (
    <Modal title="Remove CV" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" onClick={remove} disabled={busy}>{busy ? 'Removing…' : 'Remove CV'}</button>
      </>}>
      <ErrorAlert message={error} />
      <p>Remove <b>{fileName}</b> from <b>{name}</b>'s profile? The file is deleted; the removal is recorded in the audit log.</p>
    </Modal>
  );
}

/** FR-4: five wrong codes lock sign-in for 15 minutes. An admin can lift it early once they know who they're helping. */
function UnlockDialog({ candidateId, name, lockedUntil, onClose, onDone }: {
  candidateId: number; name: string; lockedUntil: string | null; onClose: () => void; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function unlock() {
    setBusy(true);
    setError(undefined);
    try {
      await staffApi.unlockCandidate(candidateId);
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Unlock sign-in" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={unlock} disabled={busy}>{busy ? 'Unlocking…' : 'Unlock sign-in'}</button>
      </>}>
      <ErrorAlert message={error} />
      <p>
        <b>{name}</b> entered a wrong access code too many times, so sign-in is locked
        {lockedUntil ? <> until <b>{fmtTime(lockedUntil)}</b></> : null}.
      </p>
      <p>Unlock only if you have checked you are speaking to the candidate. They can then sign in straight away with their current access code.</p>
      <p className="small muted">If they have lost the code, issue a new one from their latest attempt instead. The unlock is recorded in the audit log.</p>
    </Modal>
  );
}
