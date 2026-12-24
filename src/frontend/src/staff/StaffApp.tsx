// Staff portal: candidates, question bank, results, feedback, reports, audit.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { staffApi } from '../api';
import type { StaffRole, StaffUser } from '../api/types';
import { Loading, MockBanner } from '../components/ui';
import { BrandBadge, DEFAULT_BRAND_NAME, useBrandName } from '../components/brand';
import TopBar from './TopBar';
import { AuditLogIcon, CandidatesIcon, DashboardIcon, QuestionBankIcon, ResultsIcon, StaffAccountsIcon } from '../components/icons';
import StaffSignIn from './StaffSignIn';
import Dashboard from './Dashboard';
import Candidates from './Candidates';
import AttemptDetailPage from './AttemptDetail';
import QuestionBank from './QuestionBank';
import SetDetail from './SetDetail';
import ImportQuestions from './ImportQuestions';
import Results from './Results';
import AuditLog from './AuditLog';
import StaffAccounts from './StaffAccounts';
import Profile from './Profile';
import CandidateProfilePage from './CandidateProfile';
import './staff.css';

interface Session { user: StaffUser | null; setUser: (u: StaffUser | null) => void }
const SessionContext = createContext<Session>({ user: null, setUser: () => undefined });
export const useStaff = () => useContext(SessionContext).user!;
export const useSession = () => useContext(SessionContext);

/** True if the user holds any of the roles. Super admins can do everything (see design doc, Users and roles). */
export const hasRole = (user: StaffUser | null, ...roles: StaffRole[]) =>
  !!user && (user.roles.includes('SuperAdmin') || user.roles.some((r) => roles.includes(r)));

const NAV: { to: string; label: string; icon: ReactNode; roles: StaffRole[] }[] = [
  { to: '/staff/dashboard', label: 'Dashboard', icon: <DashboardIcon />, roles: ['Admin'] },
  { to: '/staff/candidates', label: 'Candidates', icon: <CandidatesIcon />, roles: ['Admin', 'Interviewer'] },
  { to: '/staff/results', label: 'Results report', icon: <ResultsIcon />, roles: ['Admin'] },
  { to: '/staff/questions', label: 'Question bank', icon: <QuestionBankIcon />, roles: ['QuestionAuthor'] },
  { to: '/staff/accounts', label: 'Staff accounts', icon: <StaffAccountsIcon />, roles: ['SuperAdmin'] },
  { to: '/staff/audit', label: 'Audit log', icon: <AuditLogIcon />, roles: ['SuperAdmin'] },
];

const ROLE_LABEL: Record<StaffRole, string> = { SuperAdmin: 'Super admin', Admin: 'Admin', QuestionAuthor: 'Question author', Interviewer: 'Interviewer' };

function homeFor(user: StaffUser) {
  return NAV.find((n) => hasRole(user, ...n.roles))?.to ?? '/staff/candidates';
}

function RequireRole({ roles, children }: { roles: StaffRole[]; children: ReactNode }) {
  const user = useStaff();
  if (!hasRole(user, ...roles)) {
    return <div className="card card-pad"><h1>Not available</h1><p className="muted">Your role doesn’t give access to this page.</p></div>;
  }
  return <>{children}</>;
}

function Layout() {
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const brandName = useBrandName();
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState({ top: 0, height: 0, ready: false });
  // The white highlight glides to the selected menu item.
  useLayoutEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('.nav-item.active');
    setPill((p) => (el ? { ...p, top: el.offsetTop, height: el.offsetHeight } : { ...p, height: 0 }));
  }, [location.pathname]);
  // Turn the glide on only after the first placement, so the page doesn't open with a slide.
  useEffect(() => { const f = requestAnimationFrame(() => setPill((p) => ({ ...p, ready: true }))); return () => cancelAnimationFrame(f); }, []);
  if (!user) return <Navigate to="/staff/sign-in" replace />;
  const visible = NAV.filter((n) => hasRole(user, ...n.roles));
  const signOut = async () => { await staffApi.signOut(); setUser(null); navigate('/staff/sign-in'); };
  return (
    <div className="staff-shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="staff-sidebar">
        <div className="side-brand">
          <BrandBadge />
          <div className="side-brand-text">
            <span className="side-brand-name">{brandName ?? DEFAULT_BRAND_NAME}</span>
            <span className="side-brand-user">Signed in as <b>{user.displayName}</b></span>
          </div>
        </div>
        <nav aria-label="Main" ref={navRef}>
          <span className={`nav-indicator${pill.ready ? ' ready' : ''}`} aria-hidden="true"
            style={{ transform: `translateY(${pill.top}px)`, height: pill.height, opacity: pill.height ? 1 : 0 }} />
          {visible.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>{n.label}
            </NavLink>
          ))}
        </nav>
        <p className="side-foot">Staff portal · {user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</p>
      </aside>
      <div className="staff-content">
        <MockBanner />
        <TopBar user={user} onSignOut={signOut} />
        <main id="main" className="staff-main"><Outlet /></main>
      </div>
    </div>
  );
}

export default function StaffApp() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [checked, setChecked] = useState(false);
  const location = useLocation();

  useEffect(() => {
    staffApi.me().then(setUser, () => setUser(null)).finally(() => setChecked(true));
  }, []);

  if (!checked) return <Loading />;
  return (
    <SessionContext.Provider value={{ user, setUser }}>
      <Routes>
        <Route path="sign-in" element={user ? <Navigate to={(location.state as { from?: string })?.from ?? homeFor(user)} replace /> : <StaffSignIn />} />
        <Route element={<Layout />}>
          <Route index element={user ? <Navigate to={homeFor(user)} replace /> : <Navigate to="/staff/sign-in" replace />} />
          <Route path="dashboard" element={<RequireRole roles={['Admin']}><Dashboard /></RequireRole>} />
          <Route path="candidates" element={<RequireRole roles={['Admin', 'Interviewer']}><Candidates /></RequireRole>} />
          <Route path="candidates/:candidateId" element={<RequireRole roles={['Admin', 'Interviewer']}><CandidateProfilePage /></RequireRole>} />
          <Route path="attempts/:attemptId" element={<RequireRole roles={['Admin', 'Interviewer']}><AttemptDetailPage /></RequireRole>} />
          <Route path="results" element={<RequireRole roles={['Admin']}><Results /></RequireRole>} />
          <Route path="questions" element={<RequireRole roles={['QuestionAuthor']}><QuestionBank /></RequireRole>} />
          <Route path="questions/import" element={<RequireRole roles={['QuestionAuthor']}><ImportQuestions /></RequireRole>} />
          <Route path="questions/sets/:setId" element={<RequireRole roles={['QuestionAuthor']}><SetDetail /></RequireRole>} />
          <Route path="accounts" element={<RequireRole roles={['SuperAdmin']}><StaffAccounts /></RequireRole>} />
          <Route path="profile" element={<Profile />} />
          <Route path="audit" element={<RequireRole roles={['SuperAdmin']}><AuditLog /></RequireRole>} />
          <Route path="*" element={<Navigate to="/staff" replace />} />
        </Route>
      </Routes>
    </SessionContext.Provider>
  );
}
