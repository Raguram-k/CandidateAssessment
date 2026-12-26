import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { candidateApi } from '../api';
import { ApiError, type CurrentQuestion } from '../api/types';
import { ErrorAlert, Loading, Modal, QuestionText, errorMessage, fmtDuration } from '../components/ui';
import { CandidateShell } from './CandidateApp';
import { useProctoring } from './useProctoring';

/**
 * One question per screen (FR-11), server-held clock (FR-12), each answer saved on submit (FR-13).
 * The server decides the next question, so a refresh or re-sign-in lands in the same place (FR-10, FR-14).
 */
export default function TestRunner() {
  const { sectionId } = useParams();
  const id = Number(sectionId);
  const navigate = useNavigate();

  const [current, setCurrent] = useState<CurrentQuestion>();
  const [loadError, setLoadError] = useState<string>();
  const [selected, setSelected] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [announce, setAnnounce] = useState('');
  const deadline = useRef<number>(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const active = !!current && !current.sectionDone;
  const proctor = useProctoring(id, active);

  const load = useCallback(async () => {
    try {
      const c = await candidateApi.getCurrent(id);
      setCurrent(c);
      setSelected(null);
      setLoadError(undefined);
      deadline.current = Date.now() + c.secondsLeft * 1000;
      setSecondsLeft(c.secondsLeft);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) navigate('/candidate', { replace: true });
      setLoadError(errorMessage(e));
    }
  }, [id, navigate]);

  useEffect(() => { void load(); }, [load]);

  // Move focus to the new question so screen readers announce it.
  useEffect(() => { headingRef.current?.focus(); }, [current?.question?.attemptQuestionId]);

  // Local countdown between server round-trips; the server's deadline is what counts.
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 300) setAnnounce('5 minutes left in this section.');
      if (left === 60) setAnnounce('1 minute left in this section.');
      if (left === 0) { clearInterval(t); void load(); }
    }, 1000);
    return () => clearInterval(t);
  }, [active, load]);

  // Leave full screen once the section is over.
  useEffect(() => {
    if (current?.sectionDone && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, [current?.sectionDone]);

  async function submit(e: FormEvent, skip = false) {
    e.preventDefault();
    if (!current?.question || (!skip && selected === null)) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      await candidateApi.saveResponse(id, current.question.attemptQuestionId, skip ? null : selected);
      await load();
    } catch (err) {
      setSaveError(errorMessage(err));
      if (err instanceof ApiError && err.status === 409) await load();
    } finally {
      setSaving(false);
    }
  }

  async function finishEarly() {
    setSaving(true);
    try {
      await candidateApi.finishSection(id);
      setConfirmFinish(false);
      await load();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function afterSection() {
    const a = await candidateApi.getAttempt();
    navigate(a.sections.every((s) => s.state === 'Completed') ? '/candidate/done' : '/candidate/sections', { replace: true });
  }

  if (loadError && !current) {
    return <CandidateShell><div className="cand-narrow"><ErrorAlert message={loadError} onRetry={load} /></div></CandidateShell>;
  }
  if (!current) return <CandidateShell><Loading /></CandidateShell>;

  // ---------------------------------------------------------------- section finished
  if (current.sectionDone) {
    const timeUp = current.answered < current.total;
    return (
      <CandidateShell>
        <div className="cand-narrow">
          <div className="card card-pad center-text">
            <div className={`big-icon ${timeUp ? 'warn' : 'ok'}`} aria-hidden="true">{timeUp ? '⏱' : '✓'}</div>
            <h1>{current.sectionName} section {timeUp ? 'closed' : 'complete'}</h1>
            <p className="muted">
              {timeUp
                ? `The section has closed. Your ${current.answered} saved answer${current.answered === 1 ? ' is' : 's are'} kept.`
                : 'All your answers have been saved.'}
            </p>
            <button className="btn btn-primary btn-lg" onClick={afterSection} autoFocus>Continue</button>
          </div>
        </div>
      </CandidateShell>
    );
  }

  // ---------------------------------------------------------------- question
  const q = current.question!;
  const pct = Math.round((current.answered / current.total) * 100);
  const timerClass = secondsLeft <= 60 ? 'danger' : secondsLeft <= 300 ? 'warn' : '';

  return (
    <div className="runner">
      <header className="runner-bar">
        <div>
          <div className="runner-section">{current.sectionName}{current.languageName ? ` · ${current.languageName}` : ''}</div>
          <div className="runner-progress-text">Question {q.position} of {current.total}</div>
        </div>
        <div className="runner-progress" role="progressbar" aria-label="Section progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <div className={`timer ${timerClass}`} aria-label={`Time left ${Math.floor(secondsLeft / 60)} minutes ${secondsLeft % 60} seconds`}>
          <span aria-hidden="true">⏱</span> {fmtDuration(secondsLeft)}
        </div>
        <div className="sr-only" aria-live="assertive">{announce}</div>
      </header>

      {!proctor.fullScreen && document.fullscreenEnabled && (
        <div className="runner-alert warn row">
          <span>The test should stay in full screen.</span>
          <button className="btn btn-sm" onClick={proctor.enterFullScreen}>Return to full screen</button>
        </div>
      )}
      {proctor.notice && (
        <div className="runner-alert info row" role="status">
          <span>{proctor.notice}</span>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm" onClick={proctor.clearNotice}>Dismiss</button>
        </div>
      )}

      <main className="runner-main" id="main">
        <form className="question-card" onSubmit={(e) => submit(e)}>
          <fieldset disabled={saving}>
            <legend className="sr-only">Question {q.position}</legend>
            <h1 className="question-number" tabIndex={-1} ref={headingRef}>Question {q.position}</h1>
            <div className="question-body"><QuestionText text={q.text} /></div>
            <div className="options" role="radiogroup" aria-label="Answer options">
              {q.options.map((o, i) => (
                <label key={o.id} className={`option${selected === o.id ? ' selected' : ''}`}>
                  <input type="radio" name="answer" value={o.id} checked={selected === o.id} onChange={() => setSelected(o.id)} />
                  <span className="option-letter" aria-hidden="true">{'ABCD'[i]}</span>
                  <span className="option-text"><QuestionText text={o.text} /></span>
                </label>
              ))}
            </div>
          </fieldset>
          <ErrorAlert message={saveError} />
          <div className="runner-actions">
            <button type="button" className="btn btn-soft" onClick={() => setConfirmFinish(true)} disabled={saving}>Finish section</button>
            <span className="spacer" />
            {current.allowSkipping && (
              <button type="button" className="btn btn-soft" onClick={(e) => submit(e, true)} disabled={saving}>Skip</button>
            )}
            <button className="btn btn-primary btn-lg" disabled={selected === null || saving}>
              {saving ? 'Saving…' : q.position === current.total ? 'Save and finish' : 'Save and next'}
            </button>
          </div>
          <p className="small muted runner-note">Your answer is saved when you continue. You can’t come back to this question.</p>
        </form>
      </main>

      {confirmFinish && (
        <Modal title="Finish this section now?" onClose={() => setConfirmFinish(false)}
          footer={<>
            <button className="btn" onClick={() => setConfirmFinish(false)}>Keep going</button>
            <button className="btn btn-danger" onClick={finishEarly} disabled={saving}>Finish section</button>
          </>}>
          <p>
            You have answered {current.answered} of {current.total} questions.
            {current.total - current.answered > 0 && ` The ${current.total - current.answered} unanswered question${current.total - current.answered === 1 ? '' : 's'} will score zero.`}
          </p>
          <p className="muted">You can’t reopen the section afterwards.</p>
        </Modal>
      )}
    </div>
  );
}
