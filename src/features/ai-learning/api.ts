export type LearningState = 'strong' | 'developing' | 'weak' | 'not studied' | 'needs diagnosis';
export type Student = { studentId: string; examVersion: string; standard: string; scenario: string; synthetic: true };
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

export async function labGet<T>(path: string, signal: AbortSignal): Promise<T> {
  if (!__DEV__ || process.env.EXPO_PUBLIC_AI_LAB_ENABLED !== 'true') throw Error('AI Learning is available only in the local development lab.');
  // Fixed loopback endpoint; no credentials or server token enter the app bundle.
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 8000);
  try {
    const response = await fetch(`http://127.0.0.1:4318/api/ai-lab/${path}`, { signal: controller.signal });
    if (!response.ok) throw Error(response.status === 503 ? 'The local lab database is unavailable.' : `The local lab returned HTTP ${response.status}.`);
    return await response.json() as T;
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw Error('The local lab timed out. Check the bridge and adb reverse, then retry.');
    throw error;
  } finally { clearTimeout(timeout); signal.removeEventListener('abort', abort); }
}
