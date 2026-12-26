// In-browser sample database for the mock API. Kept in localStorage so refreshes behave like the
// real server (stored shuffle, running clock). All names and phone numbers are invented.
import type {
  ReferralSource, CandidateCv,
  AttemptStatus, AuditEntry, FeedbackOutcome, ProctorEvent, SectionCloseReason, SectionCode, Settings, SetStatus,
  StaffRole,
} from '../types';
import { APTITUDE, JAVA, JAVASCRIPT, PYTHON, SQL, type SampleQuestion } from './questions';

export interface DbOption { id: number; label: string; text: string; isCorrect: boolean }
export interface DbQuestion { id: number; setId: number; questionNo: number; versionNo: number; text: string; options: DbOption[]; answered: boolean }
export interface DbSet { id: number; section: SectionCode; language?: string; setCode: string; status: SetStatus }
export interface DbAssigned { position: number; questionId: number; versionNo: number; text: string; options: DbOption[] }
export interface DbResponse { optionId: number | null; at: string }
export interface DbAttemptSection {
  id: number; attemptId: number; section: SectionCode; language?: string; setId: number;
  startedAt: string; deadlineAt: string; finishedAt?: string; closeReason?: SectionCloseReason;
  status: 'InProgress' | 'Closed'; score?: number; maxScore: number;
  questions: DbAssigned[]; responses: Record<number, DbResponse>; events: ProctorEvent[];
}
export interface DbFeedback { round: 1 | 2 | 3; interviewerName: string; authorUsername: string; comment: string; rating?: number; outcome: FeedbackOutcome; updatedAt: string }
export interface DbStatusChange { from: AttemptStatus | null; to: AttemptStatus; reason?: string; changedBy: string; changedAt: string }
export interface DbAttempt {
  id: number; candidateId: number; attemptNo: number; status: AttemptStatus;
  accessCode: string; codeExpiresAt: string; createdAt: string; resumeCount: number; instructionsAccepted: boolean;
  feedback: DbFeedback[]; statusChanges: DbStatusChange[];
}
export interface DbCandidate {
  id: number; name: string; phone: string; email?: string; createdAt: string; createdBy: string;
  referral?: ReferralSource; referredBy?: string; cv?: CandidateCv;
}
export interface SignInFailures { count: number; until?: number }
export interface DbStaff {
  username: string; displayName: string; roles: StaffRole[]; isActive?: boolean;
  lastSignInAt?: string; previousSignInAt?: string; passwordChangedAt?: string;
}

export interface Db {
  version: number;
  nextId: number;
  staff: DbStaff[];
  languages: { code: string; name: string }[];
  sets: DbSet[];
  questions: DbQuestion[];
  candidates: DbCandidate[];
  attempts: DbAttempt[];
  sections: DbAttemptSection[];
  audit: AuditEntry[];
  /** Wrong access codes per phone number (FR-4), kept with the sample data so staff pages can see and clear a lock. */
  signInFailures?: Record<string, SignInFailures>;
  settings: Settings;
}

const KEY = 'ca.mockdb';
const VERSION = 4;

export const SECTION_NAMES: Record<SectionCode, string> = { TECH: 'Technical', SQL: 'SQL', APT: 'Aptitude' };
export const SECTION_ORDER: SectionCode[] = ['TECH', 'SQL', 'APT'];

let db: Db | null = null;

export function getDb(): Db {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Db;
      if (parsed.version === VERSION) return (db = parsed);
    }
  } catch { /* fall through to a fresh seed */ }
  db = seed();
  save();
  return db;
}

export function save() { if (db) localStorage.setItem(KEY, JSON.stringify(db)); }

export function resetDb() { localStorage.removeItem(KEY); db = null; }

export const newId = () => getDb().nextId++;

// ---------------------------------------------------------------- helpers

