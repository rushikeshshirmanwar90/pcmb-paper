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
