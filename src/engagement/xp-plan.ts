// How the result screen's XP card plays an award (HANDOFF §6), worked out from
// the server's numbers only: the totals and level boundaries in the snapshots
// before and after. Nothing here computes XP or levels; it only decides which
// stretch of which (server-given) level range the bar animates across.
// Plain TypeScript with no React Native imports, so it is unit-tested.
import type { LastAward, MeSnapshot } from './engagement-store';

type Xp = MeSnapshot['xp'];

/** A level's range as the server reported it, and the level's number. */
export interface LevelRange {
  level: number;
  lo: number;
  hi: number;
}

export interface XpPlan {
  /** Total XP before the award (after.total − awarded). */
  start: number;
  /** Total XP after the award (the server's). */
  end: number;
  awarded: number;
  /**
   * Gain into a new level, with the old level's range known: the bar first
   * fills this range to 100%, pauses, then switches to `main`.
   */
  pre: (LevelRange & { to: number }) | null;
  /** The range the bar ends in (the server's current level). */
  main: LevelRange;
  /** The award crossed into a higher level (the server's level boundary says so). */
  levelUp: boolean;
  /** XP went down (a negative award). */
  loss: boolean;
}

/**
 * `before` is used only when it agrees with the award (before.total + awarded
 * = after.total); otherwise it's ignored, so a stale snapshot can't draw a
 * wrong bar. Without it a level-up still shows (the start is below the new
 * level's start), but the bar fills the new level only.
 */
export function planXp(before: Xp | null, after: Xp, awarded: number): XpPlan {
  const end = after.total;
  const start = end - awarded;
  const main: LevelRange = { level: after.level, lo: after.levelStartXp, hi: after.nextLevelXp };
  const known = before && before.total === start ? before : null;
  const levelUp = awarded > 0 && start < after.levelStartXp;
  const pre = levelUp && known && known.level < after.level ? { level: known.level, lo: known.levelStartXp, hi: known.nextLevelXp, to: known.nextLevelXp } : null;
  return { start, end, awarded, pre, main, levelUp, loss: awarded < 0 };
}

/** One difficulty's share of a session: answers awarded and their XP. */
export type DifficultyTally = { answers: number; xp: number };

/**
 * XP added up over a session (topic practice): the progress before its first award, after its
 * latest, the total. With XP v2 the server says each award's difficulty, so the session also keeps
 * a tally per difficulty and whether any award was paid at less than full (the level factor).
 */
export type SessionXp = {
  before: Xp | null;
  after: Xp;
  total: number;
  answers: number;
  byDifficulty?: Partial<Record<'Easy' | 'Medium' | 'Hard', DifficultyTally>>;
  /** The lowest level factor seen this session, per difficulty (only those below 1). */
  reduced?: Partial<Record<'Easy' | 'Medium' | 'Hard', number>>;
};

/**
 * Adds one answer's award to the session, when it is that answer's (`source`),
 * new (not already counted) and not 0; otherwise the session is unchanged.
 */
export function addSessionAward(session: SessionXp | null, award: LastAward | null, source: string): SessionXp | null {
  if (!award || award.source !== source || award.duplicate || award.xpAwarded === 0) return session;
  const next: SessionXp = {
    before: session ? session.before : award.before?.xp ?? null,
    after: award.after.xp,
    total: (session?.total ?? 0) + award.xpAwarded,
    answers: (session?.answers ?? 0) + 1,
  };
  const d = award.breakdown?.difficulty;
  if (d || session?.byDifficulty) {
    const tally = { ...session?.byDifficulty };
    if (d) tally[d] = { answers: (tally[d]?.answers ?? 0) + 1, xp: (tally[d]?.xp ?? 0) + award.xpAwarded };
    next.byDifficulty = tally;
  }
  const factor = award.breakdown?.levelFactor;
  const reduced = { ...session?.reduced };
  if (d && typeof factor === 'number' && factor < 1) reduced[d] = Math.min(reduced[d] ?? 1, factor);
  if (Object.keys(reduced).length) next.reduced = reduced;
  return next;
}

const DIFFICULTIES = ['Hard', 'Medium', 'Easy'] as const;
const plural = (n: number) => `${n} answer${n === 1 ? '' : 's'}`;

/**
 * The XP card's rows for a session, or for what it added since `since` (the popup shows only the
 * new part): one row per difficulty, Hard first, when the server said the difficulties; otherwise
 * one "Practice questions" row. A row paid at less than full says so ("Easy pays 60% at your level").
 */
export function sessionReasons(session: SessionXp, since: SessionXp | null = null): { label: string; sub?: string; value: number }[] {
  const answers = session.answers - (since?.answers ?? 0);
  const total = session.total - (since?.total ?? 0);
  const parts = DIFFICULTIES.map((d) => ({
    d,
    n: (session.byDifficulty?.[d]?.answers ?? 0) - (since?.byDifficulty?.[d]?.answers ?? 0),
    xp: (session.byDifficulty?.[d]?.xp ?? 0) - (since?.byDifficulty?.[d]?.xp ?? 0),
  })).filter((p) => p.n > 0);
  const rows = parts.map(({ d, n, xp }) => {
    const factor = session.reduced?.[d];
    return { label: `${d} questions`, sub: factor !== undefined ? `${plural(n)} · ${d} pays ${Math.round(factor * 100)}% at your level` : plural(n), value: xp };
  });
  // Awards from a server that didn't say the difficulty stay in one plain row.
  const restAnswers = answers - parts.reduce((sum, p) => sum + p.n, 0);
  const rest = total - parts.reduce((sum, p) => sum + p.xp, 0);
  if (rows.length && restAnswers <= 0 && rest === 0) return rows;
  return [...rows, { label: 'Practice questions', sub: `From ${plural(restAnswers)}${since ? '' : ' this session'}`, value: rest }];
}

/** Where the bar is (0–100) for a live total inside a range; clamped, so totals outside it sit at an end. */
export function barPercent(live: number, range: { lo: number; hi: number }): number {
  'worklet';
  const span = range.hi - range.lo;
  if (!(span > 0)) return 0;
  const p = ((live - range.lo) / span) * 100;
  return p < 0 ? 0 : p > 100 ? 100 : p;
}

/** "+80", "−30", "0": the counter's text (a real minus sign). */
export function signed(n: number): string {
  'worklet';
  const r = Math.round(n);
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0';
}

/**
 * The level-up banner's line: "You’re now Lv 5 · New title: Molecule" when the award also crossed into
 * a new title band (the server names both levels' titles), else "You’re now Lv 5.".
 */
export function levelUpLine(level: number, before: Xp | null, after: Xp): string {
  const newTitle = after.title && before?.title && before.title !== after.title ? after.title : null;
  return newTitle ? `You’re now Lv ${level} · New title: ${newTitle}` : `You’re now Lv ${level}.`;
}
