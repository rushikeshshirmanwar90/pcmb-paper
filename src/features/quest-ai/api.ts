import { api, apiWithStatus } from '@/services/api-client';
import { waitForJob, type Explanation, type Preparing } from '@/features/ai-learning/api';

// Quest AI after a test (papers/questAI.md): the student's topics from one test, the
// explanation of each question they got wrong, and the class view for teachers. The server
// classifies (plain code) and prepares the AI text in the background; the app only shows it.

export type QuestLevel = 'weak' | 'getting-there' | 'strong' | 'not-enough';
export type AiLevel = 'Foundation' | 'Developing' | 'Proficient';
export type Availability = 'ready' | 'preparing' | 'on-request' | 'off';

export interface InsightTopic {
  key: string;
  subject: string;
  chapter: string;
  topic: string;
  label: string;
  /** The Learn page id; null when the topic can't be opened there. */
  cell: string | null;
  thisTest: { level: QuestLevel; label: string; asked: number; answered: number; correct: number; accuracy: number | null; shown: number | null; notAttempted: boolean };
  overall: { level: QuestLevel; label: string; answered: number; accuracy: number | null };
  /** "Weak in this test · Getting there overall". */
  line: string;
  explainLevel: AiLevel | null;
  mode: 'simpler' | 'example' | 'detailed';
  action: 'study' | 'practise' | 'go-deeper' | 'check';
  wrong: number[];
  skipped: number[];
  explanation: { status: Availability; contentId: string | null };
  mistakes: { index: number; ready: boolean }[];
}

export interface TestInsights {
  testId: string;
  title: string;
  /** background: prepared ahead; on-request: made when asked; off: no AI on this server. */
  ai: 'background' | 'on-request' | 'off';
  /** They will get a "Your study plan is ready" notification. Older servers don't say: none is promised. */
  willNotify?: boolean;
  topics: InsightTopic[];
  counts: Record<QuestLevel, number>;
}

export type QuestionExplanation = Explanation & { contentId?: string; byOption?: Record<string, string> };
export type MistakeAnswer =
  | { status: 'ready'; contentId: string; explanation: QuestionExplanation; correctAnswer: string; chosen: string | null; chosenWhy: string | null; byOption: Record<string, string> }
  | { status: 'unavailable'; reason: string };

export interface ClassTopic {
  subject: string;
  chapter: string;
  topic: string;
  label: string;
  level: QuestLevel;
  levelLabel: string;
  accuracy: number | null;
  shown: number | null;
  weakStudents: number;
  questions: { index: number; questionText: string; options: Record<string, string>; correctAnswer: string; chosen: Record<string, number>; skipped: number }[];
  notes: null | ({ status: 'ready'; id: string } & Explanation) | { status: Exclude<Availability, 'ready'> };
  /** What students are given to read on this topic, from their study plans. Older servers send none. */
  studentExplanations?: TopicExplanationRef[];
}
/** One explanation students are given: jobId opens it once it is written, contentId (then) names it for feedback and Hide. */
export interface TopicExplanationRef {
  jobId: string;
  contentId?: string;
  level: string | null;
  mode: 'simpler' | 'example' | 'detailed';
  /** How many students' study plans point at it. */
  students: number;
  status: Availability;
}
export interface ClassInsights {
  testId: string;
  title: string;
  students: number;
  ai: 'background' | 'on-request' | 'off';
  topics: ClassTopic[];
}

export const LEVEL_TONE: Record<QuestLevel, 'danger' | 'warning' | 'success' | 'neutral'> = { weak: 'danger', 'getting-there': 'warning', strong: 'success', 'not-enough': 'neutral' };
export const GROUP_TITLE: Record<QuestLevel, string> = { weak: 'Weak', 'getting-there': 'Getting there', strong: 'Strong', 'not-enough': 'Not enough yet' };

export const questApi = {
  testInsights: (testId: string) => api<TestInsights>(`/tests/${testId}/insights`),
  classInsights: (testId: string) => api<ClassInsights>(`/tests/${testId}/insights`),
  /** A stored topic explanation, as students read it (teachers open it from the class's topics). */
  async topicExplanation(id: string): Promise<Explanation> {
    const s = await api<{ status: string; explanation?: Explanation }>(`/ai-learning/jobs/${encodeURIComponent(id)}`);
    if (s.status !== 'ready' || !s.explanation) throw new Error('This explanation is being written again. Try again later.');
    return s.explanation;
  },
  /** A wrong question's explanation; a queued one is polled until ready (onWaiting: place in line). */
  async mistake(testId: string, index: number, signal?: AbortSignal, onWaiting?: (position: number | null) => void): Promise<MistakeAnswer> {
    const path = `/tests/${testId}/questions/${index}/explanation`;
    const first = await apiWithStatus<MistakeAnswer | Preparing>(path, { signal, timeoutMs: 330_000 });
    if (first.status !== 202) return first.data as MistakeAnswer;
    const accepted = first.data as Preparing;
    await waitForJob<unknown>(accepted.jobId, accepted.position, signal, onWaiting);
    // Ready now: read it through the test, which adds the student's own option.
    return api<MistakeAnswer>(path, { signal });
  },
};

export { explanationName, learnFromTestHref, preparingText, scoreLine, testIdFrom } from './links';
