import { Link } from 'react-router-dom';
import { staffApi } from '../api';
import { ErrorAlert, Loading, PageHeader, StatusBadge, fmtDate, useLoad } from '../components/ui';
import { ReadinessWarning } from './ReadinessWarning';
import type { AttemptStatus } from '../api/types';

/** FR-36: candidates per week, average score per section and set, pass-through by round. */
export default function Dashboard() {
  const { data, error, reload } = useLoad(() => staffApi.dashboard(), []);
  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const sc = data.statusCounts;
  const total = Object.values(sc).reduce((s, n) => s + (n ?? 0), 0);
  const weeks = data.candidatesPerWeek.slice(-10);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.count));
  const maxPass = Math.max(1, ...data.passThrough.map((p) => p.count));

  return (
    <>
      <PageHeader title="Dashboard" subtitle="How candidates are moving through the assessment." />
      <ReadinessWarning />
      <div className="stack">
        <div className="grid-4">
          <Stat label="Attempts" value={total} sub="all time" />
          <Stat label="Waiting to start" value={sc.Invited ?? 0} sub={<Link to="/staff/candidates">View candidates</Link>} />
          <Stat label="Testing now" value={sc.InProgress ?? 0} sub="sections open" />
          <Stat label="Completed" value={sc.Completed ?? 0} sub={`${total ? Math.round(((sc.Completed ?? 0) / total) * 100) : 0}% of attempts`} />
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header"><h3>Candidates registered per week</h3></div>
            <div className="card-body">
              {weeks.length === 0 ? <p className="muted">No data yet.</p> : (
                <div className="cols" role="img" aria-label={`Registrations per week: ${weeks.map((w) => `${fmtDate(w.weekStart)} ${w.count}`).join(', ')}`}>
                  {weeks.map((w) => (
                    <div key={w.weekStart} className="col">
                      <span className="col-value">{w.count}</span>
                      <div className="col-bar" style={{ height: `${(w.count / maxWeek) * 120}px` }} />
                      <span className="col-label">{new Date(w.weekStart).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Pass-through</h3></div>
            <div className="card-body bars">
              {data.passThrough.map((p) => (
                <div key={p.stage} className="bar-row">
                  <span>{p.stage}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(p.count / maxPass) * 100}%` }} /></div>
                  <span className="bar-value">{p.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Average score by section</h3></div>
            <div className="card-body bars">
              {data.averageBySection.map((s) => (
                <div key={s.section} className="bar-row">
                  <span>{s.section}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(s.average / s.maxScore) * 100}%` }} /></div>
                  <span className="bar-value">{s.attempts ? `${s.average.toFixed(1)} / ${s.maxScore}` : '—'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Status</h3></div>
            <div className="card-body">
              <table className="table">
                <tbody>
                  {(Object.entries(sc) as [AttemptStatus, number][]).map(([s, n]) => (
                    <tr key={s}><td><StatusBadge status={s} /></td><td className="num">{n}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Average score by question set</h3><span className="small muted">Sets that score far from the others may be too hard or too easy.</span></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Set</th><th>Section</th><th className="num">Sections taken</th><th className="num">Average</th><th style={{ width: '35%' }}></th></tr></thead>
              <tbody>
                {data.averageBySet.map((s) => (
                  <tr key={s.setCode + s.section}>
                    <td className="mono">{s.setCode}</td><td>{s.section}</td><td className="num">{s.attempts}</td>
                    <td className="num">{s.average.toFixed(1)} / {s.maxScore}</td>
                    <td><div className="bar-track"><div className="bar-fill" style={{ width: `${(s.average / s.maxScore) * 100}%` }} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: React.ReactNode }) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}
