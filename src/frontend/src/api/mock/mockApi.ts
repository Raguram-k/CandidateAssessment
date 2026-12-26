// Mock implementation of the API, backed by the in-browser sample database.
// It follows the same rules as the server design so the screens can be exercised end to end.
import type { CandidateApi, StaffApi } from '../index';
import { saveBlob } from '../client';
import { nextSetCode } from '../../staff/setCodes';
import {
  ApiError, type AttemptDetail, type AttemptStatus, type CandidateFilters, type CandidateRow, type FeedbackOutcome,
  type IssuedCode, type ProctorEventType, type ReferralSource, type Question, type SectionCode, type SectionResult,
} from '../types';
import {
  SECTION_NAMES, SECTION_ORDER, accessCode, assignSection, audit, closeSection, getDb, hoursFromNow, newId, save,
  type DbAttempt, type DbAttemptSection, type SignInFailures,
} from './db';

const delay = (ms = 180 + Math.random() * 200) => new Promise((r) => setTimeout(r, ms));
const fail = (status: number, message: string): never => { throw new ApiError(status, message); };
const GRACE_MS = 5000;

// ---------------------------------------------------------------- candidate referral and CV (mirror of CandidateCvEndpoints.cs)
const REFERRALS: ReferralSource[] = ['EmployeeReferral', 'JobPortal', 'CompanyWebsite', 'LinkedIn', 'CampusDrive', 'Consultancy', 'WalkIn', 'Other'];
const CV_MAX_BYTES = 5 * 1024 * 1024;
/** CV files live only in memory in sample mode: they are too big for localStorage. */
const cvFiles = new Map<number, Blob>();

function referralDetails(input: { referral?: ReferralSource; referredBy?: string }) {
  if (input.referral && !REFERRALS.includes(input.referral)) fail(400, 'Choose a referral mode from the list.');
  const referredBy = input.referral ? input.referredBy?.trim() || undefined : undefined;
  if (referredBy && referredBy.length > 100) fail(400, 'Keep "referred by" to 100 characters.');
  return { referral: input.referral || undefined, referredBy };
}

