import { useNavigate } from 'react-router-dom';
import { candidateApi } from '../api';
import { CandidateShell } from './CandidateApp';

/** FR-15: thank-you page. Scores are never shown to candidates. */
export default function ThankYou() {
  const navigate = useNavigate();
  return (
    <CandidateShell>
      <div className="cand-narrow">
        <div className="card card-pad center-text">
          <div className="big-icon ok" aria-hidden="true">✓</div>
          <h1>Thank you</h1>
          <p className="lead">You have completed all three sections. Your answers have been submitted.</p>
          <p className="muted">The recruitment team will review your results and contact you about the next steps. You can close this window now.</p>
          <button className="btn" onClick={async () => { await candidateApi.signOut(); navigate('/candidate', { replace: true }); }}>
            Sign out
          </button>
        </div>
      </div>
    </CandidateShell>
  );
}
