import { useEffect, useState, type FormEvent } from 'react';
import { staffApi } from '../api';
import { ErrorAlert, Modal, errorMessage } from '../components/ui';

export interface CandidateDetails { id: number; name: string; phone: string; email?: string | null }

/** Admins correct a candidate's name, mobile or email. Same rules as registering; the change is audited. */
export function EditCandidateDialog({ candidate, onClose, onSaved }: {
  candidate: CandidateDetails; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState(candidate.name);
  const [phone, setPhone] = useState(candidate.phone);
  const [email, setEmail] = useState(candidate.email ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => setError(undefined), [name, phone, email]); // an old error no longer applies once a field changes

  const phoneError = phone.length === 10 && !/^[6-9]/.test(phone) ? 'Must start with 6, 7, 8 or 9.' : undefined;
  const phoneChanged = phone !== candidate.phone;
  const changed = name.trim() !== candidate.name || phoneChanged || email.trim() !== (candidate.email ?? '');
  const valid = name.trim().length > 0 && name.trim().length <= 100 && phone.length === 10 && !phoneError;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!changed || !valid) return;
    setBusy(true);
    setError(undefined);
    try {
      await staffApi.updateCandidate(candidate.id, { name: name.trim(), phone, email: email.trim() || undefined });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit candidate details" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="edit-candidate-form" disabled={busy || !changed || !valid}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </>}>
      <form id="edit-candidate-form" onSubmit={submit} noValidate>
        <ErrorAlert message={error} />
        <div className="field">
          <label htmlFor="ec-name">Full name</label>
          <input id="ec-name" className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="ec-phone">Mobile number</label>
          <input id="ec-phone" className="input" inputMode="numeric" maxLength={10} value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={!!phoneError} aria-describedby="ec-phone-hint" />
          <span id="ec-phone-hint" className={phoneError ? 'error' : 'hint'}>{phoneError ?? '10 digits, starting with 6–9.'}</span>
        </div>
        {phoneChanged && !phoneError && phone.length === 10 && (
          <div className="alert alert-warn" role="status">
            The candidate signs in with their mobile number. From now on they must use <b className="mono">{phone}</b>; their access code stays the same.
          </div>
        )}
        <div className="field">
          <label htmlFor="ec-email">Email <span className="muted">(optional)</span></label>
          <input id="ec-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <p className="small muted">The change is recorded in the audit log.</p>
      </form>
    </Modal>
  );
}