async function cvType(file: File): Promise<string | undefined> {
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const ext = file.name.toLowerCase().split('.').pop();
  const starts = (sig: number[]) => sig.every((x, i) => b[i] === x);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (starts([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) && ext === 'doc') return 'application/msword';
  if (starts([0x50, 0x4b, 0x03, 0x04]) && ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return undefined;
}

// ---------------------------------------------------------------- status rules (mirror of AttemptStatusRules.cs)
const ALLOWED: Record<AttemptStatus, AttemptStatus[]> = {
  Invited: ['InProgress', 'Blocked', 'Expired', 'Malpractice'],
  InProgress: ['Completed', 'Blocked', 'Malpractice'],
  Blocked: ['Invited', 'InProgress', 'Malpractice'],
  Expired: ['Invited'],
  Completed: [],
  Malpractice: [],
};
const hasEnded = (s: AttemptStatus) => s === 'Completed' || s === 'Expired' || s === 'Malpractice';

function setStatus(a: DbAttempt, to: AttemptStatus, changedBy: string, reason?: string) {
  if (a.status === to) return;
  if (!ALLOWED[a.status].includes(to)) fail(409, `An attempt cannot go from ${a.status} to ${to}.`);
  a.statusChanges.push({ from: a.status, to, reason, changedBy, changedAt: new Date().toISOString() });
  a.status = to;
}

/** Expires invitations whose code ran out, as the background job would. */
function sweep() {
  const d = getDb();
  const now = Date.now();
  for (const a of d.attempts) {
    if (a.status === 'Invited' && Date.parse(a.codeExpiresAt) < now) setStatus(a, 'Expired', 'system', 'Access code expired');
  }
  for (const s of d.sections) {
    if (s.status === 'InProgress' && Date.parse(s.deadlineAt) + GRACE_MS < now) {
      closeSection(d, s, 'TimeUp');
      completeIfDone(d.attempts.find((a) => a.id === s.attemptId)!);
    }
  }
}

function completeIfDone(a: DbAttempt) {
  const d = getDb();
  const closed = d.sections.filter((s) => s.attemptId === a.id && s.status === 'Closed').length;
  if (closed === SECTION_ORDER.length && a.status === 'InProgress') setStatus(a, 'Completed', 'system');
}

const latestAttempt = (candidateId: number) =>
  getDb().attempts.filter((a) => a.candidateId === candidateId).sort((x, y) => y.attemptNo - x.attemptNo)[0];

const tabSwitches = (s: DbAttemptSection) => s.events.filter((e) => e.type === 'TabHidden').length;
const isFlagged = (s: DbAttemptSection) => tabSwitches(s) > getDb().settings.tabSwitchFlagThreshold;
const langName = (code?: string) => getDb().languages.find((l) => l.code === code)?.name;

// ---------------------------------------------------------------- candidate

const CAND_KEY = 'ca.mock.candidate';
const failures = {
  get: (phone: string): SignInFailures | undefined => getDb().signInFailures?.[phone],
  set(phone: string, value: SignInFailures) { (getDb().signInFailures ??= {})[phone] = value; save(); },
  delete(phone: string) { delete getDb().signInFailures?.[phone]; save(); },
};

function candidateAttempt(): DbAttempt {
  const id = Number(sessionStorage.getItem(CAND_KEY));
  const a = getDb().attempts.find((x) => x.id === id);
  if (!a) fail(401, 'Your session has ended. Please sign in again.');
  if (a!.status !== 'Invited' && a!.status !== 'InProgress') fail(403, 'This test is no longer available. Please contact the recruitment team.');
  return a!;
}

function ownSection(id: number): DbAttemptSection {
  const a = candidateAttempt();
  const s = getDb().sections.find((x) => x.id === id && x.attemptId === a.id);
  if (!s) fail(404, 'Section not found.');
  return s!;
}

/** Which sections can be started: an active set with enough questions (Technical also needs a language). */
function readiness() {
  const d = getDb();
  const usable = (s: { id: number; status: string }) =>
    s.status === 'Active' && d.questions.filter((q) => q.setId === s.id).length >= d.settings.minQuestionsPerSet;
  const languages = d.languages.filter((l) => d.sets.some((s) => s.section === 'TECH' && s.language === l.code && usable(s)));
  const ready = new Set<SectionCode>(SECTION_ORDER.filter((c) => (c === 'TECH' ? languages.length > 0 : d.sets.some((s) => s.section === c && usable(s)))));
  return { ready, languages };
}

export const mockCandidateApi: CandidateApi = {
  async signIn(phone, code) {
    await delay();
    sweep();
    const d = getDb();
    const key = phone.trim();
    const f = failures.get(key);
    if (f?.until && f.until > Date.now()) {
      fail(429, `Too many failed attempts. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minutes.`);
    }
    const cand = d.candidates.find((c) => c.phone === key);
    const a = cand && latestAttempt(cand.id);
    if (!a || a.accessCode !== code.trim().toUpperCase()) {
      const n = (f?.count ?? 0) + 1;
      failures.set(key, n >= 5 ? { count: 0, until: Date.now() + 15 * 60_000 } : { count: n });
      fail(401, n >= 5 ? 'Too many failed attempts. Sign-in is locked for 15 minutes.' : 'The phone number or access code is not correct.');
    }
    failures.delete(key);
    if (a!.status === 'Expired' || Date.parse(a!.codeExpiresAt) < Date.now()) fail(403, 'This access code has expired. Please ask the recruitment team for a new one.');
    if (a!.status !== 'Invited' && a!.status !== 'InProgress') fail(403, 'This test is no longer available. Please contact the recruitment team.');

    // FR-14: signing in while a section is open counts as a resume.
    const open = d.sections.find((s) => s.attemptId === a!.id && s.status === 'InProgress');
    if (open) {
      if (a!.resumeCount >= d.settings.allowedResumes) {
        setStatus(a!, 'Blocked', 'system', 'Resume limit reached');
        audit('system', 'Block', 'Attempt', a!.id, { status: 'InProgress' }, { status: 'Blocked', reason: 'Resume limit reached' });
        save();
        fail(403, 'You have already resumed this test once. Please contact the recruitment team to continue.');
      }
      a!.resumeCount++;
    }
    sessionStorage.setItem(CAND_KEY, String(a!.id));
    save();
  },

  async signOut() { sessionStorage.removeItem(CAND_KEY); },

  async getProfile() {
    const view = await mockCandidateApi.getAttempt();
    const d = getDb();
    const a = candidateAttempt();
    const c = d.candidates.find((x) => x.id === a.candidateId)!;
    const [local, domain] = (c.email ?? '').split('@');
    return {
      name: c.name, phoneMasked: c.phone.slice(0, 2) + '•'.repeat(5) + c.phone.slice(-3),
      emailMasked: c.email ? local.slice(0, 2) + '•'.repeat(Math.min(Math.max(local.length - 2, 1), 6)) + '@' + domain : null,
      attemptNo: a.attemptNo, status: a.status, registeredAt: a.createdAt, codeExpiresAt: a.codeExpiresAt,
      instructionsAccepted: view.instructionsAccepted, timeLimitMinutes: view.timeLimitMinutes, sections: view.sections,
    };
  },

  async getAttempt() {
    await delay(120);
    sweep();
    const d = getDb();
    const a = candidateAttempt();
    const cand = d.candidates.find((c) => c.id === a.candidateId)!;
    const { ready, languages: assignableLanguages } = readiness();
    save();
    return {
      candidateName: cand.name,
      instructionsAccepted: a.instructionsAccepted,
      timeLimitMinutes: d.settings.sectionTimeLimitMinutes,
      questionsPerSection: d.settings.minQuestionsPerSet,
      allowSkipping: d.settings.allowSkipping,
      languages: assignableLanguages,
      sections: SECTION_ORDER.map((code) => {
        const s = d.sections.find((x) => x.attemptId === a.id && x.section === code);
        return {
          code, name: SECTION_NAMES[code],
          state: !s ? 'NotStarted' : s.status === 'Closed' ? 'Completed' : 'InProgress',
          attemptSectionId: s?.id,
          languageName: langName(s?.language),
          available: ready.has(code),
        };
      }),
    };
  },

  async acceptInstructions() {
    await delay(120);
    candidateAttempt().instructionsAccepted = true;
    save();
  },

  async startSection(section, language) {
    await delay();
    const d = getDb();
    const a = candidateAttempt();
    if (!a.instructionsAccepted) fail(409, 'Please accept the instructions first.');
    const existing = d.sections.find((s) => s.attemptId === a.id && s.section === section);
    if (existing) {
      if (existing.status === 'Closed') fail(409, 'This section has already been completed.');
      return { attemptSectionId: existing.id };
    }
    if (d.sections.some((s) => s.attemptId === a.id && s.status === 'InProgress')) fail(409, 'Finish the open section first.');
    if (section === 'TECH' && !language) fail(400, 'Choose a programming language.');
    let s: DbAttemptSection;
    try { s = assignSection(d, a.id, section, section === 'TECH' ? language : undefined, Date.now()); }
    catch (e) { return fail(409, (e as Error).message); }
    if (a.status === 'Invited') setStatus(a, 'InProgress', 'candidate');
    save();
    return { attemptSectionId: s.id };
  },

  async getCurrent(id) {
    await delay(120);
    sweep();
    const d = getDb();
    const s = ownSection(id);
    const next = s.questions.find((q) => !(q.position in s.responses));
    if (s.status === 'InProgress' && !next) {
      closeSection(d, s, 'Finished');
      completeIfDone(d.attempts.find((a) => a.id === s.attemptId)!);
    }
    save();
    const done = s.status === 'Closed';
    return {
      sectionDone: done,
      sectionName: SECTION_NAMES[s.section],
      languageName: langName(s.language),
      secondsLeft: done ? 0 : Math.max(0, Math.round((Date.parse(s.deadlineAt) - Date.now()) / 1000)),
      total: s.questions.length,
      answered: Object.keys(s.responses).length,
      allowSkipping: d.settings.allowSkipping,
      question: done || !next ? undefined : {
        attemptQuestionId: s.id * 1000 + next.position,
        position: next.position,
        text: next.text,
        options: next.options.map((o) => ({ id: o.id, text: o.text })), // never isCorrect
      },
    };
  },

  async saveResponse(id, attemptQuestionId, optionId) {
    await delay(150);
    const d = getDb();
    const s = ownSection(id);
    if (s.status === 'Closed' || Date.now() > Date.parse(s.deadlineAt) + GRACE_MS) fail(409, 'Time is up for this section. Your saved answers have been kept.');
    const position = attemptQuestionId - s.id * 1000;
    const q = s.questions.find((x) => x.position === position);
    if (!q) fail(404, 'Question not found.');
    if (position in s.responses) return; // idempotent
    if (optionId === null && !d.settings.allowSkipping) fail(400, 'Choose an answer to continue.');
    if (optionId !== null && !q!.options.some((o) => o.id === optionId)) fail(400, 'That option does not belong to this question.');
    s.responses[position] = { optionId, at: new Date().toISOString() };
    d.questions.find((x) => x.id === q!.questionId)!.answered = true;
    save();
  },

  async sendEvents(id, events) {
    const s = ownSection(id);
    if (s.status === 'Closed') return;
    s.events.push(...events);
    save();
  },

  async finishSection(id) {
    await delay();
    const d = getDb();
    const s = ownSection(id);
    closeSection(d, s, 'Finished');
    completeIfDone(d.attempts.find((a) => a.id === s.attemptId)!);
    save();
  },
};

// ---------------------------------------------------------------- staff

const STAFF_KEY = 'ca.mock.staff';

function currentStaff() {
  const u = getDb().staff.find((s) => s.username === sessionStorage.getItem(STAFF_KEY));
  if (!u || u.isActive === false) fail(401, 'Please sign in.');
  return u!;
}

function requireRole(...roles: string[]) {
  const u = currentStaff();
  if (!u.roles.some((r) => roles.includes(r) || r === 'SuperAdmin')) fail(403, 'You do not have permission to do this.');
  return u;
}

function checkPassword(password: string) {
  if (!password) fail(400, 'Enter your password to confirm.');
}

function toRow(a: DbAttempt): CandidateRow {
  const d = getDb();
  const c = d.candidates.find((x) => x.id === a.candidateId)!;
  const secs = d.sections.filter((s) => s.attemptId === a.id);
  const scores: CandidateRow['scores'] = {};
  for (const s of secs) if (s.status === 'Closed') scores[s.section] = { score: s.score ?? 0, maxScore: s.maxScore, languageName: langName(s.language) };
  return {
    candidateId: c.id, attemptId: a.id, attemptNo: a.attemptNo, name: c.name, phone: c.phone, email: c.email,
    status: a.status, registeredAt: a.createdAt, codeExpiresAt: a.codeExpiresAt, scores,
    flagged: secs.some(isFlagged), resumeCount: a.resumeCount,
    roundOutcomes: [1, 2, 3].map((r) => a.feedback.find((f) => f.round === r)?.outcome ?? null),
  };
}

function search(f: CandidateFilters) {
  sweep();
  const d = getDb();
  const q = f.q?.trim().toLowerCase();
  return d.attempts
    .map(toRow)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.phone.includes(q))
    .filter((r) => !f.status || r.status === f.status)
    .filter((r) => !f.from || r.registeredAt.slice(0, 10) >= f.from)
    .filter((r) => !f.to || r.registeredAt.slice(0, 10) <= f.to)
    .filter((r) => !f.language || r.scores.TECH?.languageName === langName(f.language))
    .filter((r) => !f.flaggedOnly || r.flagged)
    .filter((r) => f.minScore === undefined || Object.values(r.scores).reduce((s, x) => s + (x?.score ?? 0), 0) >= f.minScore)
    .sort((x, y) => y.registeredAt.localeCompare(x.registeredAt));
}

function issue(a: DbAttempt): IssuedCode {
  const d = getDb();
  a.accessCode = accessCode();
  a.codeExpiresAt = hoursFromNow(d.settings.accessCodeExpiryHours);
  return { candidateId: a.candidateId, attemptId: a.id, accessCode: a.accessCode, expiresAt: a.codeExpiresAt };
}

function csv(rows: (string | number | undefined | null)[][]) {
  return rows.map((r) => r.map((v) => {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
}

export const mockStaffApi: StaffApi = {
  async signIn(username, password) {
    await delay();
    const u = getDb().staff.find((s) => s.username === username.trim().toLowerCase());
    if (!u || !password) fail(401, 'The username or password is not correct.');
    sessionStorage.setItem(STAFF_KEY, u!.username);
    u!.previousSignInAt = u!.lastSignInAt;
    u!.lastSignInAt = new Date().toISOString();
    save();
    return { username: u!.username, displayName: u!.displayName, roles: u!.roles };
  },
  async me() {
    const u = currentStaff();
    return { username: u.username, displayName: u.displayName, roles: u.roles };
  },
  async signOut() { sessionStorage.removeItem(STAFF_KEY); },

  async searchCandidates(f) {
    await delay();
    requireRole('Admin', 'Interviewer');
    return search(f);
  },

  async getCandidate(candidateId) {
    await delay();
    requireRole('Admin', 'Interviewer');
    const d = getDb();
    const c = d.candidates.find((x) => x.id === candidateId);
    if (!c) fail(404, 'Candidate not found.');
    return {
      id: c!.id, name: c!.name, phone: c!.phone, email: c!.email ?? null, registeredAt: c!.createdAt,
      registeredBy: d.staff.find((s) => s.username === c!.createdBy)?.displayName ?? c!.createdBy,
      ...(() => {
        const f = failures.get(c!.phone);
        const locked = (f?.until ?? 0) > Date.now();
        return { isLocked: locked, lockedUntil: locked ? new Date(f!.until!).toISOString() : null, failedSignIns: locked ? 0 : f?.count ?? 0 };
      })(),
      attempts: search({}).filter((r) => r.candidateId === candidateId).sort((x, y) => y.attemptNo - x.attemptNo),
      referral: c!.referral ?? null, referredBy: c!.referredBy ?? null, cv: c!.cv ?? null,
      proctorEvents: d.sections.filter((s) => d.attempts.some((a) => a.id === s.attemptId && a.candidateId === candidateId))
        .reduce((n, s) => n + s.events.filter((e) => e.type !== 'TabVisible').length, 0),
      flagThreshold: d.settings.tabSwitchFlagThreshold,
    };
  },

  async registerCandidate(input) {
    await delay();
    const u = requireRole('Admin');
    const d = getDb();
    const name = input.name.trim();
    const phone = input.phone.trim();
    if (!name) fail(400, 'Enter the candidate’s name.');
    if (!/^[6-9]\d{9}$/.test(phone)) fail(400, 'Phone number must be 10 digits and start with 6, 7, 8 or 9.');
    if (d.candidates.some((c) => c.phone === phone)) fail(409, 'A candidate with this phone number is already registered.');
    if (input.email && !/^\S+@\S+\.\S+$/.test(input.email)) fail(400, 'Enter a valid email address or leave it blank.');
    const cand = { id: newId(), name, phone, email: input.email?.trim() || undefined, ...referralDetails(input), createdAt: new Date().toISOString(), createdBy: u.username };
    d.candidates.push(cand);
    const a: DbAttempt = {
      id: newId(), candidateId: cand.id, attemptNo: 1, status: 'Invited', accessCode: '', codeExpiresAt: '',
      createdAt: cand.createdAt, resumeCount: 0, instructionsAccepted: false, feedback: [],
      statusChanges: [{ from: null, to: 'Invited', reason: 'Registered', changedBy: u.username, changedAt: cand.createdAt }],
    };
    d.attempts.push(a);
    const code = issue(a);
    audit(u.username, 'Register', 'Candidate', cand.id, undefined, { name, phone: `******${phone.slice(-4)}`, email: cand.email, referral: cand.referral, referredBy: cand.referredBy });
    save();
    return code;
  },

  async unlockCandidate(candidateId) {
    await delay();
    const u = requireRole('Admin');
    const c = getDb().candidates.find((x) => x.id === candidateId);
    if (!c) fail(404, 'Candidate not found.');
    const f = failures.get(c!.phone);
    if (!f) return;
    audit(u.username, 'UnlockCandidateSignIn', 'Candidate', c!.id, { failedCount: f.count, lockedUntil: f.until ? new Date(f.until).toISOString() : null }, { failedCount: 0, lockedUntil: null });
    failures.delete(c!.phone);
  },

  async uploadCandidateCv(candidateId, file) {
    await delay();
    const u = requireRole('Admin');
    const c = getDb().candidates.find((x) => x.id === candidateId);
    if (!c) fail(404, 'Candidate not found.');
    if (!file || file.size === 0) fail(400, 'Choose a CV file to upload.');
    if (file.size > CV_MAX_BYTES) fail(400, 'The CV is larger than 5 MB.');
    const type = await cvType(file);
    if (!type) fail(400, 'Upload the CV as a PDF or Word file (.pdf, .doc or .docx).');
    const previous = c!.cv ? { fileName: c!.cv.fileName, sizeBytes: c!.cv.sizeBytes } : undefined;
    c!.cv = { fileName: file.name, sizeBytes: file.size, uploadedAt: new Date().toISOString() };
    cvFiles.set(candidateId, new Blob([file], { type }));
    audit(u.username, previous ? 'ReplaceCv' : 'UploadCv', 'Candidate', c!.id, previous, { fileName: file.name, sizeBytes: file.size });
    save();
    return c!.cv;
  },

  async downloadCandidateCv(candidateId, fileName) {
    await delay();
    requireRole('Admin', 'Interviewer');
    const c = getDb().candidates.find((x) => x.id === candidateId);
    if (!c?.cv) fail(404, 'No CV on file.');
    const blob = cvFiles.get(candidateId);
    if (!blob) fail(404, 'Sample mode keeps CV files only until the page is reloaded. Upload it again to download it.');
    saveBlob(blob!, fileName);
  },

  async deleteCandidateCv(candidateId) {
    await delay();
    const u = requireRole('Admin');
    const c = getDb().candidates.find((x) => x.id === candidateId);
    if (!c) fail(404, 'Candidate not found.');
    if (!c!.cv) return;
    audit(u.username, 'RemoveCv', 'Candidate', c!.id, { fileName: c!.cv.fileName, sizeBytes: c!.cv.sizeBytes }, undefined);
    delete c!.cv;
    cvFiles.delete(candidateId);
    save();
  },

  async updateCandidate(candidateId, input) {
    await delay();
    const u = requireRole('Admin');
    const d = getDb();
    const c = d.candidates.find((x) => x.id === candidateId);
    if (!c) fail(404, 'Candidate not found.');
    const name = input.name.trim();
    const phone = input.phone.trim();
    const email = input.email?.trim() || undefined;
    if (!name || name.length > 100) fail(400, 'Enter the candidate’s name (up to 100 characters).');
    if (!/^[6-9]\d{9}$/.test(phone)) fail(400, 'Phone number must be 10 digits and start with 6, 7, 8 or 9.');
    if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Enter a valid email address or leave it blank.');
    if (d.candidates.some((x) => x.phone === phone && x.id !== candidateId)) fail(409, 'Another candidate is already registered with this phone number.');
    const { referral, referredBy } = referralDetails(input);
    if (name !== c!.name || phone !== c!.phone || email !== c!.email || referral !== c!.referral || referredBy !== c!.referredBy) {
      audit(u.username, 'EditCandidate', 'Candidate', c!.id,
        { name: c!.name, phone: `******${c!.phone.slice(-4)}`, email: c!.email, referral: c!.referral, referredBy: c!.referredBy },
        { name, phone: `******${phone.slice(-4)}`, email, referral, referredBy });
      Object.assign(c!, { name, phone, email, referral, referredBy });
      save();
    }
    return { id: c!.id, name: c!.name, phone: c!.phone, email: c!.email ?? null };
  },

  async getAttempt(id) {
    await delay();
    const u = requireRole('Admin', 'Interviewer');
    sweep();
    const d = getDb();
    const a = d.attempts.find((x) => x.id === id);
    if (!a) fail(404, 'Attempt not found.');
    const c = d.candidates.find((x) => x.id === a!.candidateId)!;
    const sections: SectionResult[] = SECTION_ORDER
      .map((code) => d.sections.find((s) => s.attemptId === a!.id && s.section === code))
      .filter((s): s is DbAttemptSection => !!s)
      .map((s) => {
        const counts: Partial<Record<ProctorEventType, number>> = {};
        for (const e of s.events) counts[e.type] = (counts[e.type] ?? 0) + 1;
        return {
          attemptSectionId: s.id, code: s.section, name: SECTION_NAMES[s.section], languageName: langName(s.language),
          setCode: d.sets.find((x) => x.id === s.setId)?.setCode ?? '?', status: s.status,
          startedAt: s.startedAt, deadlineAt: s.deadlineAt, finishedAt: s.finishedAt, closeReason: s.closeReason,
          score: s.score, maxScore: s.maxScore, flagged: isFlagged(s), proctorCounts: counts, events: s.events,
          answers: s.questions.map((q) => ({
            position: q.position, text: q.text, versionNo: q.versionNo,
            options: q.options.map((o, i) => ({ ...o, label: 'ABCD'[i] })),
            chosenOptionId: s.responses[q.position]?.optionId ?? null,
            answeredAt: s.responses[q.position]?.at,
          })),
        };
      });
    const detail: AttemptDetail = {
      attemptId: a!.id, attemptNo: a!.attemptNo, status: a!.status, codeExpiresAt: a!.codeExpiresAt,
      resumeCount: a!.resumeCount, createdAt: a!.createdAt,
      candidate: { id: c.id, name: c.name, phone: c.phone, email: c.email },
      otherAttempts: d.attempts.filter((x) => x.candidateId === c.id && x.id !== a!.id)
        .map((x) => ({ attemptId: x.id, attemptNo: x.attemptNo, status: x.status, createdAt: x.createdAt }))
        .sort((x, y) => y.attemptNo - x.attemptNo),
      sections,
      feedback: a!.feedback.map((f) => ({
        round: f.round, interviewerName: f.interviewerName, comment: f.comment, rating: f.rating, outcome: f.outcome, updatedAt: f.updatedAt,
        canEdit: f.authorUsername === u.username && Date.now() - Date.parse(f.updatedAt) < 24 * 3600_000,
      })),
      statusChanges: a!.statusChanges,
    };
    return detail;
  },

  async regenerateCode(id) {
    await delay();
    const u = requireRole('Admin');
    const a = getDb().attempts.find((x) => x.id === id);
    if (!a) fail(404, 'Attempt not found.');
    if (!['Invited', 'InProgress', 'Blocked', 'Expired'].includes(a!.status)) fail(409, 'A code can’t be issued for an attempt that has ended. Re-permit the candidate instead.');
    if (a!.status === 'Expired') setStatus(a!, 'Invited', u.username, 'New access code issued');
    const code = issue(a!);
    audit(u.username, 'RegenerateCode', 'Attempt', a!.id, undefined, { codeExpiresAt: code.expiresAt });
    save();
    return code;
  },

  async changeStatus(id, to, reason, password) {
    await delay();
    const u = requireRole('Admin');
    checkPassword(password);
    if (!reason.trim()) fail(400, 'Enter a reason.');
    const d = getDb();
    const a = d.attempts.find((x) => x.id === id);
    if (!a) fail(404, 'Attempt not found.');
    const before = a!.status;
    setStatus(a!, to, u.username, reason.trim());
    if (to === 'Malpractice') {
      d.sections.filter((s) => s.attemptId === a!.id && s.status === 'InProgress').forEach((s) => closeSection(d, s, 'Malpractice'));
    }
    audit(u.username, to === 'Blocked' ? 'Block' : to === 'Malpractice' ? 'MarkMalpractice' : 'Unlock', 'Attempt', a!.id, { status: before }, { status: to, reason });
    save();
  },

  async repermit(candidateId, reason, password) {
    await delay();
    const u = requireRole('Admin');
    checkPassword(password);
    if (!reason.trim()) fail(400, 'Enter a reason.');
    const d = getDb();
    const last = latestAttempt(candidateId);
    if (!last) fail(404, 'Candidate not found.');
    if (!hasEnded(last!.status)) fail(409, 'The current attempt has not ended yet.');
    const now = new Date().toISOString();
    const a: DbAttempt = {
      id: newId(), candidateId, attemptNo: last!.attemptNo + 1, status: 'Invited', accessCode: '', codeExpiresAt: '',
      createdAt: now, resumeCount: 0, instructionsAccepted: false, feedback: [],
      statusChanges: [{ from: null, to: 'Invited', reason: `Re-permitted: ${reason.trim()}`, changedBy: u.username, changedAt: now }],
    };
    d.attempts.push(a);
    const code = issue(a);
    audit(u.username, 'Repermit', 'Candidate', candidateId, { attemptNo: last!.attemptNo }, { attemptNo: a.attemptNo, reason });
    save();
    return code;
  },

  async saveFeedback(id, round, input) {
    await delay();
    const u = requireRole('Interviewer', 'Admin');
    const d = getDb();
    const a = d.attempts.find((x) => x.id === id);
    if (!a) fail(404, 'Attempt not found.');
    if (!input.comment.trim()) fail(400, 'Enter a comment.');
    if (!input.interviewerName.trim()) fail(400, 'Enter the interviewer’s name.');
    const existing = a!.feedback.find((f) => f.round === round);
    if (existing) {
      if (existing.authorUsername !== u.username) fail(403, 'Only the interviewer who wrote this feedback can edit it.');
      if (Date.now() - Date.parse(existing.updatedAt) > 24 * 3600_000) fail(409, 'Feedback can only be edited within 24 hours.');
    } else if (round > 1 && !a!.feedback.some((f) => f.round === round - 1)) {
      fail(409, `Add Round ${round - 1} feedback first.`);
    }
    const next = { round: round as 1 | 2 | 3, authorUsername: u.username, updatedAt: new Date().toISOString(), ...input, comment: input.comment.trim(), outcome: input.outcome as FeedbackOutcome };
    audit(u.username, existing ? 'EditFeedback' : 'AddFeedback', 'Attempt', `${a!.id}/round${round}`, existing, next);
    a!.feedback = [...a!.feedback.filter((f) => f.round !== round), next].sort((x, y) => x.round - y.round);
    save();
  },

  async deleteFeedback(id, round) {
    await delay();
    const u = requireRole('Interviewer', 'Admin');
    const d = getDb();
    const a = d.attempts.find((x) => x.id === id);
    if (!a) fail(404, 'Attempt not found.');
    const existing = a!.feedback.find((f) => f.round === round);
    if (!existing) fail(404, 'Feedback not found.');
    if (existing!.authorUsername !== u.username) fail(403, 'Only the interviewer who wrote this feedback can delete it.');
    if (Date.now() - Date.parse(existing!.updatedAt) > 24 * 3600_000) fail(409, 'Feedback can only be deleted within 24 hours.');
    const last = Math.max(...a!.feedback.map((f) => f.round));
    if (last > round) fail(409, `Delete round ${last} feedback first.`);
    audit(u.username, 'DeleteFeedback', 'Attempt', `${a!.id}/round${round}`, existing, null);
    a!.feedback = a!.feedback.filter((f) => f.round !== round);
    save();
  },

  async languages() { return getDb().languages; },

  async listSets() {
    await delay();
    requireRole('QuestionAuthor');
    const d = getDb();
    return d.sets.map((s) => ({
      id: s.id, sectionCode: s.section, sectionName: SECTION_NAMES[s.section], languageCode: s.language, languageName: langName(s.language),
      setCode: s.setCode, status: s.status,
      questionCount: d.questions.filter((q) => q.setId === s.id).length,
      timesAssigned: d.sections.filter((x) => x.setId === s.id).length,
    })).sort((x, y) => SECTION_ORDER.indexOf(x.sectionCode) - SECTION_ORDER.indexOf(y.sectionCode) || x.setCode.localeCompare(y.setCode));
  },

  async createSet(input) {
    await delay();
    const u = requireRole('QuestionAuthor');
    const d = getDb();
    if (input.sectionCode === 'TECH' && !input.languageCode) fail(400, 'Technical sets need a language.');
    const language = input.sectionCode === 'TECH' ? input.languageCode : undefined;
    const setCode = input.setCode.trim().toUpperCase()
      || nextSetCode(input.sectionCode, language, d.sets.filter((s) => s.section === input.sectionCode && s.language === language).map((s) => s.setCode));
    if (d.sets.some((s) => s.section === input.sectionCode && s.language === language && s.setCode === setCode)) fail(409, 'A set with this code already exists for this section and language.');
    const s = { id: newId(), section: input.sectionCode, language, setCode, status: 'Active' as const };
    d.sets.push(s);
    audit(u.username, 'CreateSet', 'QuestionSet', s.id, undefined, s);
    save();
    return { id: s.id, sectionCode: s.section, sectionName: SECTION_NAMES[s.section], languageCode: language, languageName: langName(language), setCode, status: s.status, questionCount: 0, timesAssigned: 0 };
  },

  async setStatus(setId, status) {
    await delay();
    const u = requireRole('QuestionAuthor');
    const s = getDb().sets.find((x) => x.id === setId);
    if (!s) fail(404, 'Set not found.');
    audit(u.username, status === 'Retired' ? 'RetireSet' : 'ActivateSet', 'QuestionSet', setId, { status: s!.status }, { status });
    s!.status = status;
    save();
  },

  async listQuestions(setId) {
    await delay();
    requireRole('QuestionAuthor');
    return getDb().questions.filter((q) => q.setId === setId).sort((x, y) => x.questionNo - y.questionNo)
      .map((q): Question => ({ id: q.id, setId: q.setId, questionNo: q.questionNo, versionNo: q.versionNo, text: q.text, answered: q.answered, options: q.options.map(({ label, text, isCorrect }) => ({ label, text, isCorrect })) }));
  },

  async saveQuestion(setId, questionId, input) {
    await delay();
    const u = requireRole('QuestionAuthor');
    const d = getDb();
    const text = input.text.trim();
    if (!text) fail(400, 'Enter the question text.');
    if (input.options.length !== 4 || input.options.some((o) => !o.text.trim())) fail(400, 'Fill in all four options.');
    if (input.options.filter((o) => o.isCorrect).length !== 1) fail(400, 'Mark exactly one option as correct.');
    if (new Set(input.options.map((o) => o.text.trim().toLowerCase())).size !== 4) fail(400, 'Options must all be different.');
    if (d.questions.some((q) => q.setId === setId && q.questionNo === input.questionNo && q.id !== questionId)) fail(409, `Question number ${input.questionNo} is already used in this set.`);
    const options = input.options.map((o, i) => ({ id: newId(), label: 'ABCD'[i], text: o.text.trim(), isCorrect: o.isCorrect }));
    let q = d.questions.find((x) => x.id === questionId);
    if (q) {
      const before = { versionNo: q.versionNo, text: q.text, options: q.options };
      // FR-32: a question that has been answered gets a new version; past answers keep the old one.
      q.versionNo = q.answered ? q.versionNo + 1 : q.versionNo;
      q.text = text; q.options = options; q.questionNo = input.questionNo;
      audit(u.username, 'EditQuestion', 'Question', q.id, before, { versionNo: q.versionNo, text, options });
    } else {
      q = { id: newId(), setId, questionNo: input.questionNo, versionNo: 1, text, options, answered: false };
      d.questions.push(q);
      audit(u.username, 'CreateQuestion', 'Question', q.id, undefined, { text, options });
    }
    save();
    return { id: q.id, setId, questionNo: q.questionNo, versionNo: q.versionNo, text: q.text, answered: q.answered, options: input.options };
  },

  async importQuestions(file, commit) {
    await delay(700);
    const u = requireRole('QuestionAuthor');
    // The mock cannot read Excel; a file name containing "error" shows how a failed validation looks.
    const bad = /error|invalid/i.test(file.name);
    const report = {
      fileName: file.name, rowCount: 24, valid: !bad, committed: false, setsAffected: ['Aptitude / APTS2', 'SQL / SQLS2'],
      errors: bad ? [
        { row: 4, column: 'Answer', message: 'Answer must be a, b, c or d (or 1 to 4, or the exact text of one option).' },
        { row: 9, column: 'Option3', message: 'Option3 duplicates option1.' },
        { row: 15, column: 'Language', message: 'Unknown language “kotlin”. Use c, cpp, jscript, java or python.' },
        { row: 21, column: 'Question no', message: 'Question JS1Q7 already exists. Use the next free question no.' },
      ] : [],
    };
    if (commit) {
      if (bad) fail(400, 'The file has errors. Nothing was imported.');
      report.committed = true;
      audit(u.username, 'ImportQuestions', 'QuestionImport', file.name, undefined, { rows: report.rowCount });
      save();
    }
    return report;
  },

  async downloadImportTemplate() {
    const header = ['Question type', 'Language (if technical)', 'Set no', 'Question no', 'Question', 'Option1', 'Option2', 'Option3', 'Option4', 'Answer'];
    const sample = ['sql', '', '1', '1', 'Which clause filters groups after aggregation?', 'WHERE', 'HAVING', 'GROUP BY', 'ORDER BY', 'b'];
    saveBlob(new Blob([csv([header, sample])], { type: 'text/csv' }), 'question-import-template.csv');
  },

  async dashboard() {
    await delay();
    requireRole('Admin');
    sweep();
    const d = getDb();
    const weeks = new Map<string, number>();
    for (const c of d.candidates) {
      const dt = new Date(c.createdAt);
      dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
      const k = dt.toISOString().slice(0, 10);
      weeks.set(k, (weeks.get(k) ?? 0) + 1);
    }
    const closed = d.sections.filter((s) => s.status === 'Closed');
    const avg = (xs: DbAttemptSection[]) => xs.length ? xs.reduce((s, x) => s + (x.score ?? 0), 0) / xs.length : 0;
    const statusCounts: Partial<Record<AttemptStatus, number>> = {};
    for (const a of d.attempts) statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1;
    const proceeded = (round: number) => d.attempts.filter((a) => a.feedback.some((f) => f.round === round && f.outcome === 'Proceed')).length;
    return {
      candidatesPerWeek: [...weeks].sort().map(([weekStart, count]) => ({ weekStart, count })),
      averageBySection: SECTION_ORDER.map((code) => {
        const xs = closed.filter((s) => s.section === code);
        return { section: SECTION_NAMES[code], average: avg(xs), maxScore: xs[0]?.maxScore ?? 10, attempts: xs.length };
      }),
      averageBySet: d.sets.map((set) => {
        const xs = closed.filter((s) => s.setId === set.id);
        return { setCode: set.setCode, section: SECTION_NAMES[set.section] + (set.language ? ` · ${langName(set.language)}` : ''), average: avg(xs), maxScore: xs[0]?.maxScore ?? 10, attempts: xs.length };
      }).filter((x) => x.attempts > 0),
      passThrough: [
        { stage: 'Registered', count: d.attempts.length },
        { stage: 'Completed test', count: statusCounts.Completed ?? 0 },
        { stage: 'Passed round 1', count: proceeded(1) },
        { stage: 'Passed round 2', count: proceeded(2) },
        { stage: 'Passed round 3', count: proceeded(3) },
      ],
      statusCounts,
    };
  },

  async exportResults(f) {
    await delay();
    requireRole('Admin');
    const rows = search(f);
    const sc = (r: CandidateRow, c: SectionCode) => (r.scores[c] ? `${r.scores[c]!.score}/${r.scores[c]!.maxScore}` : '');
    saveBlob(new Blob([csv([
      ['Candidate', 'Phone', 'Attempt', 'Registered', 'Technical', 'Language', 'SQL', 'Aptitude', 'Flagged', 'Status', 'Round 1', 'Round 2', 'Round 3'],
      ...rows.map((r) => [r.name, r.phone, r.attemptNo, r.registeredAt.slice(0, 10), sc(r, 'TECH'), r.scores.TECH?.languageName, sc(r, 'SQL'), sc(r, 'APT'), r.flagged ? 'Yes' : '', r.status, ...r.roundOutcomes]),
    ])], { type: 'text/csv' }), 'results.csv');
  },

  async downloadCandidateReport() { window.print(); },

  async audit(f) {
    await delay();
    requireRole('SuperAdmin');
    return getDb().audit
      .filter((e) => !f.actor || e.actor.toLowerCase().includes(f.actor.toLowerCase()))
      .filter((e) => !f.entity || e.entity === f.entity)
      .filter((e) => !f.from || e.at.slice(0, 10) >= f.from)
      .filter((e) => !f.to || e.at.slice(0, 10) <= f.to);
  },

  async settings() { return getDb().settings; },

  async listStaff() {
    await delay();
    requireRole('SuperAdmin');
    return getDb().staff.map((s, i) => ({
      id: i + 1, username: s.username, displayName: s.displayName, roles: s.roles,
      isActive: s.isActive !== false, createdAt: new Date(Date.now() - (30 - i) * 86400_000).toISOString(), isLocked: false,
    }));
  },

  async createStaff(input) {
    await delay();
    const u = requireRole('SuperAdmin');
    checkPassword(input.confirmPassword);
    const d = getDb();
    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(input.username)) fail(400, 'Username must be 3 to 64 characters: letters, numbers, dot, dash or underscore.');
    if (d.staff.some((s) => s.username === input.username.toLowerCase())) fail(409, 'That username is already taken.');
    if (!input.displayName.trim()) fail(400, 'Enter a display name.');
    if (!input.roles.length) fail(400, 'Give the account at least one role.');
    if (input.password.length < 12) fail(400, 'The password must be at least 12 characters.');
    d.staff.push({ username: input.username.toLowerCase(), displayName: input.displayName.trim(), roles: input.roles });
    audit(u.username, 'CreateStaff', 'StaffUser', input.username, undefined, { username: input.username, roles: input.roles });
    save();
    return (await mockStaffApi.listStaff()).find((s) => s.username === input.username.toLowerCase())!;
  },

  async updateStaff(id, input) {
    await delay();
    const u = requireRole('SuperAdmin');
    checkPassword(input.confirmPassword);
    const target = getDb().staff[id - 1];
    if (!target) fail(404, 'Account not found.');
    if (target!.username === u.username && (!input.isActive || !input.roles.includes('SuperAdmin'))) fail(409, 'You can’t remove your own super admin access.');
    if (!input.roles.length) fail(400, 'Give the account at least one role.');
    audit(u.username, 'UpdateStaff', 'StaffUser', target!.username, { roles: target!.roles }, { roles: input.roles, isActive: input.isActive });
    Object.assign(target!, { displayName: input.displayName.trim(), roles: input.roles, isActive: input.isActive });
    save();
    return (await mockStaffApi.listStaff())[id - 1];
  },

  async resetStaffPassword(id, newPassword, confirmPassword) {
    await delay();
    const u = requireRole('SuperAdmin');
    checkPassword(confirmPassword);
    if (newPassword.length < 12) fail(400, 'The password must be at least 12 characters.');
    audit(u.username, 'ResetPassword', 'StaffUser', getDb().staff[id - 1]?.username ?? id);
    save();
  },

  async changeOwnPassword(currentPassword, newPassword) {
    await delay();
    currentStaff();
    if (!currentPassword) fail(403, 'Your current password is not correct.');
    if (newPassword.length < 12) fail(400, 'The password must be at least 12 characters.');
    const u = currentStaff();
    u.passwordChangedAt = new Date().toISOString();
    audit(u.username, 'ChangeOwnPassword', 'StaffUser', u.username);
    save();
  },

  async getReadiness() {
    await delay(100);
    currentStaff();
    const { ready, languages } = readiness();
    const sections = SECTION_ORDER.map((code) => ({ code, name: SECTION_NAMES[code], ready: ready.has(code), languages: code === 'TECH' ? languages.map((l) => l.name) : [] }));
    return { minQuestionsPerSet: getDb().settings.minQuestionsPerSet, allReady: sections.every((s) => s.ready), sections };
  },

  async getProfile() {
    await delay();
    const u = currentStaff();
    return {
      username: u.username, displayName: u.displayName, roles: u.roles,
      createdAt: new Date(Date.now() - 30 * 864e5).toISOString(),
      lastSignInAt: u.lastSignInAt ?? null, previousSignInAt: u.previousSignInAt ?? null, passwordChangedAt: u.passwordChangedAt ?? null,
      recentActivity: getDb().audit.filter((a) => a.actor === u.username).slice(0, 10)
        .map((a) => ({ action: a.action, entityName: a.entity, entityId: a.entityId, at: a.at })),
    };
  },

  async updateProfile(displayName) {
    await delay();
    const u = currentStaff();
    const name = displayName.trim();
    if (!name || name.length > 100) fail(400, 'Enter a display name of up to 100 characters.');
    if (name !== u.displayName) {
      audit(u.username, 'UpdateOwnProfile', 'StaffUser', u.username, { displayName: u.displayName }, { displayName: name });
      u.displayName = name;
      save();
    }
    return mockStaffApi.getProfile();
  },
};
