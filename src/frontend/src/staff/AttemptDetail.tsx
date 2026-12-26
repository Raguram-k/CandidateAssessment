import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { staffApi } from '../api';
import type {
  AttemptDetail, AttemptStatus, Feedback, FeedbackOutcome, IssuedCode, ProctorEventType, SectionResult,
} from '../api/types';
import {
  ErrorAlert, FlagBadge, IssuedCodePanel, Loading, Modal, OutcomeBadge, PageHeader, QuestionText, StatusBadge,
  errorMessage, fmtDateTime, fmtDuration, fmtTime, statusLabel, useLoad,
} from '../components/ui';
import { hasRole, useStaff } from './StaffApp';
import { EditCandidateDialog } from './EditCandidateDialog';
import { BackButton } from './shared';
import { StatCard, IconCode, IconDatabase, IconPuzzle, IconTrophy } from './StatCard';

const EVENT_LABEL: Record<ProctorEventType, string> = {
  TabHidden: 'Left the tab', TabVisible: 'Returned to tab', WindowResized: 'Window resized',
  BackNavigation: 'Tried to go back', CopyPaste: 'Copy/paste tried', FullScreenExit: 'Left full screen',
  ScreenshotKey: 'Screenshot taken', FocusLost: 'Left the window',
};
const COUNTED: ProctorEventType[] = ['TabHidden', 'FocusLost', 'ScreenshotKey', 'BackNavigation', 'CopyPaste', 'FullScreenExit', 'WindowResized'];
const COUNT_SHORT: Partial<Record<ProctorEventType, string>> = {
  TabHidden: 'Left the tab', FocusLost: 'Left the window', ScreenshotKey: 'Screenshot', BackNavigation: 'Tried to go back', CopyPaste: 'Copy / paste', FullScreenExit: 'Left full screen', WindowResized: 'Window resized',
};
const CLOSE_REASON = { Finished: 'Finished by candidate', TimeUp: 'Time ran out', ClosedByAdmin: 'Closed by admin', Malpractice: 'Closed: malpractice' };

type Action = 'block' | 'unlock' | 'malpractice' | 'repermit' | 'code' | 'edit';

