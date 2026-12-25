import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApi, usingMocks } from '../api';
import type { ImportReport } from '../api/types';
import { ErrorAlert, PageHeader, Spinner, errorMessage } from '../components/ui';
import { BackButton } from './shared';

/** FR-29, FR-30: validate the whole file first; import only if every row is valid. */
export default function ImportQuestions() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [report, setReport] = useState<ImportReport>();
  const [busy, setBusy] = useState<'check' | 'import'>();
  const [error, setError] = useState<string>();
  const [over, setOver] = useState(false);

  async function check(f: File) {
    setFile(f);
    setReport(undefined);
    setError(undefined);
    setBusy('check');
    try { setReport(await staffApi.importQuestions(f, false)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(undefined); }
  }

  async function commit() {
    if (!file) return;
    setBusy('import');
    setError(undefined);
    try { setReport(await staffApi.importQuestions(file, true)); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(undefined); }
  }

  return (
    <>
      <BackButton to="/staff/questions" label="Question bank" />
      <PageHeader
        title="Import questions"
        subtitle="Upload a filled-in template. Every row is checked first, and nothing is imported unless the whole file is valid."
        actions={<button className="btn" onClick={() => staffApi.downloadImportTemplate()}>Download template</button>}
      />
      <div className="stack">
        <div
          className={`dropzone${over ? ' over' : ''}`}
          role="button" tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void check(f); }}
        >
          <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void check(f); e.target.value = ''; }} />
          <div style={{ fontSize: '1.6rem' }} aria-hidden="true">⬆</div>
          <b>Choose an Excel file</b> or drag it here
          <div className="small muted">.xlsx with the columns Question type, Language (if technical), Set no, Question no, Question, Option1–Option4, Answer</div>
          <div className="small muted">The app makes the set code from the set no (java set 1 = JS1) and each question code (JS1Q1).</div>
          {usingMocks && <div className="small muted" style={{ marginTop: 6 }}>Sample mode: any file passes; a file name containing “error” shows a failed check.</div>}
        </div>

        {busy === 'check' && <Spinner label="Checking every row" />}
        <ErrorAlert message={error} />

        {report && (
          <div className="card">
            <div className="card-header">
              <div>
                <h3>{report.fileName}</h3>
                <div className="small muted">{report.rowCount} rows · sets: {report.setsAffected.join(', ')}</div>
              </div>
              {report.committed
                ? <span className="badge badge-ok">Imported</span>
                : report.valid ? <span className="badge badge-ok">All rows valid</span> : <span className="badge badge-danger">{report.errors.length} problems</span>}
            </div>
            <div className="card-body">
              {report.committed ? (
                <div className="alert alert-ok" style={{ margin: 0 }}>{report.rowCount} questions were imported. <Link to="/staff/questions">Go to the question bank</Link></div>
              ) : report.valid ? (
                <div className="row">
                  <span>The file passed every check and is ready to import.</span>
                  <span className="spacer" />
                  <button className="btn btn-primary" onClick={commit} disabled={!!busy}>{busy === 'import' ? 'Importing…' : `Import ${report.rowCount} questions`}</button>
                </div>
              ) : (
                <>
                  <p>Fix these rows in the file and upload it again. Nothing has been imported.</p>
                  <table className="table">
                    <thead><tr><th className="num">Row</th><th>Column</th><th>Problem</th></tr></thead>
                    <tbody>
                      {report.errors.map((e, i) => (
                        <tr key={i}><td className="num">{e.row}</td><td>{e.column ?? '—'}</td><td>{e.message}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        )}

        <div className="card card-pad small">
          <h3 style={{ marginBottom: 8 }}>Checks made on every row</h3>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Exactly one option is marked correct.</li>
            <li>No two options in a question are the same.</li>
            <li>No field is blank.</li>
            <li>The set code matches the section and language.</li>
            <li>The question number is unique within its set.</li>
          </ul>
        </div>
      </div>
    </>
  );
}
