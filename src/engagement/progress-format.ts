// Numbers and words for the progress header. Only shows what the server sent;
// nothing here computes XP, streaks or levels. Plain TypeScript, unit-tested.
import type { EarnTable, MeSnapshot } from './engagement-store';

/** Below this window width (dp), or from this text size up, the chips wrap: level goes on its own row. */
export const STACK_BELOW_WIDTH = 360;
export const STACK_FROM_FONT_SCALE = 1.3;

export const shouldStack = (width: number, fontScale: number) => width < STACK_BELOW_WIDTH || fontScale >= STACK_FROM_FONT_SCALE;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/** How full the goal ring is, 0–1 (full once the goal is met, even past it). */
export const goalFill = (today: MeSnapshot['today']) => (today.goalMet ? 1 : today.goal > 0 ? clamp01(today.xp / today.goal) : 0);

/** "60/100" */
export const goalText = (today: MeSnapshot['today']) => `${Math.max(0, today.xp)}/${today.goal}`;

/** The level bar, 0–1. */
export const levelFill = (xp: MeSnapshot['xp']) => clamp01(xp.progress);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The streak chip's caption. */
export const streakCaption = (streak: MeSnapshot['streak']) => (streak.current > 0 ? 'day streak' : 'No streak yet');

/** What a screen reader says for each chip. */
export function streakLabel(streak: MeSnapshot['streak']) {
  const freezes = streak.freezes > 0 ? `, ${plural(streak.freezes, 'streak freeze')} saved` : '';
  if (streak.current <= 0) return `No streak yet. Meet today's goal to start one${freezes}.`;
  return `${streak.current}-day streak${streak.securedToday ? ', today counted' : ''}${freezes}.`;
}

export function goalLabel(today: MeSnapshot['today']) {
  return today.goalMet ? `Today's goal done: ${today.xp} of ${today.goal} XP.` : `Today's goal: ${today.xp} of ${today.goal} XP.`;
}

export function levelLabel(xp: MeSnapshot['xp']) {
  return `Level ${xp.level}${xp.title ? ` (${xp.title})` : ''}, ${xp.toNext} XP to level ${xp.level + 1}.`;
}

/** "140 XP to L4", or "Molecule · 140 XP to L6" when the server names the level. */
export const levelCaption = (xp: MeSnapshot['xp']) => `${xp.title ? `${xp.title} · ` : ''}${xp.toNext} XP to L${xp.level + 1}`;

// ─── "Your progress" sheet ───────────────────────────────────────────────────

const span = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);

/** "Catalyst at level 15 · 3 levels to go", or null past the last title. */
export function nextTitleLine(xp: MeSnapshot['xp'], earn: EarnTable | undefined): string | null {
  const next = earn?.nextTitle;
  if (!next) return null;
  const left = next.level - xp.level;
  return `${next.title} at level ${next.level} · ${left} level${left === 1 ? '' : 's'} to go`;
}

/**
 * The "How you earn XP" rows, from the server's numbers for this student's level. A difficulty
 * paid below full says so ("10 at full"), so a smaller number never feels like a bug.
 */
export function earnRows(earn: EarnTable): { label: string; value: string; note?: string }[] {
  const rows: { label: string; value: string; note?: string }[] = earn.practice.map((p) => ({
    label: `${p.difficulty} question, right first try`,
    value: `${p.right} XP`,
    ...(p.right < p.full ? { note: `${p.full} at full: ${p.difficulty} pays less as you level up` } : {}),
  }));
  const wrong = earn.practice.map((p) => p.wrong);
  rows.push({ label: 'Wrong first try (for the effort)', value: `${span(Math.min(...wrong), Math.max(...wrong))} XP` });
  const fixed = earn.mistakeFixed.map((m) => m.xp);
  rows.push({ label: 'Fixing an old mistake', value: `${span(Math.min(...fixed), Math.max(...fixed))} XP` });
  rows.push({ label: 'Self-assessment, per question', value: `${span(earn.selfPerQuestion.min, earn.selfPerQuestion.max)} XP`, note: `Up to ${earn.selfMax} XP` });
  rows.push({ label: 'Test finished', value: `${earn.test} XP`, note: 'For taking part, never for marks' });
  if (earn.learnCheck) rows.push({ label: 'Learn & check (3 questions after reading)', value: `+${earn.learnCheck} XP` });
  return rows;
}

/** The fine print under the table. */
export function earnNotes(earn: EarnTable): string[] {
  const notes = [`Practice XP stops at ${earn.practicePerDay} a day. Anything more is pure skill.`];
  if (earn.practice.some((p) => p.right < p.full)) notes.unshift('Hard questions always pay full: they are where marks are won.');
  notes.push(`XP earned between ${earn.lateNight.fromHour === 0 ? 'midnight' : `${earn.lateNight.fromHour}:00`} and ${earn.lateNight.toHour} am counts for your level, not the weekly league.`);
  return notes;
}
