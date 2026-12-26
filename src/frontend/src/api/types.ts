// Shapes exchanged with the API (/api/v1). Enum values match CandidateAssessment.Domain.Enums.

export type StaffRole = 'SuperAdmin' | 'Admin' | 'QuestionAuthor' | 'Interviewer';
export type AttemptStatus = 'Invited' | 'InProgress' | 'Completed' | 'Blocked' | 'Expired' | 'Malpractice';
export type SectionCode = 'TECH' | 'SQL' | 'APT';
export type SectionCloseReason = 'Finished' | 'TimeUp' | 'ClosedByAdmin' | 'Malpractice';
export type SetStatus = 'Active' | 'Retired';
export type FeedbackOutcome = 'Proceed' | 'Hold' | 'Reject';
export type ProctorEventType =
  | 'TabHidden' | 'TabVisible' | 'WindowResized' | 'BackNavigation' | 'CopyPaste' | 'FullScreenExit' | 'ScreenshotKey' | 'FocusLost';

export interface Language { code: string; name: string }

/** API errors carry a status and a message that is safe to show. */
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------------------------------------------------------------- candidate

export interface CandidateSectionState {
  code: SectionCode;
  name: string;
  state: 'NotStarted' | 'InProgress' | 'Completed';
  attemptSectionId?: number;
  languageName?: string;
  /** False when no question set is ready for this section, so it can't be started yet. */
  available: boolean;
}

/** Staff: can candidates take every section right now? */
export interface Readiness {
  minQuestionsPerSet: number;
  allReady: boolean;
  sections: { code: SectionCode; name: string; ready: boolean; languages: string[] }[];
}

/** GET /candidate/attempt */
export interface CandidateAttempt {
  candidateName: string;
  instructionsAccepted: boolean;
  timeLimitMinutes: number;
  questionsPerSection: number;
  allowSkipping: boolean;
  sections: CandidateSectionState[];
  languages: Language[];
}

/** GET /candidate/sections/{id}/current. The correct option is never part of this. */
export interface CurrentQuestion {
  sectionDone: boolean;
  sectionName: string;
  languageName?: string;
  secondsLeft: number;
  total: number;
  answered: number;
  allowSkipping: boolean;
  question?: {
    attemptQuestionId: number;
    position: number;
    text: string;
    options: { id: number; text: string }[];
  };
}

export interface ProctorEvent { type: ProctorEventType; occurredAt: string; detail?: string }

// ---------------------------------------------------------------- staff

export interface StaffUser { username: string; displayName: string; roles: StaffRole[] }

export interface ProfileActivity { action: string; entityName: string; entityId: string | null; at: string }
export interface StaffProfile {
  username: string; displayName: string; roles: StaffRole[]; createdAt: string;
  lastSignInAt: string | null; previousSignInAt: string | null; passwordChangedAt: string | null;
  recentActivity: ProfileActivity[];
}

/** Staff view of one candidate and all their attempts (each attempt is a candidate-list row). */
export interface StaffCandidateProfile {
  id: number; name: string; phone: string; email: string | null; registeredAt: string; registeredBy: string;
  isLocked: boolean; lockedUntil: string | null; failedSignIns: number; attempts: CandidateRow[];
  referral: ReferralSource | null; referredBy: string | null; cv: CandidateCv | null;
  /** Proctoring events across all attempts (left tab, back, copy/paste, left full screen, resized). */
  proctorEvents: number;
  /** An attempt is flagged when the candidate leaves the tab more than this many times in a section. */
  flagThreshold: number;
}

export interface StaffAccount { id: number; username: string; displayName: string; roles: StaffRole[]; isActive: boolean; createdAt: string; isLocked: boolean }
export interface CreateStaffInput { username: string; displayName: string; password: string; roles: StaffRole[]; confirmPassword: string }
export interface UpdateStaffInput { displayName: string; roles: StaffRole[]; isActive: boolean; confirmPassword: string }

/** The candidate's own profile: read-only, masked contact details, no scores. */
export interface CandidateOwnProfile {
  name: string; phoneMasked: string; emailMasked: string | null; attemptNo: number; status: AttemptStatus;
  registeredAt: string; codeExpiresAt: string; instructionsAccepted: boolean; timeLimitMinutes: number;
  sections: CandidateSectionState[];
}

export interface SectionScore { score: number; maxScore: number; languageName?: string }

