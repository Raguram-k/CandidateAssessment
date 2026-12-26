import { useNavigate } from 'react-router-dom';
import { candidateApi } from '../api';
import type { CandidateAttempt, CandidateSectionState } from '../api/types';
import { ErrorAlert, Loading, fmtDate, fmtDateTime, useLoad } from '../components/ui';
import { CandidateShell, SignOutButton, nextStep } from './CandidateApp';

const STATE: Record<CandidateSectionState['state'], [string, string]> = {
  NotStarted: ['badge', 'Not started'],
  InProgress: ['badge badge-info', 'In progress'],
  Completed: ['badge badge-ok', 'Completed'],
};

/** The candidate's own details and progress. Read-only: the recruitment team owns these details, and scores aren't shown. */
export default function CandidateProfile() {
  const navigate = useNavigate();
  const { data: p, error, reload } = useLoad(() => candidateApi.getProfile(), []);

  if (error) return <CandidateShell><div className="cand-narrow"><ErrorAlert message={error} onRetry={reload} /><a href="/candidate">Back to sign-in</a></div></CandidateShell>;
  if (!p) return <CandidateShell><Loading /></CandidateShell>;

  const done = p.sections.filter((s) => s.state === 'Completed').length;
  const allDone = done === p.sections.length;
  const next = nextStep({ instructionsAccepted: p.instructionsAccepted, sections: p.sections } as CandidateAttempt);
  const continueLabel = allDone ? 'Back' : !p.instructionsAccepted ? 'Continue to the instructions' : 'Continue my test';

  return (
    <CandidateShell right={<SignOutButton name={p.name} />}>
      <div className="cand-content">
        <div className="cp-hello">
          <div className="cp-avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</div>
          <div>
            <h1>{p.name}</h1>
            <p className="lead">{allDone ? 'You’ve finished all sections. Thank you!' : `${done} of ${p.sections.length} sections done.`}</p>
          </div>
        </div>

        <div className="grid-2">
          <section className="card" aria-labelledby="cp-details">
            <div className="card-header"><h2 id="cp-details">Your details</h2></div>
            <div className="card-body">
              <dl className="kv">
                <dt>Name</dt><dd>{p.name}</dd>
                <dt>Mobile</dt><dd className="mono">{p.phoneMasked}</dd>
                <dt>Email</dt><dd>{p.emailMasked ?? <span className="muted">Not given</span>}</dd>
                <dt>Registered</dt><dd>{fmtDate(p.registeredAt)}</dd>
              </dl>
              <p className="small muted cp-note">
                Part of your mobile number and email is hidden for your privacy. If any detail is wrong, tell the recruitment team.
              </p>
            </div>
          </section>

          <section className="card" aria-labelledby="cp-test">
            <div className="card-header"><h2 id="cp-test">Your test</h2></div>
            <div className="card-body">
              <dl className="kv">
                {p.attemptNo > 1 && <><dt>Attempt</dt><dd>{p.attemptNo}</dd></>}
                <dt>Time per section</dt><dd>{p.timeLimitMinutes} minutes</dd>
                {!allDone && <><dt>Code valid until</dt><dd>{fmtDateTime(p.codeExpiresAt)}</dd></>}
              </dl>
              <ul className="cp-sections">
                {p.sections.map((s) => (
                  <li key={s.code}>
                    <span><b>{s.name}</b>{s.languageName && <span className="muted"> · {s.languageName}</span>}</span>
                    {s.state === 'NotStarted' && !s.available
                      ? <span className="badge">Not available yet</span>
                      : <span className={STATE[s.state][0]}>{STATE[s.state][1]}</span>}
                  </li>
                ))}
              </ul>
              <p className="small muted cp-note">Your results go to the recruitment team, who will contact you about next steps.</p>
            </div>
          </section>
        </div>

        <div className="row">
          <button className="btn btn-primary btn-lg" onClick={() => navigate(next)}>{continueLabel}</button>
        </div>
      </div>
    </CandidateShell>
  );
}
