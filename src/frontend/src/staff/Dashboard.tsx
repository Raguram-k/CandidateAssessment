import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../api';
import { ErrorAlert, Loading, fmtDate, statusLabel, useLoad } from '../components/ui';
import { ReadinessWarning } from './ReadinessWarning';
import { hasRole, useStaff } from './StaffApp';
import type { AttemptStatus } from '../api/types';
import HeroArt from './HeroArt';
import './dashboard.css';

/** Colour for each status in the donut and its legend (CSS variables, so both themes work). */
const STATUS_COLOUR: Record<AttemptStatus, string> = {
  Invited: 'var(--dash-invited)',
  InProgress: 'var(--brand)',
  Completed: 'var(--dash-ok)',
  Blocked: 'var(--dash-warn)',
  Malpractice: 'var(--dash-danger)',
  Expired: 'var(--dash-muted)',
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

/** FR-36: candidates per week, average score per section and set, pass-through by round. */
export default function Dashboard() {
  const user = useStaff();
  const { data, error, reload } = useLoad(() => staffApi.dashboard(), []);
  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const sc = data.statusCounts;
  const total = Object.values(sc).reduce((s, n) => s + (n ?? 0), 0);
  const waiting = sc.Invited ?? 0;
  const testing = sc.InProgress ?? 0;
  const completed = sc.Completed ?? 0;
  const weeks = data.candidatesPerWeek.slice(-10);
  const thisWeek = weeks.at(-1)?.count ?? 0;
  const firstName = user.displayName.split(/[\s(]/)[0] || user.displayName;


  return (
    <div className="dash">
      <section className="dash-hero dash-rise" aria-labelledby="dash-title">
        <HeroArt />
        <div className="dash-hero-text">
          <p className="dash-hero-date">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 id="dash-title">{greeting()}, {firstName}</h1>
          {total === 0
            ? <p className="dash-hero-sub">No candidates yet. Register one from the Candidates page to get started.</p>
            : (
              <ul className="hero-chips" aria-label="Today at a glance">
                <li><ClockGlyph /><b>{waiting}</b> waiting to start</li>
                <li><PulseGlyph /><b>{testing}</b> testing now</li>
                <li><CheckGlyph /><b>{completed}</b> completed</li>
              </ul>
            )}
        </div>
        <Link to="/staff/candidates" className="hero-card-btn"><UsersGlyph />View candidates</Link>
      </section>

      <div className="dash-actions dash-rise" style={{ animationDelay: '0.04s' }}>
        <Link to="/staff/results" className="dash-action"><BarsGlyph />Results report</Link>
        {hasRole(user, 'QuestionAuthor') && <Link to="/staff/questions" className="dash-action"><LayersGlyph />Question bank</Link>}
      </div>

      <ReadinessWarning />

      <div className="dash-kpis">
        <Kpi tone="blue" icon={<UsersGlyph />} label="Attempts" value={total} sub={thisWeek > 0 ? `+${thisWeek} registered this week` : 'all time'} delay={0}
          to="/staff/candidates" action="See all attempts" />
        <Kpi tone="violet" icon={<ClockGlyph />} label="Waiting to start" value={waiting} sub="not started yet" delay={1}
          to="/staff/candidates?status=Invited" action="See who is waiting" />
        <Kpi tone="cyan" icon={<PulseGlyph />} label="Testing now" value={testing} sub="sections open" delay={2} live={testing > 0}
          to="/staff/candidates?status=InProgress" action="See who is testing" />
        <Kpi tone="green" icon={<CheckGlyph />} label="Completed" value={completed} sub={`${pct(completed, total)}% of attempts`} delay={3}
          meter={pct(completed, total)} to="/staff/candidates?status=Completed" action="See completed attempts" />
      </div>

      <div className="dash-grid">
        <Panel icon={<BarsGlyph />} title="Candidates registered per week" hint="Last 10 weeks" className="span-2" delay={4}>
          {weeks.length === 0 ? <Empty text="No registrations yet." /> : <WeekChart weeks={weeks} />}
        </Panel>

        <Panel icon={<DonutGlyph />} title="Attempt status" delay={5}>
          {total === 0 ? <Empty text="No attempts yet." /> : <StatusDonut counts={sc} total={total} />}
        </Panel>

        <Panel icon={<FunnelGlyph />} title="Pass-through" hint="Share of registered candidates" delay={6}>
          <div className="funnel">
            {data.passThrough.map((p, i) => {
              const base = data.passThrough[0]?.count ?? 0;
              return (
                <div key={p.stage} className="funnel-row">
                  <div className="funnel-head"><span>{p.stage}</span><span className="funnel-num"><b>{p.count}</b> · {pct(p.count, base)}%</span></div>
                  <div className="funnel-track"><div className="funnel-fill" style={{ width: `${Math.max(p.count ? 2 : 0, pct(p.count, base))}%`, animationDelay: `${0.35 + i * 0.08}s` }} /></div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel icon={<TargetGlyph />} title="Average score by section" className="span-2" delay={7}>
          <div className="rings">
            {data.averageBySection.map((s) => (
              <Ring key={s.section} label={s.section} value={s.attempts ? s.average : null} max={s.maxScore} attempts={s.attempts} />
            ))}
          </div>
        </Panel>
      </div>

      <Panel icon={<LayersGlyph />} title="Average score by question set" hint="Sets that score far from the others may be too hard or too easy." delay={8} flush>
        {data.averageBySet.length === 0 ? <Empty text="No sections taken yet." /> : (
          <div className="table-wrap">
            <table className="table dash-table">
              <thead><tr><th>Set</th><th>Section</th><th className="num">Sections taken</th><th className="num">Average</th><th style={{ width: '38%' }}><span className="sr-only">Average as a bar</span></th></tr></thead>
              <tbody>
                {data.averageBySet.map((s) => {
                  const p = pct(s.average, s.maxScore);
                  return (
                    <tr key={s.setCode + s.section}>
                      <td><span className="set-chip">{s.setCode}</span></td><td>{s.section}</td><td className="num">{s.attempts}</td>
                      <td className="num"><b>{s.average.toFixed(1)}</b> <span className="muted">/ {s.maxScore}</span></td>
                      <td><div className="funnel-track slim"><div className={`funnel-fill ${p < 40 ? 'low' : p > 85 ? 'high' : ''}`} style={{ width: `${p}%` }} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Panel({ icon, title, hint, className = '', delay = 0, flush, children }: {
  icon?: ReactNode; title: string; hint?: string; className?: string; delay?: number; flush?: boolean; children: ReactNode;
}) {
  return (
    <section className={`card dash-card dash-rise ${className}`} style={{ animationDelay: `${delay * 0.05}s` }}>
      <div className="card-header"><h3 className="panel-title">{icon && <span className="panel-icon" aria-hidden="true">{icon}</span>}{title}</h3>{hint && <span className="small muted">{hint}</span>}</div>
      {flush ? children : <div className="card-body">{children}</div>}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="muted dash-empty">{text}</p>;
}

function Kpi({ tone, icon, label, value, sub, delay, live, meter, to, action }: {
  tone: string; icon: ReactNode; label: string; value: number; sub?: ReactNode; delay: number; live?: boolean; meter?: number;
  /** Where the card goes when clicked, and the words for it (shown on hover, read by screen readers). */
  to?: string; action?: string;
}) {
  const body = (
    <>
      <div className="kpi-row">
        <span className="kpi-icon" aria-hidden="true">{icon}</span>
        <div className="kpi-main">
          <div className="kpi-label">{label}{live && <span className="kpi-live"><span className="kpi-dot" />Live</span>}</div>
          <div className="kpi-value">{value}</div>
        </div>
      </div>
      {sub && <div className="kpi-sub">{sub}</div>}
      {meter !== undefined && <div className="kpi-meter" aria-hidden="true"><span style={{ width: `${meter}%` }} /></div>}
      {to && <span className="kpi-go" aria-hidden="true"><ArrowGlyph /></span>}
    </>
  );
  const className = `card kpi kpi-${tone} dash-rise${to ? ' kpi-link' : ''}`;
  const style = { animationDelay: `${delay * 0.05}s` };
  return to
    ? <Link to={to} className={className} style={style} title={action} aria-label={`${label}: ${value}. ${action ?? ''}`.trim()}>{body}</Link>
    : <div className={className} style={style}>{body}</div>;
}

function WeekChart({ weeks }: { weeks: { weekStart: string; count: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const top = Math.max(2, Math.ceil(max / 2) * 2); // even number so the middle guide is a whole number
  return (
    <div className="wchart" role="img" aria-label={`Registrations per week: ${weeks.map((w) => `${fmtDate(w.weekStart)} ${w.count}`).join(', ')}`}>
      <div className="wchart-guides" aria-hidden="true">
        {[top, top / 2, 0].map((g) => <div key={g} className="wchart-guide"><span>{g}</span></div>)}
      </div>
      <div className="wchart-cols">
        {weeks.map((w, i) => (
          <div key={w.weekStart} className="wchart-col">
            <div className="wchart-bar" style={{ height: `${(w.count / top) * 100}%`, animationDelay: `${0.3 + i * 0.05}s` }}>
              <span className="wchart-val">{w.count}</span>
            </div>
            <span className="wchart-label">{new Date(w.weekStart).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusDonut({ counts, total }: { counts: Partial<Record<AttemptStatus, number>>; total: number }) {
  const entries = (Object.entries(counts) as [AttemptStatus, number][]).filter(([, n]) => n > 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox="0 0 120 120" role="img" aria-label={entries.map(([s, n]) => `${statusLabel(s)} ${n}`).join(', ')}>
        <circle cx="60" cy="60" r={r} className="donut-track" />
        {entries.map(([s, n]) => {
          const len = (n / total) * c;
          const gap = entries.length > 1 ? Math.min(2, len / 3) : 0;
          const seg = (
            <circle key={s} cx="60" cy="60" r={r} className="donut-seg" stroke={STATUS_COLOUR[s]}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-offset} />
          );
          offset += len;
          return seg;
        })}
        <text x="60" y="57" className="donut-total">{total}</text>
        <text x="60" y="73" className="donut-caption">attempts</text>
      </svg>
      <ul className="legend">
        {entries.map(([s, n]) => (
          <li key={s}>
            <span className="legend-dot" style={{ background: STATUS_COLOUR[s] }} />
            <span className="legend-name">{statusLabel(s)}</span>
            <span className="legend-num">{n}</span>
            <span className="legend-pct">{pct(n, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ring({ label, value, max, attempts }: { label: string; value: number | null; max: number; attempts: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const p = value === null ? 0 : Math.min(1, value / max);
  return (
    <div className="ring">
      <svg viewBox="0 0 84 84" className="ring-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`ring-${label}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--dash-ring-a)" />
            <stop offset="100%" stopColor="var(--dash-ring-b)" />
          </linearGradient>
        </defs>
        <circle cx="42" cy="42" r={r} className="ring-track" />
        <circle cx="42" cy="42" r={r} className="ring-fill" stroke={`url(#ring-${label})`}
          strokeDasharray={`${p * c} ${c}`} />
      </svg>
      <div className="ring-centre"><b>{value === null ? '—' : `${Math.round(p * 100)}%`}</b></div>
      <div className="ring-label">{label}</div>
      <div className="ring-sub">{value === null ? 'Not taken yet' : `${value.toFixed(1)} / ${max} · ${attempts} taken`}</div>
    </div>
  );
}

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const UsersGlyph = () => <Glyph><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.8 3.5 5.7" /></Glyph>;
const ClockGlyph = () => <Glyph><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Glyph>;
const PulseGlyph = () => <Glyph><path d="M3 12h4l2.5-6 5 12 2.5-6h4" /></Glyph>;
const CheckGlyph = () => <Glyph><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" /></Glyph>;
const BarsGlyph = () => <Glyph><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Glyph>;
const DonutGlyph = () => <Glyph><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v5M21 12h-5" /></Glyph>;
const FunnelGlyph = () => <Glyph><path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" /></Glyph>;
const TargetGlyph = () => <Glyph><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></Glyph>;
const ArrowGlyph = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const LayersGlyph = () => <Glyph><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></Glyph>;