export interface CandidateRow {
  candidateId: number;
  attemptId: number;
  attemptNo: number;
  name: string;
  phone: string;
  email?: string;
  status: AttemptStatus;
  registeredAt: string;
  codeExpiresAt: string;
  scores: Partial<Record<SectionCode, SectionScore>>;
  flagged: boolean;
  resumeCount: number;
  roundOutcomes: (FeedbackOutcome | null)[];
}

export interface CandidateFilters {
  q?: string;
  status?: AttemptStatus | '';
  from?: string;
  to?: string;
  language?: string;
  flaggedOnly?: boolean;
  minScore?: number;
}

/** How the candidate heard about the opening. */
export type ReferralSource = "EmployeeReferral" | "JobPortal" | "CompanyWebsite" | "LinkedIn" | "CampusDrive" | "Consultancy" | "WalkIn" | "Other";

export interface RegisterCandidate { name: string; phone: string; email?: string; referral?: ReferralSource; referredBy?: string }

/** The CV on file for a candidate. The file itself is downloaded separately. */
export interface CandidateCv { fileName: string; sizeBytes: number; uploadedAt: string }

/** Returned once when a code is issued. The code is never retrievable again. */
export interface IssuedCode { candidateId: number; attemptId: number; accessCode: string; expiresAt: string }

export interface AnswerReview {
  position: number;
  text: string;
  versionNo: number;
  options: { id: number; label: string; text: string; isCorrect: boolean }[];
  chosenOptionId: number | null;
  answeredAt?: string;
}

export interface SectionResult {
  attemptSectionId: number;
  code: SectionCode;
  name: string;
  languageName?: string;
  setCode: string;
  status: 'InProgress' | 'Closed';
  startedAt: string;
  deadlineAt: string;
  finishedAt?: string;
  closeReason?: SectionCloseReason;
  score?: number;
  maxScore: number;
  flagged: boolean;
  proctorCounts: Partial<Record<ProctorEventType, number>>;
  events: ProctorEvent[];
  answers: AnswerReview[];
}

export interface Feedback {
  round: 1 | 2 | 3;
  interviewerName: string;
  comment: string;
  rating?: number;
  outcome: FeedbackOutcome;
  updatedAt: string;
  canEdit: boolean;
}

export interface StatusChange { from: AttemptStatus | null; to: AttemptStatus; reason?: string; changedBy: string; changedAt: string }

export interface AttemptDetail {
  attemptId: number;
  attemptNo: number;
  status: AttemptStatus;
  codeExpiresAt: string;
  resumeCount: number;
  createdAt: string;
  candidate: { id: number; name: string; phone: string; email?: string };
  otherAttempts: { attemptId: number; attemptNo: number; status: AttemptStatus; createdAt: string }[];
  sections: SectionResult[];
  feedback: Feedback[];
  statusChanges: StatusChange[];
}

export interface FeedbackInput { interviewerName: string; comment: string; rating?: number; outcome: FeedbackOutcome }

export interface QuestionSet {
  id: number;
  sectionCode: SectionCode;
  sectionName: string;
  languageCode?: string;
  languageName?: string;
  setCode: string;
  status: SetStatus;
  questionCount: number;
  timesAssigned: number;
}

export interface QuestionOption { label: string; text: string; isCorrect: boolean }

export interface Question {
  id: number;
  setId: number;
  questionNo: number;
  versionNo: number;
  text: string;
  options: QuestionOption[];
  answered: boolean;
}

export interface QuestionInput { questionNo: number; text: string; options: QuestionOption[] }

export interface ImportReport {
  fileName: string;
  rowCount: number;
  valid: boolean;
  committed: boolean;
  errors: { row: number; column?: string; message: string }[];
  setsAffected: string[];
}

export interface DashboardData {
  candidatesPerWeek: { weekStart: string; count: number }[];
  averageBySection: { section: string; average: number; maxScore: number; attempts: number }[];
  averageBySet: { setCode: string; section: string; average: number; maxScore: number; attempts: number }[];
  passThrough: { stage: string; count: number }[];
  statusCounts: Partial<Record<AttemptStatus, number>>;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export interface Settings {
  sectionTimeLimitMinutes: number;
  minQuestionsPerSet: number;
  tabSwitchFlagThreshold: number;
  allowSkipping: boolean;
  allowedResumes: number;
  accessCodeExpiryHours: number;
}
