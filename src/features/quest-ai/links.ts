import type { Href } from 'expo-router';

// Pure helpers of Quest AI's screens (no app imports, so tests can load them directly).

type ThisTest = { asked: number; correct: number; notAttempted: boolean };

/** "1 of 4 correct", or "Skipped all 3" when nothing was answered. */
export function scoreLine(t: ThisTest) {
  if (t.notAttempted) return `Skipped all ${t.asked}`;
  return `${t.correct} of ${t.asked} correct`;
}

/**
 * The Learn page for a topic from a test: the test it came from (for "Your mistakes in this test"),
 * the level to explain it at, and the style to start with.
 */
export function learnFromTestHref(t: { cell: string | null; explainLevel: string | null; mode: string }, testId: string): Href | null {
  if (!t.cell) return null;
  const q = new URLSearchParams({ id: t.cell, from: `test:${testId}`, mode: t.mode });
  if (t.explainLevel) q.set('level', t.explainLevel);
  return `/syllabus/learn?${q.toString()}` as Href;
}

/** Reads ?from=test:<id> on the Learn page. */
export const testIdFrom = (from: unknown) => (typeof from === 'string' && /^test:[a-f0-9]{24}$/.test(from) ? from.slice(5) : null);

export type Vote = null | 'yes' | 'no' | 'sent';
/**
 * What the feedback row shows once a save comes back. "No" shows its reasons at once and is saved
 * on its own; a reason saves over the same vote. Whichever reply is slow, a vote that is already
 * done ('sent') stays done: a late reply of the plain "No" must not reopen the reasons.
 */
export const voteAfterSave = (current: Vote, saved: { helpful: boolean; reason: string | null }): Vote =>
  current === 'sent' ? 'sent' : saved.helpful || saved.reason ? 'sent' : 'no';

/** While explanations are on their way: a notification is promised only to a student who will get one. */
export const preparingText = (notify: boolean | undefined) =>
  notify ? "Your explanations are being prepared. We'll send you a notification when your study plan is ready." : 'Your explanations are being prepared. Come back in a while to read them.';

const STYLE: Record<string, string> = { simpler: 'Simple', example: 'Example', detailed: 'In depth' };
/** What a teacher reads on a stored explanation: its style and the student level it is written for. */
export const explanationName = (e: { mode: string; level: string | null }) => `${STYLE[e.mode] ?? e.mode} · ${e.level ?? 'any level'}`;
