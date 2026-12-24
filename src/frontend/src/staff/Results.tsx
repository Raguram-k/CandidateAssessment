import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi, usingMocks } from '../api';
import type { CandidateFilters } from '../api/types';
import { ErrorAlert, FlagBadge, Loading, OutcomeBadge, PageHeader, StatusBadge, errorMessage, fmtDate, useLoad } from '../components/ui';
import { FilterBar, ScoreCell } from './shared';

/** FR-34: results report, one row per attempt, filterable, exported to .xlsx. */
export default function Results() {
  const [filters, setFilters] = useState<CandidateFilters>({});
  const onFilters = useCallback((f: CandidateFilters) => setFilters(f), []);
  const { data, error, loading, reload } = useLoad(() => staffApi.searchCandidates(filters), [filters]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string>();

  async function exportFile() {
    setExporting(true);
    setExportError(undefined);
    try { await staffApi.exportResults(filters); }
    catch (e) { setExportError(errorMessage(e)); }
    finally { setExporting(false); }
  }

  return (
    <>
      <PageHeader
        title="Results report"
        subtitle="Section scores, proctoring flags and interview outcomes for every attempt."
        actions={<button className="btn btn-primary" onClick={exportFile} disabled={exporting || !data?.length}>
          {exporting ? 'Exporting…' : `Export to ${usingMocks ? 'CSV' : 'Excel'}`}
        </button>}
      />
      <ErrorAlert message={exportError} />
      <div className="card">
        <FilterBar value={filters} onChange={onFilters} showScore />
        <ErrorAlert message={error} onRetry={reload} />
        {loading && !data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table results-table">
              <colgroup>
                <col className="c-name" /><col className="c-date" /><col className="c-score" /><col className="c-score" /><col className="c-score" />
                <col className="c-total" /><col className="c-flag" /><col className="c-status" /><col className="c-round" /><col className="c-round" /><col className="c-round" />
              </colgroup>
              <thead>
                <tr>
                  <th>Candidate</th><th>Date</th><th>Technical</th><th>SQL</th><th>Aptitude</th><th>Total</th>
                  <th>Flags</th><th>Status</th><th>Round 1</th><th>Round 2</th><th>Round 3</th>
                </tr>
              </thead>
              <tbody>
                {data?.map((r) => {
                  const total = Object.values(r.scores).reduce((s, x) => s + (x?.score ?? 0), 0);
                  const max = Object.values(r.scores).reduce((s, x) => s + (x?.maxScore ?? 0), 0);
                  return (
                    <tr key={r.attemptId}>
                      <td><Link className="name-link" to={`/staff/attempts/${r.attemptId}`}><b>{r.name}</b></Link><div className="small muted">Attempt #{r.attemptNo}</div></td>
                      <td className="nowrap">{fmtDate(r.registeredAt)}</td>
                      <td><ScoreCell s={r.scores.TECH} showLanguage /></td>
                      <td><ScoreCell s={r.scores.SQL} /></td>
                      <td><ScoreCell s={r.scores.APT} /></td>
                      <td>{max ? <span className="score"><b>{total}</b><small>/{max}</small></span> : <span className="muted">—</span>}</td>
                      <td>{r.flagged ? <FlagBadge /> : <span className="muted">—</span>}</td>
                      <td><StatusBadge status={r.status} /></td>
                      {r.roundOutcomes.map((o, i) => <td key={i}><OutcomeBadge outcome={o} /></td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {data?.length === 0 && <div className="empty">No attempts match these filters.</div>}
            {!!data?.length && <div className="table-footer">{data.length} attempt{data.length === 1 ? '' : 's'}</div>}
          </div>
        )}
      </div>
    </>
  );
}
