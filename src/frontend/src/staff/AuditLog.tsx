import { Fragment, useState } from 'react';
import { staffApi } from '../api';
import { ErrorAlert, Loading, PageHeader, fmtDateTime, useLoad } from '../components/ui';

const ENTITIES = ['Candidate', 'Attempt', 'Question', 'QuestionSet', 'QuestionImport'];

/** FR-37: read-only audit log, super admins only. */
export default function AuditLog() {
  const [actor, setActor] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<number>();
  const { data, error, loading, reload } = useLoad(() => staffApi.audit({ actor, entity, from, to }), [actor, entity, from, to]);

  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change made by staff, with the values before and after. Read-only." />
      <div className="card">
        <div className="filters">
          <div className="field grow"><label htmlFor="au-actor">Who</label><input id="au-actor" className="input" value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Username" /></div>
          <div className="field">
            <label htmlFor="au-entity">What</label>
            <select id="au-entity" className="input" value={entity} onChange={(e) => setEntity(e.target.value)}>
              <option value="">Everything</option>
              {ENTITIES.map((e) => <option key={e}>{e}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="au-from">From</label><input id="au-from" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label htmlFor="au-to">To</label><input id="au-to" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
        <ErrorAlert message={error} onRetry={reload} />
        {loading && !data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th></th></tr></thead>
              <tbody>
                {data?.map((e) => (
                  <Fragment key={e.id}>
                    <tr>
                      <td className="nowrap">{fmtDateTime(e.at)}</td>
                      <td>{e.actor}</td>
                      <td><span className="badge">{e.action}</span></td>
                      <td className="mono small">{e.entity} {e.entityId}</td>
                      <td className="num">
                        {(e.before !== undefined || e.after !== undefined) && (
                          <button className="btn btn-ghost btn-sm" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? undefined : e.id)}>
                            {open === e.id ? 'Hide' : 'Changes'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {open === e.id && (
                      <tr>
                        <td colSpan={5}>
                          <div className="grid-2">
                            <div><div className="small muted">Before</div><pre className="json-diff">{e.before === undefined ? '—' : JSON.stringify(e.before, null, 2)}</pre></div>
                            <div><div className="small muted">After</div><pre className="json-diff">{e.after === undefined ? '—' : JSON.stringify(e.after, null, 2)}</pre></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {data?.length === 0 && <div className="empty">No entries match.</div>}
          </div>
        )}
      </div>
    </>
  );
}
