import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { staffApi } from '../api';
import type { Question, QuestionOption } from '../api/types';
import { ErrorAlert, Loading, Modal, PageHeader, QuestionText, errorMessage, useLoad } from '../components/ui';
import { questionCode } from './setCodes';
import { BackButton } from './shared';

export default function SetDetail() {
  const { setId } = useParams();
  const id = Number(setId);
  const { data, error, reload } = useLoad(async () => {
    const [sets, questions, settings] = await Promise.all([staffApi.listSets(), staffApi.listQuestions(id), staffApi.settings()]);
    return { set: sets.find((s) => s.id === id), questions, min: settings.minQuestionsPerSet };
  }, [id]);
  const [editing, setEditing] = useState<Question | 'new'>();
  const [confirmRetire, setConfirmRetire] = useState(false);
  const [actionError, setActionError] = useState<string>();

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!data.set) return <ErrorAlert message="This set doesn’t exist." />;
  const { set, questions, min } = data;
  const retired = set.status === 'Retired';

  async function toggleStatus() {
    setActionError(undefined);
    try { await staffApi.setStatus(id, retired ? 'Active' : 'Retired'); setConfirmRetire(false); reload(); }
    catch (e) { setActionError(errorMessage(e)); }
  }

  return (
    <>
      <BackButton to="/staff/questions" label="Question bank" />
      <PageHeader
        title={<span className="row"><span className="mono">{set.setCode}</span>{retired ? <span className="badge">Retired</span> : <span className="badge badge-ok">Active</span>}</span>}
        subtitle={`${set.sectionName}${set.languageName ? ` · ${set.languageName}` : ''} · ${questions.length} question${questions.length === 1 ? '' : 's'} · assigned ${set.timesAssigned} time${set.timesAssigned === 1 ? '' : 's'}`}
        actions={<>
          <button className="btn" onClick={() => (retired ? toggleStatus() : setConfirmRetire(true))}>{retired ? 'Re-activate set' : 'Retire set'}</button>
          {!retired && <button className="btn btn-primary" onClick={() => setEditing('new')}>+ Add question</button>}
        </>}
      />
      <ErrorAlert message={actionError} />
      {!retired && questions.length < min && (
        <div className="alert alert-warn">This set has {questions.length} of the {min} questions it needs before it can be assigned to candidates.</div>
      )}
      {retired && <div className="alert alert-info">Retired sets are never assigned to new candidates but stay attached to past attempts.</div>}

      <div className="card">
        {questions.length === 0 && <div className="empty">No questions yet.</div>}
        {questions.map((q) => (
          <div key={q.id} className="q-item">
            <div className="row" style={{ marginBottom: 6 }}>
              <b className="mono">{questionCode(set.setCode, q.questionNo)}</b>
              {q.versionNo > 1 && <span className="badge">v{q.versionNo}</span>}
              {q.answered && <span className="badge badge-info" title="Editing creates a new version; past answers keep the old one">Answered</span>}
              <span className="spacer" />
              {!retired && <button className="btn btn-sm" onClick={() => setEditing(q)}>Edit</button>}
            </div>
            <QuestionText text={q.text} />
            <div className="q-opts">
              {q.options.map((o) => (
                <div key={o.label} className={o.isCorrect ? 'correct' : ''}>
                  <b>{o.label}.</b> {o.text}{o.isCorrect && ' ✓'}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <QuestionEditor setId={id} question={editing === 'new' ? undefined : editing}
          nextNo={Math.max(0, ...questions.map((q) => q.questionNo)) + 1}
          onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />
      )}
      {confirmRetire && (
        <Modal title={`Retire set ${set.setCode}?`} onClose={() => setConfirmRetire(false)}
          footer={<><button className="btn" onClick={() => setConfirmRetire(false)}>Cancel</button><button className="btn btn-danger" onClick={toggleStatus}>Retire set</button></>}>
          <p>The set won’t be assigned to new candidates. Past attempts keep their questions and answers.</p>
        </Modal>
      )}
    </>
  );
}

const blankOptions = (): QuestionOption[] => ['A', 'B', 'C', 'D'].map((label) => ({ label, text: '', isCorrect: false }));

function QuestionEditor({ setId, question, nextNo, onClose, onSaved }: {
  setId: number; question?: Question; nextNo: number; onClose: () => void; onSaved: () => void;
}) {
  const [no, setNo] = useState(question?.questionNo ?? nextNo);
  const [text, setText] = useState(question?.text ?? '');
  const [options, setOptions] = useState<QuestionOption[]>(question?.options.map((o) => ({ ...o })) ?? blankOptions());
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const correctCount = options.filter((o) => o.isCorrect).length;
  const dupes = new Set(options.map((o) => o.text.trim().toLowerCase()).filter(Boolean)).size !== options.filter((o) => o.text.trim()).length;
  const valid = text.trim() && options.every((o) => o.text.trim()) && correctCount === 1 && !dupes && no > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await staffApi.saveQuestion(setId, question?.id ?? null, { questionNo: no, text, options });
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal wide title={question ? `Edit question ${question.questionNo}` : 'New question'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="q-form" disabled={busy || !valid}>{busy ? 'Saving…' : 'Save question'}</button></>}>
      <form id="q-form" onSubmit={submit}>
        {question?.answered && (
          <div className="alert alert-info">Candidates have answered this question. Saving creates version {question.versionNo + 1}; past answers keep the version they saw.</div>
        )}
        <ErrorAlert message={error} />
        <div className="field" style={{ maxWidth: 160 }}>
          <label htmlFor="q-no">Question number</label>
          <input id="q-no" className="input" type="number" min={1} value={no} onChange={(e) => setNo(Number(e.target.value))} />
        </div>
        <div className="field">
          <label htmlFor="q-text">Question</label>
          <textarea id="q-text" className="input code" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="hint">Line breaks are kept. Put code between lines of three backticks (```) to show it as a code block.</span>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend className="label">Options (select the correct one)</legend>
          {options.map((o, i) => (
            <div key={o.label} className="option-edit">
              <input type="radio" name="correct" aria-label={`Option ${o.label} is correct`} checked={o.isCorrect}
                onChange={() => setOptions(options.map((x, k) => ({ ...x, isCorrect: k === i })))} />
              <b>{o.label}</b>
              <input className="input" aria-label={`Option ${o.label}`} value={o.text}
                onChange={(e) => setOptions(options.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} />
            </div>
          ))}
          {correctCount !== 1 && <span className="hint">Select the one correct option.</span>}
          {dupes && <span className="error">Two options have the same text.</span>}
        </fieldset>
        {text.trim() && (
          <details>
            <summary className="small muted">Preview as the candidate sees it</summary>
            <div className="card card-pad" style={{ marginTop: 8 }}><QuestionText text={text} /></div>
          </details>
        )}
      </form>
    </Modal>
  );
}
