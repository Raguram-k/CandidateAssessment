import { useState, type FormEvent } from 'react';
import { staffApi, usingMocks } from '../api';
import { MockBanner, errorMessage } from '../components/ui';
import { ThemeToggle } from '../components/theme';
import { useSession } from './StaffApp';
import { BrandLogo } from '../components/brand';

export default function StaffSignIn() {
  const { setUser } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) { setError('Enter your username and password.'); return; }
    setBusy(true);
    setError(undefined);
    try {
      setUser(await staffApi.signIn(username, password));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="staff-signin">
      <MockBanner />
      <header className="signin-topbar">
        <div className="staff-brand"><BrandLogo caption="Staff portal" fallback={<><span className="brand-mark" aria-hidden="true">CA</span><span>Assessment<br /><small>Staff portal</small></span></>} /></div>
        <span className="spacer" />
        <ThemeToggle />
      </header>
      <div className="center-page">
        <div className="signin-glow staff-signin-wrap">
        <div className="signin-card card card-pad signin-glass">
          <div className="signin-head">
            <span className="signin-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14.5v2.5" />
              </svg>
            </span>
            <h1>Sign in</h1>
          </div>
          <p className="muted">Use your staff username and password.</p>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="u">Username</label>
              <input id="u" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="p">Password</label>
              <input id="p" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          {usingMocks && (
            <div className="alert alert-info small" style={{ marginTop: 16, marginBottom: 0 }}>
              Sample accounts (any password): <b>superadmin</b>, <b>hr</b>, <b>author</b>, <b>interviewer</b>.
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
