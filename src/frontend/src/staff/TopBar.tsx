// Staff top bar: clock, theme, profile and sign out.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../components/theme';
import type { StaffUser } from '../api/types';

export const initials = (name: string) =>
  name.split(/[\s.(]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Current time, refreshed every 15 seconds. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(t); }, []);
  return now;
}
export const fmtClock = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toLowerCase();

export default function TopBar({ user, onSignOut }: { user: StaffUser; onSignOut: () => void }) {
  const now = useNow();
  return (
    <header className="topbar no-print">
      <span className="topbar-spacer" />
      <div className="topbar-clock" aria-label={`Time ${fmtClock(now)}`}>
        <span className="topbar-clock-dot" aria-hidden="true" />
        <span>
          <span className="topbar-clock-time">{fmtClock(now)}</span>
          <span className="topbar-clock-sub">{now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </span>
      </div>
      <ThemeToggle className="topbar-btn" />
      <Link to="/staff/profile" className="topbar-avatar" title={`My profile: ${user.displayName}`} aria-label={`My profile: ${user.displayName}`}>
        {initials(user.displayName)}
      </Link>
      <button type="button" className="topbar-btn" title="Sign out" aria-label="Sign out" onClick={onSignOut}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" />
        </svg>
      </button>
    </header>
  );
}
