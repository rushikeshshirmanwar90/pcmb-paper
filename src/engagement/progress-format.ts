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

// ─── Where to earn next (the sheet's top and the header's hint) ──────────────

/** The hour in India (0–23), where every XP day is counted. */
export const indiaHour = (now: Date) => new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCHours();

/** From 11 pm to 5 am the sheet says goodnight instead of offering more work. */
export const isRestTime = (now: Date) => {
  const h = indiaHour(now);
  return h >= 23 || h < 5;
};

/** Practice XP has stopped for today; tests and self-assessments still count. */
export const practiceCapped = (today: MeSnapshot['today']) => today.practiceCap > 0 && today.practiceXp >= today.practiceCap;

/**
 * The line under today's number: what's left, in questions when the server sent its rates
 * ("40 XP to today's goal, about 3 Medium PYQs"), done, or capped.
 */
export function todayLine(today: MeSnapshot['today'], earn: EarnTable | undefined): string {
  if (today.goalMet) return 'Goal done for today. Anything more is a bonus.';
  const left = Math.max(0, today.goal - today.xp);
  if (practiceCapped(today)) return `${left} XP to today's goal. Practice XP is done for today; a test or self-assessment still counts.`;
  const medium = earn?.practice.find((p) => p.difficulty === 'Medium')?.right;
  if (!medium) return `${left} XP to today's goal.`;
  const n = Math.max(1, Math.ceil(left / medium));
  return `${left} XP to today's goal, about ${plural(n, 'Medium PYQ')}.`;
}

/** The header's small link while today's goal is open: "40 XP to go today". Null once it's met or at rest time. */
export function earnHint(today: MeSnapshot['today'], now: Date): string | null {
  if (today.goalMet || isRestTime(now)) return null;
  return `${Math.max(0, today.goal - today.xp)} XP to go today`;
}

/** "Hard 24 · Medium 16 · Easy 10 XP", Hard first (it always pays full). */
export const practiceRates = (earn: EarnTable) =>
  `${['Hard', 'Medium', 'Easy']
    .map((d) => earn.practice.find((p) => p.difficulty === d))
    .filter((p): p is EarnTable['practice'][number] => !!p)
    .map((p) => `${p.difficulty} ${p.right}`)
    .join(' · ')} XP`;

export type EarnWay = 'practice' | 'plan' | 'syllabus' | 'tests';

/**
 * "Ways to earn": where each kind of XP comes from, in the order worth doing. The numbers are the
 * server's (none on servers or tuitions that don't send them); each row opens its place.
 */
export function waysToEarn(earn: EarnTable | undefined): { way: EarnWay; label: string; detail: string }[] {
  return [
    { way: 'practice', label: 'Practise PYQs', detail: earn ? practiceRates(earn) : 'XP for every first try' },
    {
      way: 'plan',
      label: 'Your study plan',
      detail: earn?.learnCheck ? `Read a topic, then 3 PYQs on it: +${earn.learnCheck} XP` : 'Read a topic, then practise it',
    },
    { way: 'syllabus', label: 'Next in your syllabus', detail: "What's covered in class, and what to practise next" },
    { way: 'tests', label: 'Tests', detail: earn ? `+${earn.test} XP for finishing one, never for marks` : 'XP for finishing one, never for marks' },
  ];
}

/** The fine print under the table. */
export function earnNotes(earn: EarnTable): string[] {
  const notes = [`Practice XP stops at ${earn.practicePerDay} a day. Anything more is pure skill.`];
  if (earn.practice.some((p) => p.right < p.full)) notes.unshift('Hard questions always pay full: they are where marks are won.');
  notes.push(`XP earned between ${earn.lateNight.fromHour === 0 ? 'midnight' : `${earn.lateNight.fromHour}:00`} and ${earn.lateNight.toHour} am counts for your level, not the weekly league.`);
  return notes;
}
