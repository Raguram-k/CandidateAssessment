import { useEffect, useState } from 'react';
import { staffApi } from '../api';
import type { AttemptStatus, CandidateFilters, Language, SectionScore } from '../api/types';
import { statusLabel } from '../components/ui';

const STATUSES: AttemptStatus[] = ['Invited', 'InProgress', 'Completed', 'Blocked', 'Expired', 'Malpractice'];

/** FR-21 filters: name/phone, status, date range, language, proctoring flag, minimum total score. */
export function FilterBar({ value, onChange, showScore }: { value: CandidateFilters; onChange: (f: CandidateFilters) => void; showScore?: boolean }) {
  const [q, setQ] = useState(value.q ?? '');
  const [languages, setLanguages] = useState<Language[]>([]);
  useEffect(() => { staffApi.languages().then(setLanguages, () => undefined); }, []);
  // Debounce the text search.
  useEffect(() => {
    const t = setTimeout(() => { if ((value.q ?? '') !== q) onChange({ ...value, q }); }, 300);
    return () => clearTimeout(t);
  }, [q, value, onChange]);
  const set = (patch: Partial<CandidateFilters>) => onChange({ ...value, ...patch });
  const active = !!(value.q || value.status || value.from || value.to || value.language || value.flaggedOnly || value.minScore !== undefined);

  return (
    <div className="filters" role="search">
      <div className="field grow">
        <label htmlFor="f-q">Name or phone</label>
        <input id="f-q" className="input" type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="f-status">Status</label>
        <select id="f-status" className="input" value={value.status ?? ''} onChange={(e) => set({ status: e.target.value as AttemptStatus | '' })}>
          <option value="">All</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </select>
      </div>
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
      {s.score}<small>/{s.maxScore}</small>
      <span className="score-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
      {showLanguage && s.languageName && <div className="small muted">{s.languageName}</div>}
    </span>
  );
}
