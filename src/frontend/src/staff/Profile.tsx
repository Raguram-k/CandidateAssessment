import { useState, type FormEvent } from 'react';
import { staffApi } from '../api';
import type { ProfileActivity } from '../api/types';
import { ErrorAlert, Loading, PageHeader, errorMessage, fmtDate, fmtDateTime, useLoad } from '../components/ui';
import { ChangePasswordDialog, ROLES } from './StaffAccounts';
import { useSession } from './StaffApp';

const ACTIONS: Record<string, string> = {
  Register: 'Registered a candidate',
  RegenerateCode: 'Issued a new access code',
  Repermit: 'Allowed a candidate to try again',
  AddFeedback: 'Added interview feedback',
  EditFeedback: 'Edited interview feedback',
  DeleteFeedback: 'Deleted interview feedback',
  CreateSet: 'Created a question set',
  CreateQuestion: 'Added a question',
  EditQuestion: 'Edited a question',
  ImportQuestions: 'Imported questions',
  CreateStaff: 'Created a staff account',
  UpdateStaff: 'Updated a staff account',
  DeactivateStaff: 'Deactivated a staff account',
  ResetPassword: 'Reset a staff member’s password',
  ChangeOwnPassword: 'Changed your password',
  UpdateOwnProfile: 'Updated your profile',
};
/** Known actions read as sentences; anything else is split from CamelCase ("BlockAttempt" → "Block attempt"). */
function describe(a: ProfileActivity) {
  if (ACTIONS[a.action]) return ACTIONS[a.action];
  const words = a.action.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The signed-in staff member's own account. Anyone signed in can open it; roles stay with super admins. */
export default function Profile() {
  const { user, setUser } = useSession();
  const { data, error, reload, setData } = useLoad(() => staffApi.getProfile(), []);
  const [name, setName] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const displayName = name ?? data.displayName;
  const changed = displayName.trim() !== data.displayName;
  const valid = displayName.trim().length > 0 && displayName.trim().length <= 100;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!changed || !valid) return;
    setSaving(true); setSaveError(undefined); setSaved(false);
    try {
      const p = await staffApi.updateProfile(displayName.trim());
      setData(p);
      setName(undefined);
      if (user) setUser({ ...user, displayName: p.displayName });
      setSaved(true);
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="My profile" subtitle="Your account details, sign-in history and recent activity." />

      <div className="profile-grid">
        <div className="stack">
          <section className="card card-pad profile-head">
            <div className="profile-avatar" aria-hidden="true">{data.displayName.slice(0, 1).toUpperCase()}</div>
            <div className="profile-id">
              <h2>{data.displayName}</h2>
              <div className="muted mono small">{data.username}</div>
              <div className="row profile-roles">
                {data.roles.map((r) => (
                  <span key={r} className={`badge ${r === 'SuperAdmin' ? 'badge-accent' : ''}`}>{ROLES.find((x) => x.role === r)?.label ?? r}</span>
                ))}
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="details-h">
            <div className="card-header"><h3 id="details-h">Account details</h3></div>
            <form className="card-body" onSubmit={save} noValidate>
              {saveError && <div className="alert alert-error" role="alert">{saveError}</div>}
              {saved && !changed && <div className="alert alert-ok" role="status">Your display name was saved.</div>}
              <div className="field">
                <label htmlFor="pf-name">Display name</label>
                <input id="pf-name" className="input" value={displayName} maxLength={100} autoComplete="name"
                  aria-invalid={!valid} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
                <span className="hint">Shown in the sidebar, on interview feedback and in the audit log.</span>
              </div>
              <div className="field">
                <span className="label">Username</span>
                <span className="mono">{data.username}</span>
                <span className="hint">Used to sign in. It can’t be changed.</span>
              </div>
              <div className="row">
                <button className="btn btn-primary" disabled={!changed || !valid || saving}>{saving ? 'Saving…' : 'Save changes'}</button>
                {changed && <button type="button" className="btn btn-ghost" onClick={() => setName(undefined)}>Cancel</button>}
              </div>
            </form>
          </section>

          <section className="card" aria-labelledby="roles-h">
            <div className="card-header"><h3 id="roles-h">What you can do</h3></div>
            <ul className="card-body profile-role-list">
              {ROLES.filter((r) => data.roles.includes(r.role)).map((r) => (
                <li key={r.role}><b>{r.label}</b><span className="muted">{r.help}</span></li>
              ))}
            </ul>
            <p className="card-body small muted profile-note">To change your roles, ask a super admin.</p>
          </section>
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="security-h">
            <div className="card-header"><h3 id="security-h">Sign-in and security</h3></div>
            <div className="card-body">
              <dl className="kv">
                <dt>This sign-in</dt><dd>{fmtDateTime(data.lastSignInAt ?? undefined)}</dd>
                <dt>Previous sign-in</dt><dd>{data.previousSignInAt ? fmtDateTime(data.previousSignInAt) : 'None before this one'}</dd>
                <dt>Password changed</dt><dd>{data.passwordChangedAt ? fmtDateTime(data.passwordChangedAt) : 'Not since the account was created'}</dd>
                <dt>Account created</dt><dd>{fmtDate(data.createdAt)}</dd>
              </dl>
              <p className="small muted profile-note">If the previous sign-in wasn’t you, change your password and tell a super admin.</p>
              <button className="btn" onClick={() => setChangingPassword(true)}>Change password</button>
            </div>
          </section>

          <section className="card" aria-labelledby="activity-h">
            <div className="card-header"><h3 id="activity-h">Your recent activity</h3></div>
            {data.recentActivity.length === 0 ? (
              <div className="empty">Nothing yet. Changes you make in the portal will show here.</div>
            ) : (
              <ul className="card-body timeline profile-activity">
                {data.recentActivity.map((a, i) => (
                  <li key={i}><span className="muted nowrap">{fmtDateTime(a.at)}</span><span>{describe(a)}</span></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {changingPassword && <ChangePasswordDialog onClose={() => { setChangingPassword(false); void reload(); }} />}
    </>
  );
}
