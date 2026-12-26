import { api, ApiError, apiWithStatus } from '@/services/api-client';
import { localLearningDemo } from './config';

export type LearningState = 'strong' | 'developing' | 'weak' | 'not studied' | 'needs diagnosis';
export type Student = { studentId: string; examVersion: string; standard: string; scenario: string; synthetic: boolean };
export type Stats = {
  asked: number; attempted: number; correct: number; wrong: number; skipped: number;
  accuracy: number | null; mastery: number | null; confidence: number; classification: LearningState;
  trend: string; improvement: number | null; distinctQuestions: number; assessmentCount: number;
};
export type Area = Stats & { key: string; subject: string; chapter?: string; topic?: string; subtopic?: string };
export type Recommendation = { key: string; subject: string; topic: string; subtopic: string; accuracy: number | null; classification: LearningState; priority: string; score: number; reason: string; action: string; availableQuestions: number | null; bankAvailability: string };
export type History = Stats & { assessmentId: string; at: string };
export type Mistake = { key: string; subject: string; topic: string; subtopic: string; incorrect: number; category: string; repeatedQuestions: { sourceId: string; count: number }[]; attempts: { sourceId: string; at: string; questionText: string; selected: string }[] };
export type Profile = {
  student: Student; summary: Stats; subjects: Area[]; topics: Area[]; subtopics: Area[];
  strongAreas: Area[]; weakAreas: Area[]; notStudiedAreas: Area[]; needsDiagnosisAreas: Area[];
  recommendations: Recommendation[]; revisionRecommendations: Recommendation[]; history: History[];
  coverage: { total: number; encountered: number; sufficientEvidence: number; scope: string };
};

export type StudyArea = {
  key: string; title: string; subject: string; chapter: string; topic: string; standard: string;
  priority: 'Focus first' | 'Practice next' | 'Revise soon' | 'Doing well' | 'Not yet studied' | 'Needs assessment';
  reason: string; level: string | null; understanding: { name: 'Foundation' | 'Developing' | 'Proficient' | 'Advanced'; hint: string } | null; next: string; trend: string; repeated: boolean; hasMistakes: boolean;
  lastEvidenceAt: string | null; examNote: string; foundation: boolean;
  progress?: { attempted: number; correct: number; mistakes: number };
  /** Which way recent answers moved; null with too few answers. Older servers leave it out (only `trend` says it). */
  movement?: 'improving' | 'declining' | 'stable' | null;
  /** Weak in the student's latest test (Quest AI), so it comes first. */
  fromTest?: { testId: string; title: string } | null;
};
export type StudyStep = { id: string; cell: string | null; label: string; title: string; reason: string; action: string; kind: string };
export type SubjectOverview = { subject: string; trend: string; strengths: string[]; attention: string[]; unattempted: string[]; needsAssessment: string[]; next: string | null; hasEvidence: boolean };
export type Companion = {
  student: Student; exam: 'JEE' | 'NEET' | null; asOf: string; starting: boolean; message: string; trend: string;
  priorities: StudyArea[]; areas: StudyArea[]; roadmap: StudyStep[]; subjects: SubjectOverview[];
  recent: { at: string; text: string }[];
};
export type Diagnostic = { mode: 'demo' | 'personal'; subjects: { subject: string; ready: boolean }[] };
export type Activity = {
  area: StudyArea; mode: 'demo' | 'personal'; available: boolean; assessmentAvailable?: boolean; note: string;
  place?: { subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology'; standard: string; chapter: string; topic: string | null } | null;
  questions?: { id: string; questionText: string; optionA: string; optionB: string; optionC: string; optionD: string; answerType: string; correctAnswer?: string; explanation?: string; diagramUrls?: string[]; optionDiagramUrls?: { A: string[]; B: string[]; C: string[]; D: string[] } }[];
};

let demoSession: Promise<{ token: string; expiresAt: number }> | undefined;
async function sessionForDemo() {
  const session = await (demoSession ??= api<{ token: string; expiresAt: number }>('/ai-learning/demo/session', {
    method: 'POST', auth: false, headers: { 'X-AI-Learning-Local': '1' },
  }).catch(error => { demoSession = undefined; throw error; }));
  if (session.expiresAt <= Date.now() + 1000) { demoSession = undefined; return sessionForDemo(); }
  return session;
}
type Call = { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal; timeoutMs?: number };
async function labCall<T>(path: string, { method = 'GET', body, signal, timeoutMs }: Call): Promise<T> {
  // A signed-in student's own profile always uses the normal login, even in a local demo build.
  if (path.startsWith('students/me/')) return api<T>(`/ai-learning/me/${path.slice('students/me/'.length)}`, { method, body, signal, timeoutMs });
  if (!localLearningDemo) throw Error('Synthetic profiles are available only in local development.');
  // A short-lived, synthetic-only session is obtained at runtime. No server
  // secret, MongoDB credential, or privileged development token is bundled.
  const session = await sessionForDemo();
  try {
    return await api<T>(`/ai-learning/${path}`, { method, body, signal, timeoutMs, auth: false, headers: { Authorization: `Bearer ${session.token}` } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) demoSession = undefined;
    throw error;
  }
}
export const labGet = <T,>(path: string, signal: AbortSignal) => labCall<T>(path, { signal });
export type ExplainMode = 'simpler' | 'example' | 'detailed';
/** An explanation's headed part, as the server parsed it from the model's reply (see explanation-view.tsx). */
export type ExplanationSectionKind = 'summary' | 'idea' | 'example' | 'formula' | 'points' | 'terms' | 'steps' | 'problem' | 'given' | 'answer' | 'mistakes' | 'tip' | 'remember' | 'other';
export type ExplanationBlock =
  | { type: 'text'; text: string }
  | { type: 'bullets'; items: { label?: string; text: string }[] }
  | { type: 'steps'; items: string[] }
  | { type: 'formula'; tex: string };
export type ExplanationSection = { title: string; kind: ExplanationSectionKind; blocks: ExplanationBlock[] };
/**
 * grounded: built on a confirmed textbook section (named by source); otherwise a general explanation. Older servers send neither flag nor a missing source.
 * sections: the explanation laid out in headed parts; older servers send only text.
 */
export type Explanation = { mode: ExplainMode; text: string; sections?: ExplanationSection[]; notice: string; generated: true; grounded?: boolean; source?: { standard: string; subject: string; chapter: string; chapterNumber: string; topic: string; topicNumber: string; subtopic?: string }; contentId?: string };

/** The server took the request and is preparing it in the background (Quest AI). position: place in line, 0 while it is being written. */
export type Preparing = { status: 'preparing'; jobId: string; position: number | null };
type JobStatus<T> = { status: 'ready'; explanation: T } | Preparing | { status: 'failed' };

export const POLL_MS = 3000;
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new ApiError(0, 'Cancelled.')); }, { once: true });
  });

