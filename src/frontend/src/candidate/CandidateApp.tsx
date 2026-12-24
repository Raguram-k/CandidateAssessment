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
export function SignOutButton() {
  const navigate = useNavigate();
  const onProfile = useLocation().pathname.endsWith('/profile');
  return (
    <>
      {!onProfile && <Link to="/candidate/profile" className="btn btn-ghost btn-sm">My profile</Link>}
      <button className="btn btn-ghost btn-sm" onClick={async () => { await candidateApi.signOut(); navigate('/candidate', { replace: true }); }}>
        Sign out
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
