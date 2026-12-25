import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi } from '../api';
import type { AttemptStatus, CandidateFilters, Language, SectionScore } from '../api/types';
import { statusLabel } from '../components/ui';

const STATUSES: AttemptStatus[] = ['Invited', 'InProgress', 'Completed', 'Blocked', 'Expired', 'Malpractice'];

/** FR-21 filters: name/phone, status, date range, language, proctoring flag, minimum total score. */
/** hideStatus: the page has its own status chips, so the Status dropdown would be a second copy of the same filter. */
export function FilterBar({ value, onChange, showScore, hideStatus }: {
  value: CandidateFilters; onChange: (f: CandidateFilters) => void; showScore?: boolean; hideStatus?: boolean;
}) {
  const [q, setQ] = useState(value.q ?? '');
  const [languages, setLanguages] = useState<Language[]>([]);
  useEffect(() => { staffApi.languages().then(setLanguages, () => undefined); }, []);
  // Follow changes made outside the box (a "Clear filters" link), so the debounce below doesn't put old text back.
  useEffect(() => { setQ(value.q ?? ''); }, [value.q]);
  // Debounce the text search.
  useEffect(() => {
    const t = setTimeout(() => { if ((value.q ?? '') !== q) onChange({ ...value, q }); }, 300);
    return () => clearTimeout(t);
  }, [q, value, onChange]);
  const set = (patch: Partial<CandidateFilters>) => onChange({ ...value, ...patch });
  const active = !!(value.q || value.status || value.from || value.to || value.language || value.flaggedOnly || value.minScore !== undefined);

  return (
    <div className="filters" role="search">
      <div className="field filter-search">
        <label htmlFor="f-q">Name or phone</label>
        <span className="filter-search-box">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="f-q" className="input" type="search" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        </span>
      </div>
      {!hideStatus && <div className="field">
        <label htmlFor="f-status">Status</label>
        <select id="f-status" className="input" value={value.status ?? ''} onChange={(e) => set({ status: e.target.value as AttemptStatus | '' })}>
          <option value="">All</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </select>
      </div>}
      <div className="field">
        <label htmlFor="f-from">Registered from</label>
        <input id="f-from" className="input" type="date" value={value.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="f-to">to</label>
        <input id="f-to" className="input" type="date" value={value.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="f-lang">Language</label>
        <select id="f-lang" className="input" value={value.language ?? ''} onChange={(e) => set({ language: e.target.value })}>
          <option value="">Any</option>
          {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </div>
      {showScore && (
        <div className="field">
          <label htmlFor="f-min">Min. total score</label>
          <input id="f-min" className="input" type="number" min={0} style={{ width: 110 }} value={value.minScore ?? ''}
            onChange={(e) => set({ minScore: e.target.value === '' ? undefined : Number(e.target.value) })} />
        </div>
      )}
      <label className="checkbox">
        <input type="checkbox" checked={!!value.flaggedOnly} onChange={(e) => set({ flaggedOnly: e.target.checked })} />
        Flagged only
      </label>
      {active && <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); onChange({}); }}>Clear</button>}
    </div>
  );
}

export function ScoreCell({ s, showLanguage }: { s?: SectionScore; showLanguage?: boolean }) {
  if (!s) return <span className="muted">—</span>;
  const pct = s.maxScore ? Math.round((s.score / s.maxScore) * 100) : 0;
  return (
    <span className="score" title={`${pct}%`}>
      <span className="score-num">{s.score}<small>/{s.maxScore}</small></span>
      <span className="score-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      {showLanguage && s.languageName && <div className="small muted">{s.languageName}</div>}
    </span>
  );
}

/** Small bordered "Back" button at the top of a detail page. The destination is in the tooltip and for screen readers. */
export function BackButton({ to, label, className = '' }: { to: string; label: string; className?: string }) {
  return (
    <Link to={to} className={`back-btn ${className}`.trim()} title={`Back to ${label}`} aria-label={`Back to ${label}`}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
      Back
    </Link>
  );
}
