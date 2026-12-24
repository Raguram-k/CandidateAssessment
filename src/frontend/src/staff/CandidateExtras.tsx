import { useRef, useState, type DragEvent } from 'react';
import type { ReferralSource } from '../api/types';

/** Referral modes in the order the dropdown shows them. Mirrors the server's ReferralSource enum. */
export const REFERRALS: { value: ReferralSource; label: string; by: string; placeholder: string }[] = [
  { value: 'EmployeeReferral', label: 'Employee referral', by: 'Employee name', placeholder: 'Who referred the candidate' },
  { value: 'JobPortal', label: 'Job portal', by: 'Portal name', placeholder: 'e.g. Naukri, Indeed' },
  { value: 'CompanyWebsite', label: 'Company website', by: 'Details', placeholder: 'e.g. careers page posting' },
  { value: 'LinkedIn', label: 'LinkedIn', by: 'Details', placeholder: 'e.g. job post, recruiter message' },
  { value: 'CampusDrive', label: 'Campus drive', by: 'College name', placeholder: 'Which college' },
  { value: 'Consultancy', label: 'Consultancy', by: 'Consultancy name', placeholder: 'Agency that sent the candidate' },
  { value: 'WalkIn', label: 'Walk-in', by: 'Details', placeholder: 'e.g. walk-in drive date' },
  { value: 'Other', label: 'Other', by: 'Details', placeholder: 'How did they hear about us' },
];

export const referralLabel = (r: ReferralSource | null | undefined) => REFERRALS.find((x) => x.value === r)?.label;
export const referredByLabel = (r: ReferralSource | null | undefined) => REFERRALS.find((x) => x.value === r)?.by ?? 'Details';

export const CV_MAX_BYTES = 5 * 1024 * 1024;
export const CV_ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Quick check before sending: the server checks the file's real contents again. */
export function cvProblem(file: File): string | undefined {
  if (!/\.(pdf|docx?)$/i.test(file.name)) return 'Choose a PDF or Word file (.pdf, .doc or .docx).';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > CV_MAX_BYTES) return `That file is ${fmtBytes(file.size)}. The CV must be 5 MB or smaller.`;
  return undefined;
}

/** Referral mode dropdown plus the "referred by" box, whose label follows the chosen mode. */
export function ReferralFields({ idPrefix, referral, referredBy, onReferral, onReferredBy }: {
  idPrefix: string; referral: ReferralSource | ''; referredBy: string;
  onReferral: (r: ReferralSource | '') => void; onReferredBy: (v: string) => void;
}) {
  const opt = REFERRALS.find((x) => x.value === referral);
  return (
    <div className="field-row">
      <div className="field">
        <label htmlFor={`${idPrefix}-referral`}>Referral mode <span className="muted">(optional)</span></label>
        <select id={`${idPrefix}-referral`} className="input" value={referral} onChange={(e) => onReferral(e.target.value as ReferralSource | '')}>
          <option value="">Not specified</option>
          {REFERRALS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-referred-by`}>{opt?.by ?? 'Referred by'} <span className="muted">(optional)</span></label>
        <input id={`${idPrefix}-referred-by`} className="input" value={referredBy} maxLength={100} disabled={!referral}
          placeholder={opt ? opt.placeholder : 'Choose a referral mode first'} onChange={(e) => onReferredBy(e.target.value)} autoComplete="off" />
      </div>
    </div>
  );
}

/** A drop zone for one CV file. Shows the chosen file with a button to take it off again. */
export function CvPicker({ id, file, onChange, label = 'CV' }: {
  id: string; file: File | undefined; onChange: (f: File | undefined) => void; label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const [over, setOver] = useState(false);

  function pick(f: File | undefined) {
    if (input.current) input.current.value = '';
    if (!f) return;
    const p = cvProblem(f);
    setProblem(p);
    onChange(p ? undefined : f);
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files[0]);
  }

  return (
    <div className="field">
      <span className="label" id={`${id}-label`}>{label} <span className="muted">(optional)</span></span>
      {file ? (
        <div className="cv-chosen">
          <FileIcon />
          <div className="cv-chosen-text">
            <b title={file.name}>{file.name}</b>
            <span className="small muted">{fmtBytes(file.size)}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => { onChange(undefined); setProblem(undefined); }} aria-label={`Remove ${file.name}`}>Remove</button>
        </div>
      ) : (
        <label htmlFor={id} className={`cv-drop${over ? ' over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <UploadIcon />
          <span><b>Choose a file</b> or drag it here</span>
          <span className="small muted">PDF, DOC or DOCX · up to 5 MB</span>
        </label>
      )}
      <input ref={input} id={id} type="file" accept={CV_ACCEPT} className="sr-only" aria-labelledby={`${id}-label`}
        aria-describedby={problem ? `${id}-error` : undefined} onChange={(e) => pick(e.target.files?.[0])} />
      {problem && <span id={`${id}-error`} className="error" role="alert">{problem}</span>}
    </div>
  );
}

export function FileIcon() {
  return (
    <svg className="cv-file-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M5 16v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}