/** Small seeded random generator so the sample data is the same on every machine. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export function accessCode(len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

export const hoursFromNow = (h: number, from = Date.now()) => new Date(from + h * 3600_000).toISOString();

export function audit(actor: string, action: string, entity: string, entityId: string | number, before?: unknown, after?: unknown) {
  const d = getDb();
  d.audit.unshift({ id: newId(), at: new Date().toISOString(), actor, action, entity, entityId: String(entityId), before, after });
}

// ---------------------------------------------------------------- seed

function seed(): Db {
  const d: Db = {
    version: VERSION,
    nextId: 1000,
    staff: [
      { username: 'superadmin', displayName: 'Super Admin', roles: ['SuperAdmin', 'Admin'] },
      { username: 'hr', displayName: 'Priya (HR)', roles: ['Admin'] },
      { username: 'author', displayName: 'Question Author', roles: ['QuestionAuthor'] },
      { username: 'interviewer', displayName: 'Ravi (Interviewer)', roles: ['Interviewer'] },
    ],
    languages: [
      { code: 'JAVA', name: 'Java' }, { code: 'PY', name: 'Python' }, { code: 'JS', name: 'JavaScript' },
      { code: 'C', name: 'C' }, { code: 'CPP', name: 'C++' },
    ],
    sets: [], questions: [], candidates: [], attempts: [], sections: [], audit: [],
    settings: {
      sectionTimeLimitMinutes: 20, minQuestionsPerSet: 10, tabSwitchFlagThreshold: 3,
      allowSkipping: false, allowedResumes: 1, accessCodeExpiryHours: 72,
    },
  };
  db = d;
  const id = () => d.nextId++;

  const addSet = (section: SectionCode, language: string | undefined, setCode: string, pool: SampleQuestion[], status: SetStatus = 'Active') => {
    const setId = id();
    d.sets.push({ id: setId, section, language, setCode, status });
    pool.forEach(([text, opts, correct], i) => {
      d.questions.push({
        id: id(), setId, questionNo: i + 1, versionNo: 1, text, answered: false,
        options: opts.map((t, k) => ({ id: id(), label: 'ABCD'[k], text: t, isCorrect: k === correct })),
      });
    });
  };
  addSet('APT', undefined, 'A1', APTITUDE.slice(0, 10));
  addSet('APT', undefined, 'A2', [...APTITUDE.slice(2), ...APTITUDE.slice(0, 2)]);
  addSet('APT', undefined, 'A0', APTITUDE.slice(0, 10), 'Retired');
  addSet('SQL', undefined, 'S1', SQL);
  addSet('TECH', 'JAVA', 'TJ1', JAVA);
  addSet('TECH', 'PY', 'TP1', PYTHON);
  addSet('TECH', 'JS', 'TJS1', JAVASCRIPT); // below the 10-question minimum, so not assignable yet

  const people: [string, string, string | undefined][] = [
    ['Demo Candidate', '9000000001', 'demo.candidate@example.com'],
    ['Asha Verma', '9000000002', 'asha.v@example.com'],
    ['Karthik Iyer', '9000000003', undefined],
    ['Meera Nair', '9000000004', 'meera.n@example.com'],
    ['Rahul Menon', '9000000005', undefined],
    ['Divya Raman', '9000000006', 'divya.r@example.com'],
    ['Arjun Pillai', '9000000007', undefined],
    ['Sneha Joshi', '9000000008', 'sneha.j@example.com'],
    ['Vikram Rao', '9000000009', undefined],
    ['Lakshmi Das', '8000000010', 'lakshmi.d@example.com'],
  ];
  const rand = rng(42);
  const now = Date.now();
  const day = 86400_000;

  people.forEach(([name, phone, email], i) => {
    const created = now - (i === 0 ? 0.1 : (i * 2.3 + 1)) * day;
    const cand: DbCandidate = { id: id(), name, phone, email, createdAt: new Date(created).toISOString(), createdBy: 'hr' };
    d.candidates.push(cand);

    // Scenario per person: 0 demo (invited, known code), 1-5 completed, 6 in progress, 7 blocked, 8 malpractice then re-permitted, 9 expired
    const scenario = i;
    const mkAttempt = (attemptNo: number, status: AttemptStatus, createdAt: number): DbAttempt => {
      const a: DbAttempt = {
        id: id(), candidateId: cand.id, attemptNo, status,
        accessCode: i === 0 ? 'DEMO2345' : accessCode(),
        codeExpiresAt: hoursFromNow(scenario === 9 ? -5 : 72, createdAt),
        createdAt: new Date(createdAt).toISOString(), resumeCount: 0, instructionsAccepted: status !== 'Invited',
        feedback: [], statusChanges: [{ from: null, to: 'Invited', changedBy: 'hr', changedAt: new Date(createdAt).toISOString(), reason: attemptNo > 1 ? 'Re-permitted' : 'Registered' }],
      };
      d.attempts.push(a);
      return a;
    };

    if (scenario === 0) { mkAttempt(1, 'Invited', created); return; }
    if (scenario === 9) { mkAttempt(1, 'Expired', created); return; }

    const attemptNo = 1;
    const a = mkAttempt(attemptNo, 'InProgress', created);
    a.statusChanges.push({ from: 'Invited', to: 'InProgress', changedBy: 'candidate', changedAt: new Date(created + 3600_000).toISOString() });
    const order = shuffle(SECTION_ORDER, rand);
    const sectionsToDo = scenario === 6 ? 2 : 3;
    let t = created + 3600_000;
    const skill = 0.45 + rand() * 0.5;
    order.slice(0, sectionsToDo).forEach((section, k) => {
      const lang = section === 'TECH' ? (rand() > 0.5 ? 'JAVA' : 'PY') : undefined;
      const open = scenario === 6 && k === sectionsToDo - 1;
      const s = assignSection(d, a.id, section, lang, t, rand);
      s.questions.forEach((q, qi) => {
        if (open && qi >= 4) return;
        const correct = q.options.find((o) => o.isCorrect)!;
        const chosen = rand() < skill ? correct : q.options[Math.floor(rand() * 4)];
        s.responses[q.position] = { optionId: chosen.id, at: new Date(t + (qi + 1) * 70_000).toISOString() };
        d.questions.find((x) => x.id === q.questionId)!.answered = true;
      });
      const tabSwitches = scenario === 8 ? 7 : scenario === 4 && k === 0 ? 5 : Math.floor(rand() * 3);
      for (let e = 0; e < tabSwitches; e++) {
        const at = t + (e + 1) * 90_000;
        s.events.push({ type: 'TabHidden', occurredAt: new Date(at).toISOString() });
        s.events.push({ type: 'TabVisible', occurredAt: new Date(at + 8000 + rand() * 20000).toISOString() });
      }
      if (rand() > 0.6) s.events.push({ type: 'CopyPaste', occurredAt: new Date(t + 400_000).toISOString(), detail: 'copy' });
      if (rand() > 0.7) s.events.push({ type: 'WindowResized', occurredAt: new Date(t + 500_000).toISOString(), detail: '1280x720' });
      if (rand() > 0.75) s.events.push({ type: 'FocusLost', occurredAt: new Date(t + 300_000).toISOString(), detail: 'away 6s' });
      if (rand() > 0.85) s.events.push({ type: 'ScreenshotKey', occurredAt: new Date(t + 310_000).toISOString(), detail: 'Print Screen' });
      s.events.sort((x, y) => x.occurredAt.localeCompare(y.occurredAt));
      if (open) {
        s.startedAt = new Date(now - 6 * 60_000).toISOString();
        s.deadlineAt = new Date(now + 14 * 60_000).toISOString();
      } else {
        closeSection(d, s, 'Finished', t + (8 + rand() * 11) * 60_000);
      }
      t += 25 * 60_000;
    });

    if (scenario === 6) { a.resumeCount = 1; return; }
    if (scenario === 7) {
      a.status = 'Blocked';
      a.statusChanges.push({ from: 'InProgress', to: 'Blocked', reason: 'Candidate reported a network problem; awaiting reschedule', changedBy: 'hr', changedAt: new Date(t).toISOString() });
      return;
    }
    if (scenario === 8) {
      a.status = 'Malpractice';
      a.statusChanges.push({ from: 'InProgress', to: 'Malpractice', reason: 'Repeated tab switching; second device seen on proctor review', changedBy: 'hr', changedAt: new Date(t).toISOString() });
      const b = mkAttempt(2, 'Invited', now - 0.5 * day);
      void b;
      return;
    }
    a.status = 'Completed';
    a.statusChanges.push({ from: 'InProgress', to: 'Completed', changedBy: 'system', changedAt: new Date(t).toISOString() });
    const outcomes: FeedbackOutcome[][] = [[], ['Proceed', 'Proceed', 'Proceed'], ['Proceed', 'Hold'], ['Proceed', 'Proceed', 'Reject'], ['Reject'], ['Proceed']];
    (outcomes[scenario] ?? []).forEach((outcome, r) => {
      a.feedback.push({
        round: (r + 1) as 1 | 2 | 3, interviewerName: r === 0 ? 'Ravi (Interviewer)' : 'Super Admin', authorUsername: r === 0 ? 'interviewer' : 'superadmin',
        comment: outcome === 'Proceed' ? 'Clear reasoning, explained trade-offs well.' : outcome === 'Hold' ? 'Good fundamentals; SQL depth to be checked again.' : 'Struggled with the core concepts discussed.',
        rating: outcome === 'Proceed' ? 4 : outcome === 'Hold' ? 3 : 2, outcome,
        updatedAt: new Date(t + (r + 1) * day).toISOString(),
      });
    });
  });

  d.audit.push({ id: id(), at: new Date(now - 20 * day).toISOString(), actor: 'superadmin', action: 'Seed', entity: 'Database', entityId: '-', after: { note: 'Sample data created' } });
  return d;
}

/** Assigns a random active set and stores the shuffled order (FR-9, FR-10). */
export function assignSection(d: Db, attemptId: number, section: SectionCode, language: string | undefined, startedAt: number, rand: () => number = Math.random): DbAttemptSection {
  const candidates = d.sets.filter((s) => s.section === section && s.status === 'Active' && (s.language ?? undefined) === language
    && d.questions.filter((q) => q.setId === s.id).length >= d.settings.minQuestionsPerSet);
  if (candidates.length === 0) throw new Error('No question set is available for this section yet.');
  const set = candidates[Math.floor(rand() * candidates.length)];
  const qs = shuffle(d.questions.filter((q) => q.setId === set.id), rand);
  const s: DbAttemptSection = {
    id: d.nextId++, attemptId, section, language, setId: set.id,
    startedAt: new Date(startedAt).toISOString(),
    deadlineAt: new Date(startedAt + d.settings.sectionTimeLimitMinutes * 60_000).toISOString(),
    status: 'InProgress', maxScore: qs.length,
    questions: qs.map((q, i) => ({ position: i + 1, questionId: q.id, versionNo: q.versionNo, text: q.text, options: shuffle(q.options, rand) })),
    responses: {}, events: [],
  };
  d.sections.push(s);
  return s;
}

/** Closes a section and stores its score (FR-16, FR-17). */
export function closeSection(d: Db, s: DbAttemptSection, reason: SectionCloseReason, at = Date.now()) {
  if (s.status === 'Closed') return;
  s.status = 'Closed';
  s.closeReason = reason;
  s.finishedAt = new Date(Math.min(at, Date.parse(s.deadlineAt))).toISOString();
  s.score = s.questions.reduce((sum, q) => {
    const r = s.responses[q.position];
    return sum + (r && q.options.find((o) => o.id === r.optionId)?.isCorrect ? 1 : 0);
  }, 0);
  void d;
}
