import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { candidateApi } from '../api';
import { ErrorAlert, Loading, errorMessage, useLoad } from '../components/ui';
import { CandidateShell, SignOutButton, nextStep } from './CandidateApp';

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
      await candidateApi.acceptInstructions();
      navigate(nextStep(await candidateApi.getAttempt()), { replace: true });
    } catch (e) {
      setSaveError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <CandidateShell right={<SignOutButton />}>
      <div className="cand-content">
        <h1>Welcome, {attempt.candidateName}</h1>
        <p className="lead">Please read these instructions before you start.</p>

        <div className="info-tiles">
          <div className="info-tile"><span className="info-num">3</span><span>sections: Technical, SQL and Aptitude</span></div>
          <div className="info-tile"><span className="info-num">{attempt.timeLimitMinutes}</span><span>minutes for each section</span></div>
          <div className="info-tile"><span className="info-num">1</span><span>correct answer for each question</span></div>
        </div>

        <div className="card card-pad">
          <h2>How the test works</h2>
          <ul className="rules">
            <li>You can take the sections in any order. For Technical, you choose one programming language.</li>
            <li>Each section has a timer that keeps running once you start, even if you close the page. When time runs out, the section closes and unanswered questions score zero.</li>
            <li>You see one question at a time. Your answer is saved as soon as you move to the next question.</li>
            <li><b>You can’t go back</b> to a previous question{attempt.allowSkipping ? '.' : ', and you must answer each question to continue.'}</li>
            <li>There is no negative marking, so it is better to answer every question.</li>
            <li>If you lose your connection, sign in again with the same code to continue where you left off. The clock does not stop.</li>
          </ul>
          <h2 style={{ marginTop: 18 }}>Fair-test rules</h2>
          <ul className="rules">
            <li>Stay on the test page and keep it in full screen. Switching tabs or windows is recorded.</li>
            <li>Copy, paste and the browser’s back button are turned off and attempts are recorded.</li>
            <li>Do not use other devices, notes or other people’s help.</li>
          </ul>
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
    </CandidateShell>
  );
}
