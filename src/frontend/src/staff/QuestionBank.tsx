import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { staffApi } from '../api';
import type { QuestionSet, SectionCode } from '../api/types';
import { ErrorAlert, Loading, Modal, PageHeader, errorMessage, useLoad } from '../components/ui';

const SECTIONS: { code: SectionCode; name: string }[] = [
  { code: 'TECH', name: 'Technical' }, { code: 'SQL', name: 'SQL' }, { code: 'APT', name: 'Aptitude' },
];

export default function QuestionBank() {
  const { data, error, reload } = useLoad(async () => {
    const [sets, settings] = await Promise.all([staffApi.listSets(), staffApi.settings()]);
    return { sets, min: settings.minQuestionsPerSet };
  }, []);
  const [creating, setCreating] = useState(false);
  const [showRetired, setShowRetired] = useState(false);

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const sets = data.sets.filter((s) => showRetired || s.status === 'Active');

  return (
    <>
      <PageHeader
        title="Question bank"
        subtitle="Sets are assigned to candidates at random. A set needs at least the minimum number of questions to be used."
        actions={<>
          <Link className="btn" to="/staff/questions/import">Import from Excel</Link>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>+ New set</button>
        </>}
      />
      <label className="checkbox small" style={{ marginBottom: 12 }}>
        <input type="checkbox" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} /> Show retired sets
      </label>
      <div className="stack">
        {SECTIONS.map((sec) => {
          const group = sets.filter((s) => s.sectionCode === sec.code);
          return (
            <section key={sec.code} className="set-group">
              <h2>{sec.name}</h2>
              <div className="card table-wrap">
                <table className="table">
                  <thead><tr><th>Set</th>{sec.code === 'TECH' && <th>Language</th>}<th className="num">Questions</th><th className="num">Times assigned</th><th>Status</th></tr></thead>
                  <tbody>
                    {group.map((s) => <SetRow key={s.id} s={s} min={data.min} />)}
                  </tbody>
                </table>
                {group.length === 0 && <div className="empty">No sets yet.</div>}
              </div>
            </section>
          );
        })}
      </div>
      {creating && <NewSetDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function SetRow({ s, min }: { s: QuestionSet; min: number }) {
  const navigate = useNavigate();
  const short = s.questionCount < min;
  return (
    <tr className="row-link" tabIndex={0} onClick={() => navigate(`/staff/questions/sets/${s.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/staff/questions/sets/${s.id}`)}>
      <td className="mono"><b>{s.setCode}</b></td>
      {s.sectionCode === 'TECH' && <td>{s.languageName}</td>}
      <td className="num">{s.questionCount}{short && s.status === 'Active' && <span className="badge badge-warn" style={{ marginLeft: 8 }}>needs {min - s.questionCount} more</span>}</td>
      <td className="num">{s.timesAssigned}</td>
      <td>{s.status === 'Active' ? (short ? <span className="badge badge-warn">Not assignable</span> : <span className="badge badge-ok">Active</span>) : <span className="badge">Retired</span>}</td>
    </tr>
  );
}

function NewSetDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data: languages } = useLoad(() => staffApi.languages(), []);
  const [section, setSection] = useState<SectionCode>('TECH');
  const [language, setLanguage] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const s = await staffApi.createSet({ sectionCode: section, languageCode: section === 'TECH' ? language : undefined, setCode: code });
      navigate(`/staff/questions/sets/${s.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="New question set" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="set-form" disabled={busy || !code.trim() || (section === 'TECH' && !language)}>Create set</button></>}>
      <form id="set-form" onSubmit={submit}>
        <ErrorAlert message={error} />
        <div className="field">
          <label htmlFor="s-sec">Section</label>
          <select id="s-sec" className="input" value={section} onChange={(e) => setSection(e.target.value as SectionCode)}>
            {SECTIONS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </div>
        {section === 'TECH' && (
          <div className="field">
            <label htmlFor="s-lang">Language</label>
            <select id="s-lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="">Choose…</option>
              {languages?.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="s-code">Set code</label>
          <input id="s-code" className="input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. TJ2" />
          <span className="hint">A display code only. Section and language are stored separately.</span>
        </div>
      </form>
    </Modal>
  );
}
