// Calls to the ASP.NET Core API, following the API outline in the design doc.
import { api, download, json } from './client';
import type { CandidateApi, StaffApi } from './index';
import type { CandidateFilters } from './types';

const query = (params: Record<string, unknown>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '' && v !== false) q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
};
const filterQuery = (f: CandidateFilters) => query({ ...f });

export const realCandidateApi: CandidateApi = {
  signIn: (phone, accessCode) => api('/candidate/session', json({ phone, accessCode })),
  signOut: () => api('/candidate/session', { method: 'DELETE' }),
  getAttempt: () => api('/candidate/attempt'),
  getProfile: () => api('/candidate/profile'),
  acceptInstructions: () => api('/candidate/attempt/instructions', { method: 'POST' }),
  startSection: (section, language) => api('/candidate/sections', json({ section, language })),
  getCurrent: (id) => api(`/candidate/sections/${id}/current`),
  saveResponse: (id, attemptQuestionId, optionId) =>
    api(`/candidate/sections/${id}/responses`, json({ attemptQuestionId, optionId })),
  sendEvents: (id, events) =>
    api(`/candidate/sections/${id}/events`, { ...json({ events }), keepalive: true }),
  finishSection: (id) => api(`/candidate/sections/${id}/finish`, { method: 'POST' }),
};

export const realStaffApi: StaffApi = {
  signIn: (username, password) => api('/staff/session', json({ username, password })),
  me: () => api('/staff/session'),
  signOut: () => api('/staff/session', { method: 'DELETE' }),

  searchCandidates: (f) => api(`/staff/candidates${filterQuery(f)}`),
  registerCandidate: (input) => api('/staff/candidates', json(input)),
  updateCandidate: (candidateId, input) => api(`/staff/candidates/${candidateId}`, { method: 'PUT', body: JSON.stringify(input) }),
  getAttempt: (id) => api(`/staff/attempts/${id}`),
  regenerateCode: (id) => api(`/staff/attempts/${id}/access-code`, { method: 'POST' }),
  changeStatus: (id, to, reason, password) => api(`/staff/attempts/${id}/status`, json({ to, reason, password })),
  repermit: (candidateId, reason, password) => api(`/staff/candidates/${candidateId}/attempts`, json({ reason, password })),
  saveFeedback: (id, round, input) =>
    api(`/staff/attempts/${id}/feedback/${round}`, { method: 'PUT', body: JSON.stringify(input) }),
  deleteFeedback: (id, round) => api(`/staff/attempts/${id}/feedback/${round}`, { method: 'DELETE' }),

  languages: () => api('/staff/languages'),
  listSets: () => api('/staff/question-sets'),
  createSet: (input) => api('/staff/question-sets', json(input)),
  setStatus: (id, status) => api(`/staff/question-sets/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }),
  listQuestions: (setId) => api(`/staff/questions${query({ setId })}`),
  saveQuestion: (setId, questionId, input) =>
    questionId
      ? api(`/staff/questions/${questionId}`, { method: 'PUT', body: JSON.stringify({ setId, ...input }) })
      : api('/staff/questions', json({ setId, ...input })),
  importQuestions: (file, commit) => {
    const body = new FormData();
    body.append('file', file);
    return api(`/staff/question-imports${commit ? '?commit=true' : ''}`, { method: 'POST', body });
  },
  downloadImportTemplate: () =>
    download('/staff/question-imports/template', 'question-import-template.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),

  dashboard: () => api('/staff/reports/dashboard'),
  exportResults: (f) =>
    download(`/staff/reports/results${filterQuery(f)}`, 'results.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
  downloadCandidateReport: (id) => download(`/staff/attempts/${id}/report.pdf`, `attempt-${id}.pdf`, 'application/pdf'),
  audit: (f) => api(`/staff/audit${query(f)}`),
  settings: () => api('/staff/settings'),

  listStaff: () => api('/staff/users'),
  createStaff: (input) => api('/staff/users', json(input)),
  updateStaff: (id, input) => api(`/staff/users/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  resetStaffPassword: (id, newPassword, confirmPassword) => api(`/staff/users/${id}/password`, json({ newPassword, confirmPassword })),
  changeOwnPassword: (currentPassword, newPassword) => api('/staff/session/password', json({ currentPassword, newPassword })),
  getProfile: () => api('/staff/profile'),
  getReadiness: () => api('/staff/readiness'),
  getCandidate: (candidateId) => api(`/staff/candidates/${candidateId}`),
  unlockCandidate: (candidateId) => api(`/staff/candidates/${candidateId}/unlock`, { method: 'POST' }),
  uploadCandidateCv: (candidateId, file) => {
    const body = new FormData();
    body.append('file', file);
    return api(`/staff/candidates/${candidateId}/cv`, { method: 'POST', body });
  },
  downloadCandidateCv: (candidateId, fileName) => download(`/staff/candidates/${candidateId}/cv`, fileName, '*/*'),
  deleteCandidateCv: (candidateId) => api(`/staff/candidates/${candidateId}/cv`, { method: 'DELETE' }),
  updateProfile: (displayName) => api('/staff/profile', { method: 'PUT', body: JSON.stringify({ displayName }) }),
};
