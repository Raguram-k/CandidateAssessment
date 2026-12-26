// Candidate portal: sign-in, instructions, section choice, test runner, thank-you page.
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { candidateApi } from '../api';
import type { CandidateAttempt } from '../api/types';
import { MockBanner } from '../components/ui';
import { ThemeToggle } from '../components/theme';
import { BrandLogo } from '../components/brand';
import SignIn from './SignIn';
import Instructions from './Instructions';
import SectionChoice from './SectionChoice';
import TestRunner from './TestRunner';
import ThankYou from './ThankYou';
import CandidateProfile from './Profile';
import { initials } from '../staff/TopBar';
import '../staff/staff.css';
import './candidate.css';

/** Where a signed-in candidate belongs, based on the server's view of their attempt. */
export function nextStep(a: CandidateAttempt): string {
  if (!a.instructionsAccepted) return '/candidate/instructions';
  const open = a.sections.find((s) => s.state === 'InProgress');
  if (open) return `/candidate/test/${open.attemptSectionId}`;
  if (a.sections.every((s) => s.state === 'Completed')) return '/candidate/done';
  return '/candidate/sections';
}

export function CandidateShell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="cand-shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <MockBanner />
      <header className="cand-header">
        <div className="brand"><BrandLogo caption="Candidate assessment" fallback={<><span className="brand-mark" aria-hidden="true">CA</span> Candidate Assessment</>} /></div>
        <span className="spacer" />
        <ThemeToggle />
        {right}
      </header>
      <main id="main" className="cand-main">{children}</main>
    </div>
  );
}

/** Header actions for a signed-in candidate: their profile (hidden on the profile itself) and sign out. */
export function SignOutButton({ name }: { name?: string }) {
  const navigate = useNavigate();
  const onProfile = useLocation().pathname.endsWith('/profile');
  const label = name ? `My profile: ${name}` : 'My profile';
  const letters = name ? initials(name) : null;
  const avatar = letters ?? (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" />
    </svg>
  );
  return (
    <>
      {onProfile
        ? <span className="topbar-avatar cand-avatar is-current" title={label} aria-label={label} role="img">{avatar}</span>
        : <Link to="/candidate/profile" className="topbar-avatar cand-avatar" title={label} aria-label={label}>{avatar}</Link>}
      <button type="button" className="topbar-btn cand-topbtn" title="Sign out" aria-label="Sign out"
        onClick={async () => { await candidateApi.signOut(); navigate('/candidate', { replace: true }); }}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" />
        </svg>
      </button>
    </>
  );
}

export default function CandidateApp() {
  return (
    <Routes>
      <Route index element={<SignIn />} />
      <Route path="profile" element={<CandidateProfile />} />
      <Route path="instructions" element={<Instructions />} />
      <Route path="sections" element={<SectionChoice />} />
      <Route path="test/:sectionId" element={<TestRunner />} />
      <Route path="done" element={<ThankYou />} />
      <Route path="*" element={<Navigate to="/candidate" replace />} />
    </Routes>
  );
}
