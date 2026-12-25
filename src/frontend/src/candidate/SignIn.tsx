import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { candidateApi, usingMocks } from '../api';
import { errorMessage } from '../components/ui';
import { CandidateShell, nextStep } from './CandidateApp';

export default function SignIn() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const phoneValid = /^[6-9]\d{9}$/.test(phone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!phoneValid) { setError('Enter your 10-digit mobile number.'); return; }
    if (code.trim().length < 6) { setError('Enter the access code you were given.'); return; }
    setBusy(true);
    setError(undefined);
    try {
      await candidateApi.signIn(phone, code);
      navigate(nextStep(await candidateApi.getAttempt()), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <CandidateShell>
      <div className="cand-narrow signin-glow">
        <div className="card card-pad signin-glass">
          <div className="signin-head">
            <span className="signin-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14.5v2.5" />
              </svg>
            </span>
            <h1>Sign in</h1>
          </div>
          <p className="muted">Use the mobile number you registered with and the access code from the recruitment team.</p>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="phone">Mobile number</label>
              <input id="phone" className="input" inputMode="numeric" autoComplete="tel-national" maxLength={10}
                value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                aria-invalid={!!phone && phone.length === 10 && !phoneValid} />
            </div>
            <div className="field">
              <label htmlFor="code">Access code</label>
              <input id="code" className="input code-input" autoComplete="one-time-code" maxLength={16} spellCheck={false}
                value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
              <span className="hint">8 letters and numbers. Letters are not case-sensitive.</span>
            </div>
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </div>
        <p className="muted small center-text">Having trouble? Contact the recruitment team who invited you.</p>
        <p className="small center-text staff-link">Recruitment team? <Link to="/staff/sign-in">Staff sign-in</Link></p>
        {usingMocks && (
          <div className="alert alert-info small">
            Sample sign-in: mobile <b className="mono">9000000001</b>, code <b className="mono">DEMO2345</b>.
          </div>
        )}
      </div>
    </CandidateShell>
  );
}
