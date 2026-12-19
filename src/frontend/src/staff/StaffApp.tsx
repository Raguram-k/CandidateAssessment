// Staff portal: candidates, question bank, results, feedback, reports, audit.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { staffApi } from '../api';
import type { StaffRole, StaffUser } from '../api/types';
import { Loading, MockBanner } from '../components/ui';
import StaffSignIn from './StaffSignIn';
import Dashboard from './Dashboard';
import Candidates from './Candidates';
import AttemptDetailPage from './AttemptDetail';
import QuestionBank from './QuestionBank';
import SetDetail from './SetDetail';
import ImportQuestions from './ImportQuestions';
import Results from './Results';
import AuditLog from './AuditLog';
import StaffAccounts, { ChangePasswordDialog } from './StaffAccounts';
import './staff.css';

interface Session { user: StaffUser | null; setUser: (u: StaffUser | null) => void }
const SessionContext = createContext<Session>({ user: null, setUser: () => undefined });
export const useStaff = () => useContext(SessionContext).user!;
export const useSession = () => useContext(SessionContext);

/** True if the user holds any of the roles. Super admins can do everything (see design doc, Users and roles). */
export const hasRole = (user: StaffUser | null, ...roles: StaffRole[]) =>
  !!user && (user.roles.includes('SuperAdmin') || user.roles.some((r) => roles.includes(r)));

const NAV: { to: string; label: string; icon: string; roles: StaffRole[] }[] = [
  { to: '/staff/dashboard', label: 'Dashboard', icon: '▦', roles: ['Admin'] },
  { to: '/staff/candidates', label: 'Candidates', icon: '👤', roles: ['Admin', 'Interviewer'] },
  { to: '/staff/results', label: 'Results report', icon: '☰', roles: ['Admin'] },
  { to: '/staff/questions', label: 'Question bank', icon: '?', roles: ['QuestionAuthor'] },
  { to: '/staff/accounts', label: 'Staff accounts', icon: '⚙', roles: ['SuperAdmin'] },
  { to: '/staff/audit', label: 'Audit log', icon: '🛡', roles: ['SuperAdmin'] },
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
  const [changingPassword, setChangingPassword] = useState(false);
  if (!user) return <Navigate to="/staff/sign-in" replace />;
  return (
    <div className="staff-shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="staff-sidebar">
        <div className="staff-brand"><span className="brand-mark" aria-hidden="true">CA</span><span>Assessment<br /><small>Staff portal</small></span></div>
        <nav aria-label="Main">
          {NAV.filter((n) => hasRole(user, ...n.roles)).map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="staff-user">
          <div className="avatar" aria-hidden="true">{user.displayName.slice(0, 1)}</div>
          <div className="staff-user-text">
            <div className="staff-user-name">{user.displayName}</div>
            <div className="staff-user-role">{user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</div>
            <button className="link-btn staff-pw-link" onClick={() => setChangingPassword(true)}>Change password</button>
          </div>
          <button className="btn btn-ghost btn-sm" title="Sign out" onClick={async () => { await staffApi.signOut(); setUser(null); navigate('/staff/sign-in'); }}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="staff-content">
        <MockBanner />
        <main id="main" className="staff-main"><Outlet /></main>
      </div>
      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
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
          <Route path="attempts/:attemptId" element={<RequireRole roles={['Admin', 'Interviewer']}><AttemptDetailPage /></RequireRole>} />
          <Route path="results" element={<RequireRole roles={['Admin']}><Results /></RequireRole>} />
          <Route path="questions" element={<RequireRole roles={['QuestionAuthor']}><QuestionBank /></RequireRole>} />
          <Route path="questions/import" element={<RequireRole roles={['QuestionAuthor']}><ImportQuestions /></RequireRole>} />
          <Route path="questions/sets/:setId" element={<RequireRole roles={['QuestionAuthor']}><SetDetail /></RequireRole>} />
          <Route path="accounts" element={<RequireRole roles={['SuperAdmin']}><StaffAccounts /></RequireRole>} />
          <Route path="audit" element={<RequireRole roles={['SuperAdmin']}><AuditLog /></RequireRole>} />
          <Route path="*" element={<Navigate to="/staff" replace />} />
        </Route>
      </Routes>
    </SessionContext.Provider>
  );
}