/** Polls a queued explanation every 3 s until it is ready (or failed), reporting its place in line. */
export async function waitForJob<T>(jobId: string, position: number | null, signal?: AbortSignal, onWaiting?: (position: number | null) => void): Promise<T> {
  onWaiting?.(position);
  for (;;) {
    await sleep(POLL_MS, signal);
    const s = await api<JobStatus<T>>(`/ai-learning/jobs/${encodeURIComponent(jobId)}`, { signal });
    if (s.status === 'ready') return s.explanation;
    if (s.status === 'failed') throw new ApiError(503, "We couldn't write this explanation just now. Try again later, or use your class notes.");
    onWaiting?.(s.position);
  }
}

/**
 * A topic's explanation. A signed-in student's request asks the server not to wait on the model
 * (Prefer: respond-async): a stored one comes at once, a new one is queued and polled. level: this
 * topic's level from a test, used by the server only while the student's overall level isn't known.
 * Synthetic demo profiles keep the older single request, which waits (longer than the server's own
 * five-minute generation limit, so the server decides when it has failed).
 */
export async function labExplain(studentId: string, cell: string, mode: ExplainMode, signal?: AbortSignal, opts: { level?: string | null; onWaiting?: (position: number | null) => void } = {}): Promise<Explanation> {
  if (studentId !== 'me') return labCall<Explanation>(`students/${studentId}/explain`, { method: 'POST', body: { cell, mode }, signal, timeoutMs: 330_000 });
  const first = await apiWithStatus<Explanation | Preparing>('/ai-learning/me/explain', {
    method: 'POST',
    body: { cell, mode, ...(opts.level ? { level: opts.level } : {}) },
    headers: { Prefer: 'respond-async' },
    signal,
    timeoutMs: 330_000,
  });
  if (first.status !== 202) return first.data as Explanation;
  const accepted = first.data as Preparing;
  return waitForJob<Explanation>(accepted.jobId, accepted.position, signal, opts.onWaiting);
}

/** Helpful or not, on any AI text (Quest AI quality loop). One vote per person; a new one replaces it. */
export type FeedbackKind = 'topic' | 'question' | 'teacher';
export type FeedbackReason = 'wrong' | 'confusing' | 'too-long' | 'too-basic' | 'off-topic' | 'other';
export const sendFeedback = (contentId: string, kind: FeedbackKind, helpful: boolean, reason: FeedbackReason | null = null) =>
  api<{ ok: true }>('/ai-learning/feedback', { method: 'POST', body: { contentId, kind, helpful, reason } });

/** A teacher hides a bad AI text: it is gone for every student at once and a new one is made. */
export const hideContent = (contentId: string, kind: FeedbackKind, extra: { reason?: string; testId?: string; index?: number } = {}) =>
  api<{ hidden: true; requeued: boolean }>(`/ai-learning/content/${encodeURIComponent(contentId)}/hide`, { method: 'POST', body: { kind, ...extra } });
