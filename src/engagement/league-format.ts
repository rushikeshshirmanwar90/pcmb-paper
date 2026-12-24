// The weekly leaderboard's words (papers GET /api/league, XP_LEVELS_LEADERBOARD_PLAN.md §7).
// The server ranks and counts; this only phrases it. Plain TypeScript, unit-tested.
// Tone (pcmb-student-engagement psychology): you vs. the next rank, never "you're losing to X";
// no bottom ranks; a calm line when the board isn't up yet.

export type LeagueBoard = 'batch' | 'cohort';

export interface LeagueRow {
  rank: number;
  name: string;
  level: number;
  title: string;
  xp: number;
  you: boolean;
}

export type LeagueView =
  | {
      available: true;
      board: LeagueBoard;
      boardName: string;
      week: string;
      endsAt: string;
      members: number;
      shown: boolean;
      top: LeagueRow[];
      me: { rank: number | null; xp: number; toNext: number | null; hidden: boolean } | null;
      lastWeek: { rank: number | null; members: number; xp: number } | null;
      boards: { board: LeagueBoard; name: string }[];
    }
  | { available: false; reason: 'off' | 'not-on-board'; boards?: { board: LeagueBoard; name: string }[] };

export const MIN_MEMBERS = 4;

/** The one-line summary for Home and the top of the board. */
export function leagueLine(view: LeagueView): string {
  if (!view.available) return view.reason === 'off' ? 'Leaderboards are off at your tuition.' : "You're not on this board yet.";
  const me = view.me;
  if (!me || me.rank === null) return `Earn XP this week to join ${view.boardName}'s board.`;
  if (!view.shown) return `${me.xp} XP this week. The board starts when ${MIN_MEMBERS} batchmates are on it.`;
  const where = me.hidden ? `#${me.rank} (only you see this)` : `#${me.rank} this week`;
  if (me.rank === 1) return `${where} · ${me.xp} XP. Top of ${view.boardName}.`;
  return `${where} · ${me.toNext ?? 0} XP to #${me.rank - 1}`;
}

/** "Last week: #4 of 23 · 640 XP", or null when there was no last week on this board. */
export function lastWeekLine(view: LeagueView): string | null {
  if (!view.available || !view.lastWeek || view.lastWeek.rank === null) return null;
  return `Last week: #${view.lastWeek.rank} of ${view.lastWeek.members} · ${view.lastWeek.xp} XP`;
}

/** When the week's board closes: "Ends today", "Ends tomorrow", "Ends in 3 days". */
export function endsText(endsAt: string, now = new Date()): string {
  const days = Math.floor((Date.parse(endsAt) - now.getTime()) / 86_400_000);
  if (days <= 0) return 'Ends tonight';
  if (days === 1) return 'Ends tomorrow';
  return `Ends in ${days} days`;
}

/** A row's words for a screen reader. */
export const rowLabel = (row: LeagueRow) => `${row.you ? 'You, ' : ''}rank ${row.rank}, ${row.name}, level ${row.level} ${row.title}, ${row.xp} XP this week.`;

// ─── Board layout (Phase A redesign) ─────────────────────────────────────────

/** "Sneha Patil" → "SP", "aarav" → "AA": the avatar's letters (no photos needed). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** The top 3 get a medal colour; everyone else a plain number. */
export type Medal = 'gold' | 'silver' | 'bronze' | null;
export const medalOf = (rank: number): Medal => (rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null);

export type BoardItem = (LeagueRow & { kind: 'row' }) | { kind: 'gap' };

/**
 * The rows to draw: the top 10 as sent, then, when the student is ranked below them (and not
 * hidden), a gap and their own row pinned at the end ("top 10 + you"). `you` is the student's own
 * name, level and title, which the board doesn't repeat for rows outside the top 10.
 */
export function boardItems(view: LeagueView, you: { name: string; level: number; title: string }): BoardItem[] {
  if (!view.available || !view.shown) return [];
  const items: BoardItem[] = view.top.map((r) => ({ ...r, kind: 'row' }));
  const me = view.me;
  const inTop = view.top.some((r) => r.you);
  if (me && me.rank !== null && !me.hidden && !inTop) {
    items.push({ kind: 'gap' }, { kind: 'row', rank: me.rank, name: you.name, level: you.level, title: you.title, xp: me.xp, you: true });
  }
  return items;
}

/** How far the student is toward the rank above: 0–1 (1 when they're #1 or not on the board). */
export function rankProgress(view: LeagueView): number {
  if (!view.available || !view.me || view.me.rank === null || view.me.toNext === null || view.me.toNext <= 0) return 1;
  return view.me.xp / (view.me.xp + view.me.toNext);
}

/** India's weekday (0 = Sunday), for the Monday result card. */
export const istWeekday = (now = new Date()) => new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCDay();

/**
 * Home's compact line, beside a chip that already shows the rank (so the rank isn't repeated):
 * last week's result on Mondays (when there is one), else what's next ("54 XP to #3").
 */
export function homeLeagueLine(view: LeagueView, now = new Date()): string {
  if (!view.available) return leagueLine(view);
  if (istWeekday(now) === 1) {
    const last = lastWeekLine(view);
    if (last) return last;
  }
  const me = view.me;
  if (!me || me.rank === null) return 'Earn XP this week to get on the board';
  if (!view.shown) return `${me.xp} XP this week · the board starts at 4 batchmates`;
  const hidden = me.hidden ? ' · only you see your rank' : '';
  if (me.rank === 1) return `Top of the board · ${me.xp} XP${hidden}`;
  return `${me.toNext ?? 0} XP to #${me.rank - 1}${hidden}`;
}

// ─── Teachers' view (papers GET /api/teacher/league) ──────────────────────────
// Everyone with XP this week, students who hid from batchmates marked (rank 0), no "you".

export type TeacherLeagueRow = LeagueRow & { hidden?: boolean };

export type TeacherLeagueView =
  | {
      available: true;
      board: LeagueBoard;
      boardName: string;
      week: string;
      endsAt: string;
      /** Visible students with XP. */
      members: number;
      top: TeacherLeagueRow[];
      /** Batch board only: who in the batch earned XP, its XP, who hid, and who earned none (by name). */
      activity?: { students: number; active: number; totalXp: number; hidden: number; quiet: string[] } | null;
    }
  | { available: false; reason: 'off' | 'not-on-board' };

/** "12 students earned XP this week · 2 hidden from batchmates". */
export function teacherSummary(view: TeacherLeagueView, week: 'this' | 'last'): string {
  if (!view.available) {
    return view.reason === 'off' ? 'Leaderboards are off for your tuition.' : "This batch has no class & exam board: set the batch's program and class first.";
  }
  const hidden = view.top.filter((r) => r.hidden).length;
  const total = view.top.length;
  if (!total) return week === 'last' ? 'Nobody earned XP last week.' : 'Nobody has earned XP this week yet.';
  const when = week === 'last' ? 'last week' : 'this week';
  return `${total} student${total === 1 ? '' : 's'} earned XP ${when}${hidden ? ` · ${hidden} hidden from batchmates` : ''}`;
}

/** A row's rank text for teachers: "#3", or "Hidden" for a student batchmates don't see. */
export const teacherRank = (row: TeacherLeagueRow) => (row.hidden ? 'Hidden' : `#${row.rank}`);

/** "Rohit, Meera and 3 more" for the quiet list's summary line; "" when nobody is quiet. */
export function quietLine(names: string[], show = 3): string {
  if (!names.length) return '';
  if (names.length <= show) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, show).join(', ')} and ${names.length - show} more`;
}