export default function AttemptDetailPage() {
  const { attemptId } = useParams();
  const id = Number(attemptId);
  const user = useStaff();
  const isAdmin = hasRole(user, 'Admin');
  const { data: a, error, loading, reload } = useLoad(() => staffApi.getAttempt(id), [id]);
  const [tab, setTab] = useState(0);
  const [candidateView, setCandidateView] = useState(false);
  const [action, setAction] = useState<Action>();
  const [editRound, setEditRound] = useState<{ round: 1 | 2 | 3; existing?: Feedback }>();
  const [deleteRound, setDeleteRound] = useState<Feedback>();
  const [reportError, setReportError] = useState<string>();

  useEffect(() => { setTab(0); }, [id]);

  if (error && !a) return <ErrorAlert message={error} onRetry={reload} />;
  if (loading && !a) return <Loading />;
  if (!a) return null;

  const section = a.sections[tab];
  const prevStatus = [...a.statusChanges].reverse().find((c) => c.to === 'Blocked')?.from ?? 'Invited';
  const canBlock = a.status === 'Invited' || a.status === 'InProgress';
  const canUnlock = a.status === 'Blocked';
  const canMalpractice = ['Invited', 'InProgress', 'Blocked'].includes(a.status);
  const latest = a.otherAttempts.every((o) => o.attemptNo < a.attemptNo);
  const canRepermit = latest && ['Completed', 'Expired', 'Malpractice'].includes(a.status);
  const canCode = ['Invited', 'InProgress', 'Blocked', 'Expired'].includes(a.status);

  async function report() {
    setReportError(undefined);
    try { await staffApi.downloadCandidateReport(a!.attemptId); } catch (e) { setReportError(errorMessage(e)); }
  }

  return (
    <>
      <BackButton to="/staff/candidates" label="Candidates" className="no-print" />
      <PageHeader
        title={<span className="row">{a.candidate.name} <StatusBadge status={a.status} /></span>}
        subtitle={`Attempt #${a.attemptNo} · registered ${fmtDateTime(a.createdAt)}${a.resumeCount ? ` · resumed ${a.resumeCount}×` : ''}`}
        actions={<div className="row no-print">
          {isAdmin && canCode && <button className="btn btn-soft" onClick={() => setAction('code')}>New access code</button>}
          {isAdmin && canBlock && <button className="btn btn-soft" onClick={() => setAction('block')}>Block</button>}
          {isAdmin && canUnlock && <button className="btn btn-soft" onClick={() => setAction('unlock')}>Unlock</button>}
          {isAdmin && canMalpractice && <button className="btn btn-danger btn-pill" onClick={() => setAction('malpractice')}>Mark malpractice</button>}
          {isAdmin && canRepermit && <button className="btn btn-primary btn-pill" onClick={() => setAction('repermit')}>Re-permit</button>}
          {isAdmin && <button className="btn btn-soft" onClick={report}>Candidate report</button>}
        </div>}
      />
      <ErrorAlert message={reportError} />

      <div className="detail-grid">
        <div className="stack">
          <SummaryTiles a={a} selected={Math.min(tab, a.sections.length - 1)} onOpen={(i) => {
            setTab(i);
            // Bring the answers into view; skip the scroll if they are already on screen.
            const el = document.getElementById('section-answers');
            if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) {
              el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
            }
          }} />
          <div className="card dash-card" id="section-answers" style={{ scrollMarginTop: 16 }}>
            {a.sections.length === 0 ? (
              <div className="empty">The candidate hasn’t started any section yet.</div>
            ) : (
              <>
                <div className="section-tabs no-print" role="tablist">
                  {a.sections.map((s, i) => (
                    <button key={s.attemptSectionId} role="tab" aria-selected={i === tab} className="section-tab" onClick={() => setTab(i)}>
                      {s.name}{s.flagged && <span aria-label="flagged" title="Flagged">⚑</span>}
                    </button>
                  ))}
                </div>
                {section && <SectionPanel s={section} candidateView={candidateView} setCandidateView={setCandidateView} />}
              </>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card dash-card">
            <div className="card-header"><h3>Candidate</h3><span className="row no-print">{isAdmin && <button className="btn btn-sm btn-soft" onClick={() => setAction('edit')}>Edit</button>}<Link to={`/staff/candidates/${a.candidate.id}`} className="btn btn-sm btn-soft">Full profile</Link></span></div>
            <dl className="card-body kv">
              <dt>Name</dt><dd>{a.candidate.name}</dd>
              <dt>Phone</dt><dd className="mono">{a.candidate.phone}</dd>
              <dt>Email</dt><dd>{a.candidate.email ?? <span className="muted">—</span>}</dd>
              <dt>Code expires</dt><dd>{fmtDateTime(a.codeExpiresAt)}</dd>
            </dl>
          </div>

          {a.sections.length > 0 && <ProctorCard sections={a.sections} selected={Math.min(tab, a.sections.length - 1)} onSelect={setTab} />}

          <div className="card dash-card">
            <div className="card-header"><h3>Interview feedback</h3></div>
            <div className="card-body">
              {([1, 2, 3] as const).map((round) => {
                const f = a.feedback.find((x) => x.round === round);
                const canAdd = !f && (round === 1 || a.feedback.some((x) => x.round === round - 1));
                return (
                  <div key={round} className="feedback-round">
                    <div className="row">
                      <b>Round {round}</b>
                      {f && <OutcomeBadge outcome={f.outcome} />}
                      <span className="spacer" />
                      {f?.canEdit && (() => {
                        const later = a.feedback.some((x) => x.round > round);
                        return (
                          <span className="fb-actions no-print">
                            <button type="button" className="icon-btn" onClick={() => setEditRound({ round, existing: f })}
                              title={`Edit round ${round} feedback`} aria-label={`Edit round ${round} feedback`}><IconPencil /></button>
                            <button type="button" className="icon-btn icon-btn-danger" onClick={() => setDeleteRound(f)} disabled={later}
                              title={later ? 'Delete the later rounds first' : `Delete round ${round} feedback`} aria-label={`Delete round ${round} feedback`}><IconTrash /></button>
                          </span>
                        );
                      })()}
                      {canAdd && <button className="btn btn-sm btn-soft no-print" onClick={() => setEditRound({ round })}>Add feedback</button>}
                    </div>
                    {f ? (
                      <>
                        <p style={{ margin: '6px 0 2px' }}>{f.comment}</p>
                        <div className="small muted">
                          {f.interviewerName}
                          {f.rating && <> · <span className="rating" aria-label={`${f.rating} of 5`}>{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</span></>}
                          {' · '}{fmtDateTime(f.updatedAt)}
                        </div>
                      </>
                    ) : <div className="small muted">{canAdd ? 'No feedback yet.' : `Waiting for round ${round - 1}.`}</div>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card dash-card">
            <div className="card-header"><h3>Status history</h3></div>
            <ul className="card-body history-list">
              {[...a.statusChanges].reverse().map((c, i) => (
                <li key={i}>
                  <div className="row"><StatusBadge status={c.to} /><span className="small muted">{fmtDateTime(c.changedAt)}</span></div>
                  <div className="small">{c.reason ?? (c.from ? `From ${statusLabel(c.from)}` : '')} <span className="muted">· {c.changedBy}</span></div>
                </li>
              ))}
            </ul>
          </div>

          {a.otherAttempts.length > 0 && (
            <div className="card dash-card no-print">
              <div className="card-header"><h3>Other attempts</h3></div>
              <ul className="card-body history-list">
                {a.otherAttempts.map((o) => (
                  <li key={o.attemptId} className="row">
                    <Link to={`/staff/attempts/${o.attemptId}`}>Attempt #{o.attemptNo}</Link>
                    <StatusBadge status={o.status} />
                    <span className="spacer" /><span className="small muted">{fmtDateTime(o.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {action && action !== 'code' && action !== 'edit' && (
        <ConfirmAction action={action} a={a} unlockTo={prevStatus as AttemptStatus} onClose={() => setAction(undefined)} onDone={reload} />
      )}
      {action === 'edit' && <EditCandidateDialog candidate={a.candidate} onClose={() => setAction(undefined)} onSaved={reload} />}
      {action === 'code' && <NewCodeDialog a={a} onClose={() => setAction(undefined)} onDone={reload} />}
      {editRound && (
        <FeedbackDialog attemptId={a.attemptId} round={editRound.round} existing={editRound.existing} defaultName={user.displayName}
          onClose={() => setEditRound(undefined)} onDone={reload} />
      )}
      {deleteRound && <DeleteFeedbackDialog attemptId={a.attemptId} feedback={deleteRound} onClose={() => setDeleteRound(undefined)} onDone={reload} />}
    </>
  );
}

function SummaryTiles({ a, selected, onOpen }: { a: AttemptDetail; selected: number; onOpen: (index: number) => void }) {
  const closed = a.sections.filter((s) => s.status === 'Closed');
  const total = closed.reduce((s, x) => s + (x.score ?? 0), 0);
  const max = closed.reduce((s, x) => s + x.maxScore, 0);
  const sections = [
    { code: 'TECH', name: 'Technical', tone: 'blue', icon: <IconCode /> },
    { code: 'SQL', name: 'SQL', tone: 'cyan', icon: <IconDatabase /> },
    { code: 'APT', name: 'Aptitude', tone: 'violet', icon: <IconPuzzle /> },
  ] as const;
  const outOf = (n: number) => <span className="kpi-out">/{n}</span>;
  return (
    <div className="dash-kpis attempt-kpis">
      {sections.map(({ code, name, tone, icon }) => {
        const idx = a.sections.findIndex((x) => x.code === code);
        const s = idx >= 0 ? a.sections[idx] : undefined;
        return (
          <StatCard key={code} tone={tone} icon={icon} label={`${name}${s?.languageName ? ` · ${s.languageName}` : ''}`}
            onClick={s ? () => onOpen(idx) : undefined} action={`Show ${name} answers`} selected={idx >= 0 && idx === selected}
            value={s?.status === 'Closed' ? <>{s.score}{outOf(s.maxScore)}</> : <span className="muted">—</span>}
            sub={!s ? 'Not started' : s.status === 'InProgress' ? 'In progress' : s.finishedAt ? fmtDuration((Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 1000) + ' taken' : '—'} />
        );
      })}
      <StatCard tone="green" icon={<IconTrophy />} label="Total"
        value={max ? <>{total}{outOf(max)}</> : <span className="muted">—</span>}
        sub={`${closed.length} of 3 sections closed`} />
    </div>
  );
}

/** FR-25: answers with the correct option; "candidate view" hides the correct answers. */
function SectionPanel({ s, candidateView, setCandidateView }: { s: SectionResult; candidateView: boolean; setCandidateView: (v: boolean) => void }) {
  const answered = s.answers.filter((x) => x.chosenOptionId !== null).length;
  return (
    <div>
      <div className="card-body" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="row">
          <h3 className="print-only">{s.name}</h3>
          <span className="badge">Set {s.setCode}</span>
          {s.languageName && <span className="badge">{s.languageName}</span>}
          {s.flagged && <FlagBadge />}
          <span className="small muted">
            Started {fmtDateTime(s.startedAt)}
            {s.finishedAt ? ` · ${s.closeReason ? CLOSE_REASON[s.closeReason] : 'Closed'} at ${fmtTime(s.finishedAt)}` : ` · deadline ${fmtTime(s.deadlineAt)}`}
            {` · ${answered}/${s.answers.length} answered`}
          </span>
          <span className="spacer" />
          <label className="toggle no-print">
            <input type="checkbox" checked={candidateView} onChange={(e) => setCandidateView(e.target.checked)} />
            Candidate view
          </label>
        </div>
      </div>
      <div className="card-body">
        {s.answers.map((q) => {
          const chosenCorrect = q.options.find((o) => o.id === q.chosenOptionId)?.isCorrect;
          return (
            <div key={q.position} className="answer">
              <div className="answer-head">
                <b>Q{q.position}</b>
                {!candidateView && (q.chosenOptionId === null
                  ? <span className="badge">Not answered</span>
                  : chosenCorrect ? <span className="badge badge-ok">Correct</span> : <span className="badge badge-danger">Wrong</span>)}
                {q.versionNo > 1 && <span className="small">version {q.versionNo}</span>}
                <span className="spacer" />
                {q.answeredAt && <span className="small">{fmtTime(q.answeredAt)}</span>}
              </div>
              <QuestionText text={q.text} />
              <div className="answer-opts">
                {q.options.map((o) => {
                  const chosen = o.id === q.chosenOptionId;
                  const cls = candidateView ? (chosen ? 'chosen-neutral' : '') : o.isCorrect ? 'correct' : chosen ? 'wrong' : '';
                  return (
                    <div key={o.id} className={`answer-opt ${cls}`}>
                      <span className="letter">{o.label}</span>
                      <span><QuestionText text={o.text} /></span>
                      <span className="tag">
                        {chosen && 'Chosen'}
                        {!candidateView && o.isCorrect && (chosen ? ' · Correct' : 'Correct answer')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** FR-19: counts for every section at a glance (like the PDF report), plus the timeline of the selected section. */
function ProctorCard({ sections, selected, onSelect }: { sections: SectionResult[]; selected: number; onSelect: (i: number) => void }) {
  const s = sections[selected];
  return (
    <div className="card dash-card">
      <div className="card-header"><h3>Proctoring</h3>{sections.some((x) => x.flagged) && <FlagBadge />}</div>
      <div className="card-body stack" style={{ gap: 12 }}>
        <div className="proctor-table-wrap">
          {/* One row per event type and one column per section, so new event types never widen the card. */}
          <table className="proctor-table proctor-table-flip">
            <thead>
              <tr>
                <th scope="col">Event</th>
                {sections.map((x, i) => (
                  <th key={x.attemptSectionId} scope="col" className={i === selected ? 'selected' : undefined}>
                    <button type="button" className="proctor-col-btn" onClick={() => onSelect(i)} aria-pressed={i === selected}
                      title={`Show ${x.name} in the question review and timeline`}>
                      {x.name}{x.flagged && <span className="flag-mark" aria-label="flagged" title="Flagged"> ⚑</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COUNTED.map((t) => (
                <tr key={t}>
                  <th scope="row">{COUNT_SHORT[t]}</th>
                  {sections.map((x, i) => {
                    const n = x.proctorCounts[t] ?? 0;
                    const tone = n === 0 ? 'zero' : t === 'WindowResized' || t === 'FocusLost' ? 'warn' : 'hot';
                    return <td key={x.attemptSectionId} className={`${tone}${i === selected ? ' selected' : ''}`} onClick={() => onSelect(i)}>{n}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4 className="proctor-sub">Timeline · {s.name}</h4>
          {s.events.length === 0 ? <p className="small muted" style={{ margin: 0 }}>No events recorded in this section.</p> : (
            <ul className="timeline" aria-label={`Proctoring timeline, ${s.name}`}>
              {s.events.map((e, i) => (
                <li key={i}><span className="mono muted">{fmtTime(e.occurredAt)}</span><span>{EVENT_LABEL[e.type]}{e.detail ? <span className="muted"> · {e.detail}</span> : null}</span></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

const ACTION_TEXT: Record<Exclude<Action, 'code' | 'edit'>, { title: string; verb: string; danger?: boolean; help: string }> = {
  block: { title: 'Block this attempt', verb: 'Block', help: 'The candidate can’t sign in until the attempt is unlocked. Answers and the clock are kept.' },
  unlock: { title: 'Unlock this attempt', verb: 'Unlock', help: 'The attempt goes back to the status it had before it was blocked.' },
  malpractice: { title: 'Mark as malpractice', verb: 'Mark malpractice', danger: true, help: 'This ends the attempt for good and closes any open section. It can’t be undone; the candidate can only be re-permitted.' },
  repermit: { title: 'Re-permit candidate', verb: 'Create new attempt', help: 'Creates a new attempt with a new access code. This attempt stays as history.' },
};

/** Sensitive actions ask for a reason and the staff member's password again. */
function ConfirmAction({ action, a, unlockTo, onClose, onDone }: {
  action: Exclude<Action, 'code' | 'edit'>; a: AttemptDetail; unlockTo: AttemptStatus; onClose: () => void; onDone: () => void;
}) {
  const t = ACTION_TEXT[action];
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (action === 'repermit') {
        setIssued(await staffApi.repermit(a.candidate.id, reason, password));
      } else {
        const to: AttemptStatus = action === 'block' ? 'Blocked' : action === 'malpractice' ? 'Malpractice' : unlockTo;
        await staffApi.changeStatus(a.attemptId, to, reason, password);
        onDone();
        onClose();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (issued) {
    return (
      <Modal title={`Attempt #${a.attemptNo + 1} created`} onClose={onClose}
        footer={<button className="btn btn-primary" onClick={() => { onClose(); navigate(`/staff/attempts/${issued.attemptId}`); }}>Open new attempt</button>}>
        <IssuedCodePanel name={a.candidate.name} code={issued.accessCode} expiresAt={issued.expiresAt} />
      </Modal>
    );
  }

  return (
    <Modal title={t.title} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className={`btn ${t.danger ? 'btn-danger' : 'btn-primary'}`} form="action-form" disabled={busy || !reason.trim() || !password}>
          {busy ? 'Please wait…' : t.verb}
        </button>
      </>}>
      <form id="action-form" onSubmit={submit}>
        <p>{t.help}</p>
        <ErrorAlert message={error} />
        <div className="field">
          <label htmlFor="a-reason">Reason</label>
          <textarea id="a-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
          <span className="hint">Recorded in the status history and the audit log.</span>
        </div>
        <div className="field">
          <label htmlFor="a-pw">Your password</label>
          <input id="a-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="hint">Re-enter your password to confirm.</span>
        </div>
      </form>
    </Modal>
  );
}

function NewCodeDialog({ a, onClose, onDone }: { a: AttemptDetail; onClose: () => void; onDone: () => void }) {
  const [issued, setIssued] = useState<IssuedCode>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { setIssued(await staffApi.regenerateCode(a.attemptId)); onDone(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title="New access code" onClose={onClose}
      footer={issued ? <button className="btn btn-primary" onClick={onClose}>Done</button> : <>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={go} disabled={busy}>{busy ? 'Issuing…' : 'Issue new code'}</button>
      </>}>
      <ErrorAlert message={error} />
      {issued ? <IssuedCodePanel name={a.candidate.name} code={issued.accessCode} expiresAt={issued.expiresAt} /> : (
        <p>The current code stops working immediately. {a.status === 'Expired' && 'The attempt will be re-opened as Invited.'}</p>
      )}
    </Modal>
  );
}

const IconPencil = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="m13.5 6.5 4 4" />
  </svg>
);
const IconTrash = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" /><path d="M9 7V4h6v3" />
  </svg>
);

/** Its author deletes their own round feedback (latest round first). The deletion is audited. */
function DeleteFeedbackDialog({ attemptId, feedback, onClose, onDone }: { attemptId: number; feedback: Feedback; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function remove() {
    setBusy(true);
    setError(undefined);
    try { await staffApi.deleteFeedback(attemptId, feedback.round); onClose(); onDone(); }
    catch (e) { setError(errorMessage(e)); setBusy(false); }
  }
  return (
    <Modal title={`Delete round ${feedback.round} feedback`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete feedback'}</button>
      </>}>
      <ErrorAlert message={error} />
      <p style={{ marginTop: 0 }}>Delete your round {feedback.round} feedback? The round goes back to “No feedback yet”.</p>
      <blockquote className="fb-quote">{feedback.comment}</blockquote>
      <p className="small muted">The deletion is recorded in the audit log.</p>
    </Modal>
  );
}

/** FR-26, FR-27: round feedback, editable by its author within 24 hours. */
function FeedbackDialog({ attemptId, round, existing, defaultName, onClose, onDone }: {
  attemptId: number; round: 1 | 2 | 3; existing?: Feedback; defaultName: string; onClose: () => void; onDone: () => void;
}) {
  const [name, setName] = useState(existing?.interviewerName ?? defaultName);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [rating, setRating] = useState<number | undefined>(existing?.rating);
  const [outcome, setOutcome] = useState<FeedbackOutcome | ''>(existing?.outcome ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!outcome) { setError('Choose an outcome.'); return; }
    setBusy(true);
    setError(undefined);
    try {
      await staffApi.saveFeedback(attemptId, round, { interviewerName: name, comment, rating, outcome });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${existing ? 'Edit' : 'Add'} round ${round} feedback`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="fb-form" disabled={busy || !comment.trim() || !outcome}>{busy ? 'Saving…' : 'Save feedback'}</button>
      </>}>
      <form id="fb-form" onSubmit={submit}>
        <ErrorAlert message={error} />
        <div className="field">
          <label htmlFor="fb-name">Interviewer</label>
          <input id="fb-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="fb-comment">Comment</label>
          <textarea id="fb-comment" className="input" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend className="label">Rating <span className="muted">(optional)</span></legend>
          <div className="row">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="checkbox">
                <input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} /> {n}
              </label>
            ))}
            {rating && <button type="button" className="link-btn small" onClick={() => setRating(undefined)}>Clear</button>}
          </div>
        </fieldset>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend className="label">Outcome</legend>
          <div className="row">
            {(['Proceed', 'Hold', 'Reject'] as const).map((o) => (
              <label key={o} className="checkbox"><input type="radio" name="outcome" checked={outcome === o} onChange={() => setOutcome(o)} /> {o}</label>
            ))}
          </div>
        </fieldset>
        <p className="small muted">You can edit your feedback for 24 hours. Every change is recorded in the audit log.</p>
      </form>
    </Modal>
  );
}
