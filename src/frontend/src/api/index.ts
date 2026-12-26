import type {
  AttemptDetail, AttemptStatus, AuditEntry, CandidateAttempt, CandidateFilters, CandidateRow, CurrentQuestion,
  CreateStaffInput, DashboardData, StaffAccount, UpdateStaffInput, FeedbackInput, ImportReport, IssuedCode, Language, ProctorEvent, Question, QuestionInput,
  QuestionSet, Readiness, RegisterCandidate, CandidateOwnProfile, StaffCandidateProfile, CandidateCv, SectionCode, Settings, StaffProfile, StaffUser,
} from './types';
import { realCandidateApi, realStaffApi } from './real';
import { mockCandidateApi, mockStaffApi } from './mock/mockApi';

export interface CandidateApi {
  signIn(phone: string, accessCode: string): Promise<void>;
  signOut(): Promise<void>;
  getAttempt(): Promise<CandidateAttempt>;
  getProfile(): Promise<CandidateOwnProfile>;
  acceptInstructions(): Promise<void>;
  startSection(section: SectionCode, language?: string): Promise<{ attemptSectionId: number }>;
  getCurrent(attemptSectionId: number): Promise<CurrentQuestion>;
  saveResponse(attemptSectionId: number, attemptQuestionId: number, optionId: number | null): Promise<void>;
  sendEvents(attemptSectionId: number, events: ProctorEvent[]): Promise<void>;
  finishSection(attemptSectionId: number): Promise<void>;
}

export interface StaffApi {
  signIn(username: string, password: string): Promise<StaffUser>;
  me(): Promise<StaffUser>;
  signOut(): Promise<void>;

  searchCandidates(filters: CandidateFilters): Promise<CandidateRow[]>;
  registerCandidate(input: RegisterCandidate): Promise<IssuedCode>;
  updateCandidate(candidateId: number, input: RegisterCandidate): Promise<{ id: number; name: string; phone: string; email: string | null }>;
  getAttempt(attemptId: number): Promise<AttemptDetail>;
  regenerateCode(attemptId: number): Promise<IssuedCode>;
  changeStatus(attemptId: number, to: AttemptStatus, reason: string, password: string): Promise<void>;
  repermit(candidateId: number, reason: string, password: string): Promise<IssuedCode>;
  saveFeedback(attemptId: number, round: number, input: FeedbackInput): Promise<void>;
  deleteFeedback(attemptId: number, round: number): Promise<void>;

  languages(): Promise<Language[]>;
  listSets(): Promise<QuestionSet[]>;
  createSet(input: { sectionCode: SectionCode; languageCode?: string; setCode: string }): Promise<QuestionSet>;
  setStatus(setId: number, status: 'Active' | 'Retired'): Promise<void>;
  listQuestions(setId: number): Promise<Question[]>;
  saveQuestion(setId: number, questionId: number | null, input: QuestionInput): Promise<Question>;
  importQuestions(file: File, commit: boolean): Promise<ImportReport>;
  downloadImportTemplate(): Promise<void>;

  dashboard(): Promise<DashboardData>;
  exportResults(filters: CandidateFilters): Promise<void>;
  downloadCandidateReport(attemptId: number): Promise<void>;
  audit(filters: { actor?: string; entity?: string; from?: string; to?: string }): Promise<AuditEntry[]>;
  settings(): Promise<Settings>;

  listStaff(): Promise<StaffAccount[]>;
  createStaff(input: CreateStaffInput): Promise<StaffAccount>;
  updateStaff(id: number, input: UpdateStaffInput): Promise<StaffAccount>;
  resetStaffPassword(id: number, newPassword: string, confirmPassword: string): Promise<void>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<void>;
  getProfile(): Promise<StaffProfile>;
  getReadiness(): Promise<Readiness>;
  getCandidate(candidateId: number): Promise<StaffCandidateProfile>;
  unlockCandidate(candidateId: number): Promise<void>;
  uploadCandidateCv(candidateId: number, file: File): Promise<CandidateCv>;
  downloadCandidateCv(candidateId: number, fileName: string): Promise<void>;
  deleteCandidateCv(candidateId: number): Promise<void>;
  updateProfile(displayName: string): Promise<StaffProfile>;
}

/**
 * Sample data runs in the browser until the backend endpoints exist.
 * Set VITE_USE_MOCKS=false (in .env.local) to call the real API instead.
 */
export const usingMocks = import.meta.env.VITE_USE_MOCKS !== 'false';

export const candidateApi: CandidateApi = usingMocks ? mockCandidateApi : realCandidateApi;
export const staffApi: StaffApi = usingMocks ? mockStaffApi : realStaffApi;
