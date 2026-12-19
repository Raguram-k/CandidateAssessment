import { useState, type FormEvent } from 'react';
import { staffApi } from '../api';
import type { StaffAccount, StaffRole } from '../api/types';
import { ErrorAlert, Loading, Modal, PageHeader, errorMessage, fmtDate, useLoad } from '../components/ui';
import { useStaff } from './StaffApp';

export const ROLES: { role: StaffRole; label: string; help: string }[] = [
  { role: 'SuperAdmin', label: 'Super admin', help: 'Everything, plus staff accounts and the audit log' },
  { role: 'Admin', label: 'Admin (HR)', help: 'Candidates, access codes, results and reports' },
  { role: 'QuestionAuthor', label: 'Question author', help: 'Question sets, questions and imports' },
  { role: 'Interviewer', label: 'Interviewer', help: 'Results, answers and round feedback' },
];
const roleLabel = (r: StaffRole) => ROLES.find((x) => x.role === r)?.label ?? r;

/** Users and roles (design doc): super admins manage staff accounts. One person can hold several roles. */
export default function StaffAccounts() {
  const me = useStaff();
  const { data, error, reload } = useLoad(() => staffApi.listStaff(), []);
  const [dialog, setDialog] = useState<{ kind: 'create' } | { kind: 'edit' | 'reset'; account: StaffAccount }>();

  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader
        title="Staff accounts"
        subtitle="Who can sign in to the staff portal and what each person can do."
        actions={<button className="btn btn-primary" onClick={() => setDialog({ kind: 'create' })}>+ Add account</button>}
      />
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Username</th><th>Roles</th><th>Status</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.id}>
                <td><b>{a.displayName}</b>{a.username === me.username && <span className="muted small"> (you)</span>}</td>
                <td className="mono">{a.username}</td>
                <td><div className="row" style={{ gap: 4 }}>{a.roles.map((r) => <span key={r} className={`badge ${r === 'SuperAdmin' ? 'badge-accent' : ''}`}>{roleLabel(r)}</span>)}</div></td>
                <td>
                  {!a.isActive ? <span className="badge">Deactivated</span>
                    : a.isLocked ? <span className="badge badge-warn" title="Too many failed sign-ins">Locked</span>
                    : <span className="badge badge-ok">Active</span>}
                </td>
                <td className="nowrap">{fmtDate(a.createdAt)}</td>
                <td className="num nowrap">
                  <button className="btn btn-sm" onClick={() => setDialog({ kind: 'edit', account: a })}>Edit</button>{' '}
                  <button className="btn btn-sm" onClick={() => setDialog({ kind: 'reset', account: a })}>Reset password</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        Accounts are never deleted, so the audit log keeps its history. Deactivate an account to stop someone signing in.
      </p>

      {dialog?.kind === 'create' && <AccountDialog onClose={() => setDialog(undefined)} onDone={reload} />}
      {dialog?.kind === 'edit' && <AccountDialog account={dialog.account} isMe={dialog.account.username === me.username} onClose={() => setDialog(undefined)} onDone={reload} />}
      {dialog?.kind === 'reset' && <ResetDialog account={dialog.account} onClose={() => setDialog(undefined)} onDone={reload} />}
    </>
  );
}

