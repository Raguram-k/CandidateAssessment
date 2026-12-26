import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { candidateApi } from '../api';
import { ErrorAlert, Loading, errorMessage, useLoad } from '../components/ui';
import { CandidateShell, SignOutButton, nextStep } from './CandidateApp';
import { askClipboardAccess } from './useProctoring';
import { StatCard, IconCheck, IconClock, IconLayers, IconList, IconShield } from '../staff/StatCard';

export default function Instructions() {
  const navigate = useNavigate();
  const { data: attempt, error, reload } = useLoad(() => candidateApi.getAttempt(), []);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  if (error) return <CandidateShell><div className="cand-narrow"><ErrorAlert message={error} onRetry={reload} /><a href="/candidate">Back to sign-in</a></div></CandidateShell>;
  if (!attempt) return <CandidateShell><Loading /></CandidateShell>;

  async function start() {
    setBusy(true);
    try {
      await askClipboardAccess();
      await candidateApi.acceptInstructions();
      navigate(nextStep(await candidateApi.getAttempt()), { replace: true });
    } catch (e) {
      setSaveError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <CandidateShell right={<SignOutButton name={attempt.candidateName} />}>
      <div className="cand-content">
        <h1>Welcome, {attempt.candidateName}</h1>
        <p className="lead">Please read these instructions before you start.</p>

        <div className="dash-kpis instr-kpis">
          <StatCard tone="blue" icon={<IconLayers />} label="Sections" value="3" sub="Technical, SQL and Aptitude" />
          <StatCard tone="cyan" icon={<IconClock />} label="Time per section" value={<>{attempt.timeLimitMinutes}<small>min</small></>} sub="The timer keeps running once you start" />
          <StatCard tone="violet" icon={<IconCheck />} label="Correct answer" value={<>1<small>per question</small></>} sub="No negative marking" />
        </div>

        <div className="card dash-card instr-card">
          <div className="card-header"><h3 className="panel-title"><span className="panel-icon" aria-hidden="true"><IconList /></span>How the test works</h3></div>
          <div className="instr-body">
          <ul className="rules rules-dots">
            <li>You can take the sections in any order. For Technical, you choose one programming language.</li>
            <li>Each section has a timer that keeps running once you start, even if you close the page. When time runs out, the section closes and unanswered questions score zero.</li>
            <li>You see one question at a time. Your answer is saved as soon as you move to the next question.</li>
            <li><b>You can’t go back</b> to a previous question{attempt.allowSkipping ? '.' : ', and you must answer each question to continue.'}</li>
            <li>There is no negative marking, so it is better to answer every question.</li>
            <li>If you lose your connection, sign in again with the same code to continue where you left off. The clock does not stop.</li>
          </ul>
          </div>
        </div>

        <div className="card dash-card instr-card">
          <div className="card-header"><h3 className="panel-title"><span className="panel-icon warn" aria-hidden="true"><IconShield /></span>Fair-test rules</h3></div>
          <div className="instr-body">
          <ul className="rules rules-dots rules-warn">
            <li>Stay on the test page and keep it in full screen. Switching tabs or windows is recorded.</li>
            <li>Copy, paste and the browser’s back button are turned off and attempts are recorded.</li>
            <li>Screenshots are not allowed and are recorded. Your browser may ask to see the clipboard: this is how screenshots are detected.</li>
            <li>Do not use other devices, notes or other people’s help.</li>
          </ul>
          <div className="instr-agree">
          <ErrorAlert message={saveError} />
          <label className="checkbox agree">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>I have read the instructions and agree to follow the rules.</span>
          </label>
          <div className="row" style={{ marginTop: 16 }}>
            <span className="spacer" />
            <button className="btn btn-primary btn-lg" disabled={!agreed || busy} onClick={start}>
              {busy ? 'Please wait…' : 'Continue'}
            </button>
          </div>
          </div>
          </div>
        </div>
      </div>
    </CandidateShell>
  );
}
