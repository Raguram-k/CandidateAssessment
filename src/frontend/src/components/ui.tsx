import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { AttemptStatus, FeedbackOutcome } from '../api/types';
import { usingMocks } from '../api';

// ---------------------------------------------------------------- formatting

const dtf = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const df = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
const tf = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const fmtDateTime = (iso?: string) => (iso ? dtf.format(new Date(iso)) : '—');
export const fmtDate = (iso?: string) => (iso ? df.format(new Date(iso)) : '—');
export const fmtTime = (iso?: string) => (iso ? tf.format(new Date(iso)) : '—');
export function fmtDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export const maskPhone = (p: string) => `${p.slice(0, 2)}******${p.slice(-2)}`;
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

// ---------------------------------------------------------------- data loading

/** Loads data on mount and whenever deps change. Returns reload() for after a change. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    setError(undefined);
    try {
      const d = await run();
      if (n === seq.current) setData(d);
    } catch (e) {
      if (n === seq.current) setError(errorMessage(e));
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [run]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

// ---------------------------------------------------------------- small pieces

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="row" role="status"><div className="spinner" aria-hidden="true" /><span className="muted">{label}…</span></div>;
}

export function Loading() {
  return <div style={{ padding: 32, display: 'grid', placeItems: 'center' }}><Spinner /></div>;
}

export function ErrorAlert({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div className="alert alert-error row" role="alert">
      <span>{message}</span>
      {onRetry && <><span className="spacer" /><button className="btn btn-sm" onClick={onRetry}>Try again</button></>}
    </div>
  );
}

const STATUS_STYLE: Record<AttemptStatus, [string, string]> = {
  Invited: ['badge-info', 'Invited'],
  InProgress: ['badge-accent', 'In progress'],
  Completed: ['badge-ok', 'Completed'],
  Blocked: ['badge-warn', 'Blocked'],
  Expired: ['', 'Expired'],
  Malpractice: ['badge-danger', 'Malpractice'],
};
export const statusLabel = (s: AttemptStatus) => STATUS_STYLE[s][1];
export function StatusBadge({ status }: { status: AttemptStatus }) {
  const [cls, label] = STATUS_STYLE[status];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function OutcomeBadge({ outcome }: { outcome: FeedbackOutcome | null }) {
  if (!outcome) return <span className="muted">—</span>;
  const cls = outcome === 'Proceed' ? 'badge-ok' : outcome === 'Hold' ? 'badge-warn' : 'badge-danger';
  return <span className={`badge ${cls}`}>{outcome}</span>;
}

export function FlagBadge() {
  return <span className="badge badge-danger" title="Proctoring threshold exceeded">⚑ Flagged</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted" style={{ margin: '4px 0 0' }}>{subtitle}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

export function MockBanner() {
  if (!usingMocks) return null;
  return (
    <div className="mock-banner">
      Sample data: this screen runs in your browser without the backend.{' '}
      <button className="link-btn" onClick={() => { localStorage.removeItem('ca.mockdb'); location.reload(); }}>Reset sample data</button>
    </div>
  );
}

// ---------------------------------------------------------------- modal

export function Modal({ title, children, footer, onClose, wide }: {
  title: string; children: ReactNode; footer?: ReactNode; onClose: () => void; wide?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not(.modal-close)');
    (first ?? ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const items = ref.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!items.length) return;
        const a = items[0], z = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1} style={wide ? { width: 'min(760px, 100%)' } : undefined}>
        <div className="modal-header row">
          <span className="modal-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" />
            </svg>
          </span>
          <h2 id={id}>{title}</h2>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- question text

/** Renders question text, keeping line breaks and showing ``` fenced parts as code (FR-28). */
export function QuestionText({ text }: { text: string }) {
  const parts = text.split('```');
  return (
    <div className="question-text">
      {parts.map((p, i) =>
        i % 2 === 1
          ? <pre key={i} className="code-block"><code>{p.replace(/^\w*\n/, '').replace(/\n$/, '')}</code></pre>
          : <InlineCode key={i} text={p.replace(/^\n|\n$/g, '')} />)}
    </div>
  );
}

function InlineCode({ text }: { text: string }) {
  const bits = text.split('`');
  return <>{bits.map((b, i) => (i % 2 ? <code key={i} className="inline-code">{b}</code> : <span key={i}>{b}</span>))}</>;
}

// ---------------------------------------------------------------- one-time code display

export function IssuedCodePanel({ name, code, expiresAt }: { name: string; code: string; expiresAt: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="alert alert-warn" style={{ margin: 0 }}>
        This access code is shown only once. Give it to {name} now. It can’t be viewed again, only replaced.
      </div>
      <div className="code-display" aria-label={`Access code ${code.split('').join(' ')}`}>{code.match(/.{1,4}/g)?.join(' ')}</div>
      <div className="row">
        <span className="muted small">Expires {fmtDateTime(expiresAt)}</span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={() => { void navigator.clipboard?.writeText(code); setCopied(true); }}>
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
    </div>
  );
}