function AccountDialog({ account, isMe, onClose, onDone }: { account?: StaffAccount; isMe?: boolean; onClose: () => void; onDone: () => void }) {
  const [username, setUsername] = useState(account?.username ?? '');
  const [displayName, setDisplayName] = useState(account?.displayName ?? '');
  const [roles, setRoles] = useState<StaffRole[]>(account?.roles ?? []);
  const [isActive, setIsActive] = useState(account?.isActive ?? true);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const editing = !!account;
  const toggle = (r: StaffRole) => setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]);
  const valid = displayName.trim() && roles.length && confirm && (editing || (username.trim() && password.length >= 12));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (editing) await staffApi.updateStaff(account.id, { displayName, roles, isActive, confirmPassword: confirm });
      else await staffApi.createStaff({ username: username.trim(), displayName, roles, password, confirmPassword: confirm });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? `Edit ${account.displayName}` : 'Add a staff account'} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="acct-form" disabled={busy || !valid}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create account'}</button>
      </>}>
      <form id="acct-form" onSubmit={submit} noValidate>
        <ErrorAlert message={error} />
        {!editing && (
          <div className="field">
            <label htmlFor="ac-user">Username</label>
            <input id="ac-user" className="input mono" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} />
            <span className="hint">Letters, numbers, dot, dash or underscore. It can’t be changed later.</span>
          </div>
        )}
        <div className="field">
          <label htmlFor="ac-name">Display name</label>
          <input id="ac-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend className="label">Roles</legend>
          {ROLES.map((r) => (
            <label key={r.role} className="checkbox" style={{ marginBottom: 6 }}>
              <input type="checkbox" checked={roles.includes(r.role)} onChange={() => toggle(r.role)}
                disabled={isMe && r.role === 'SuperAdmin'} />
              <span><b>{r.label}</b> <span className="muted small">· {r.help}</span></span>
            </label>
          ))}
        </fieldset>
        {editing && !isMe && (
          <label className="checkbox" style={{ marginBottom: 14 }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>Account is active <span className="muted small">· untick to stop this person signing in</span></span>
          </label>
        )}
        {!editing && (
          <div className="field">
            <label htmlFor="ac-pw">Temporary password</label>
            <input id="ac-pw" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <span className="hint">At least 12 characters. Ask the person to change it after signing in.</span>
          </div>
        )}
        <div className="field">
          <label htmlFor="ac-confirm">Your password</label>
          <input id="ac-confirm" className="input" type="password" autoComplete="current-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <span className="hint">Re-enter your own password to confirm.</span>
        </div>
      </form>
    </Modal>
  );
}

function ResetDialog({ account, onClose, onDone }: { account: StaffAccount; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try { await staffApi.resetStaffPassword(account.id, password, confirm); setDone(true); onDone(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={`Reset password for ${account.displayName}`} onClose={onClose}
      footer={done ? <button className="btn btn-primary" onClick={onClose}>Done</button> : <>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="reset-form" disabled={busy || password.length < 12 || !confirm}>{busy ? 'Saving…' : 'Set new password'}</button>
      </>}>
      {done ? <div className="alert alert-ok" style={{ margin: 0 }}>The password was changed and any sign-in lock was cleared. Give the new password to {account.displayName} and ask them to change it.</div> : (
        <form id="reset-form" onSubmit={submit} noValidate>
          <ErrorAlert message={error} />
          <div className="field">
            <label htmlFor="rs-pw">New password</label>
            <input id="rs-pw" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <span className="hint">At least 12 characters.</span>
          </div>
          <div className="field">
            <label htmlFor="rs-confirm">Your password</label>
            <input id="rs-confirm" className="input" type="password" autoComplete="current-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Any staff member can change their own password. */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const mismatch = repeat.length > 0 && repeat !== next;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try { await staffApi.changeOwnPassword(current, next); setDone(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Change your password" onClose={onClose}
      footer={done ? <button className="btn btn-primary" onClick={onClose}>Done</button> : <>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="own-pw" disabled={busy || !current || next.length < 12 || next !== repeat}>{busy ? 'Saving…' : 'Change password'}</button>
      </>}>
      {done ? <div className="alert alert-ok" style={{ margin: 0 }}>Your password has been changed.</div> : (
        <form id="own-pw" onSubmit={submit} noValidate>
          <ErrorAlert message={error} />
          <div className="field">
            <label htmlFor="op-cur">Current password</label>
            <input id="op-cur" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="op-new">New password</label>
            <input id="op-new" className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <span className="hint">At least 12 characters, and not containing your username.</span>
          </div>
          <div className="field">
            <label htmlFor="op-rep">New password again</label>
            <input id="op-rep" className="input" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} aria-invalid={mismatch} />
            {mismatch && <span className="error">The two new passwords are different.</span>}
          </div>
        </form>
      )}
    </Modal>
  );
}
