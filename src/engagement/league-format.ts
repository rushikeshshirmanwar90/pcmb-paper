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
