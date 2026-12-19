import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { staffApi } from '../api';
import type { CandidateRow, SectionCode } from '../api/types';
import { ErrorAlert, FlagBadge, Loading, OutcomeBadge, PageHeader, StatusBadge, fmtDate, fmtDateTime, useLoad } from '../components/ui';
import { ScoreCell } from './shared';
import { hasRole, useStaff } from './StaffApp';
import { EditCandidateDialog } from './EditCandidateDialog';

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
  const { data: c, error, reload } = useLoad(() => staffApi.getCandidate(Number(candidateId)), [candidateId]);

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!c) return <Loading />;

  const latest = c.attempts[0];
  const completed = c.attempts.filter((a) => a.status === 'Completed');
  const best = completed.map(total).filter((t) => !!t).sort((x, y) => y!.score / y!.max - x!.score / x!.max)[0];

  return (
    <>
      <Link to="/staff/candidates" className="back-link">← Candidates</Link>
      <PageHeader
        title={<span className="row">{c.name}{latest && <StatusBadge status={latest.status} />}</span>}
        subtitle={`Registered ${fmtDate(c.registeredAt)} by ${c.registeredBy}`}
        actions={latest && <Link className="btn" to={`/staff/attempts/${latest.attemptId}`}>Open latest attempt</Link>}
      />

      <div className="grid-4 cprof-stats">
        <div className="card stat"><div className="stat-label">Attempts</div><div className="stat-value">{c.attempts.length}</div></div>
        <div className="card stat"><div className="stat-label">Completed</div><div className="stat-value">{completed.length}</div></div>
        <div className="card stat">
          <div className="stat-label">Best total</div>
          <div className="stat-value">{best ? best.score : '—'}</div>
          <div className="stat-sub">{best ? `out of ${best.max}` : 'No completed attempt yet'}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Proctoring</div>
          <div className="stat-value">{c.attempts.filter((a) => a.flagged).length}</div>
          <div className="stat-sub">flagged attempt{c.attempts.filter((a) => a.flagged).length === 1 ? '' : 's'}</div>
        </div>
      </div>

      <div className="cprof-grid">
        <section className="card" aria-labelledby="cprof-contact">
          <div className="card-header"><h3 id="cprof-contact">Contact</h3>{isAdmin && <button className="btn btn-sm" onClick={() => setEditing(true)}>Edit details</button>}</div>
          <dl className="card-body kv">
            <dt>Name</dt><dd>{c.name}</dd>
            <dt>Phone</dt><dd className="mono">{c.phone}</dd>
            <dt>Email</dt><dd>{c.email ?? <span className="muted">—</span>}</dd>
            <dt>Registered</dt><dd>{fmtDateTime(c.registeredAt)}</dd>
            <dt>Registered by</dt><dd>{c.registeredBy}</dd>
            <dt>Sign-in</dt><dd>{c.isLocked ? <span className="badge badge-warn">Locked: too many wrong codes</span> : <span className="badge badge-ok">OK</span>}</dd>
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
    </>
  );
}
