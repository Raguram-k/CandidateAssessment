import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { candidateApi } from '../api';
import type { SectionCode } from '../api/types';
import { ErrorAlert, Loading, Modal, errorMessage, useLoad } from '../components/ui';
import { CandidateShell, SignOutButton, nextStep } from './CandidateApp';
import { askClipboardAccess } from './useProctoring';

const DESCRIPTIONS: Record<SectionCode, string> = {
  TECH: 'Programming questions in the language you choose.',
  SQL: 'Queries, joins, keys and database basics.',
  APT: 'Numbers, reasoning and problem solving.',
};

export default function SectionChoice() {
  const navigate = useNavigate();
  const { data: attempt, error, reload } = useLoad(() => candidateApi.getAttempt(), []);
  const [confirm, setConfirm] = useState<SectionCode>();
  const [language, setLanguage] = useState('');
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string>();

  useEffect(() => {
    if (!attempt) return;
    const step = nextStep(attempt);
    if (step !== '/candidate/sections') navigate(step, { replace: true });
  }, [attempt, navigate]);

  if (error) return <CandidateShell><div className="cand-narrow"><ErrorAlert message={error} onRetry={reload} /><a href="/candidate">Back to sign-in</a></div></CandidateShell>;
  if (!attempt) return <CandidateShell><Loading /></CandidateShell>;

  const done = attempt.sections.filter((s) => s.state === 'Completed').length;
  const chosen = attempt.sections.find((s) => s.code === confirm);

  async function start() {
    if (!confirm) return;
    if (confirm === 'TECH' && !language) { setStartError('Choose a programming language.'); return; }
    setBusy(true);
    setStartError(undefined);
    try {
      await document.documentElement.requestFullscreen?.().catch(() => undefined);
      void askClipboardAccess(); // for screenshot detection; asks only once, never blocks the start
      const { attemptSectionId } = await candidateApi.startSection(confirm, confirm === 'TECH' ? language : undefined);
      navigate(`/candidate/test/${attemptSectionId}`, { replace: true });
    } catch (e) {
      setStartError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <CandidateShell right={<SignOutButton name={attempt?.candidateName} />}>
      <div className="cand-content">
        <h1>Choose a section</h1>
        <p className="lead">{done === 0 ? 'Start with whichever section you like.' : `${done} of 3 sections done. Choose the next one.`}</p>
        <div className="progress-dots" aria-hidden="true">
          {attempt.sections.map((s) => <span key={s.code} className={s.state === 'Completed' ? 'on' : ''} />)}
        </div>

        {attempt.sections.some((s) => s.state === 'NotStarted' && !s.available) && (
          <div className="alert alert-warn" role="status">
            {attempt.sections.every((s) => s.state !== 'NotStarted' || !s.available)
              ? 'The test isn’t ready yet, so you can’t start a section. Please try again later or contact the recruitment team. Your access code stays valid.'
              : 'Some sections aren’t ready yet. You can start the others now and come back for the rest later.'}
          </div>
        )}

        <div className="section-grid">
          {attempt.sections.map((s) => {
            const completed = s.state === 'Completed';
            const unavailable = s.state === 'NotStarted' && !s.available;
            return (
              <div key={s.code} className={`section-card${completed ? ' is-done' : ''}`}>
                <div className="row">
                  <h2>{s.name}</h2>
                  <span className="spacer" />
                  {completed && <span className="badge badge-ok">Done</span>}
                  {unavailable && <span className="badge">Not available yet</span>}
                </div>
                <p className="muted">{DESCRIPTIONS[s.code]}</p>
                <p className="small muted">{attempt.timeLimitMinutes} minutes{s.languageName ? ` · ${s.languageName}` : ''}</p>
                {!completed && (unavailable ? (
                  <button className="btn btn-block" disabled>Not available yet</button>
                ) : (
                  <button className="btn btn-primary btn-block" onClick={() => { setConfirm(s.code); setStartError(undefined); }}>
                    Start {s.name}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {confirm && chosen && (
        <Modal
          title={`Start ${chosen.name}?`}
          onClose={() => !busy && setConfirm(undefined)}
          footer={<>
            <button className="btn" onClick={() => setConfirm(undefined)} disabled={busy}>Not yet</button>
            <button className="btn btn-primary" onClick={start} disabled={busy || (confirm === 'TECH' && !language)}>
              {busy ? 'Starting…' : 'Start the timer'}
            </button>
          </>}
        >
          {confirm === 'TECH' && (
            <fieldset className="lang-picker">
              <legend className="label">Programming language</legend>
              {attempt.languages.length === 0 && <p className="muted">No language is available yet. Please contact the recruitment team.</p>}
              <div className="lang-options">
                {attempt.languages.map((l) => (
                  <label key={l.code} className={`lang-option${language === l.code ? ' selected' : ''}`}>
                    <input type="radio" name="lang" value={l.code} checked={language === l.code} onChange={() => setLanguage(l.code)} />
                    {l.name}
                  </label>
                ))}
              </div>
              <p className="hint small muted">You can’t change the language after you start.</p>
            </fieldset>
          )}
          <p>The {attempt.timeLimitMinutes}-minute timer starts as soon as you continue and can’t be paused. The test opens in full screen.</p>
          <ErrorAlert message={startError} />
        </Modal>
      )}
    </CandidateShell>
  );
}
