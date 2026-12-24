// "Learn & check" in the app (papers lib/engagement/learn-check.ts, XP_LEVELS_LEADERBOARD_PLAN.md §6):
// after a topic's AI explanation was opened, check answers of that topic count, and the third one
// that day earns a bonus. The server decides; this phrases the progress (the topic's id: checkCellOf
// in features/syllabus/learning-node.ts).
// Plain TypeScript, unit-tested.

export interface LearnCheckProgress {
  answered: number;
  needed: number;
  done: boolean;
}

/** "Learn & check: 2 of 3" or "Learn & check done: +15 XP". */
export function learnCheckLine(check: LearnCheckProgress, bonus: number | null): string {
  if (!check.done) return `Learn & check: ${check.answered} of ${check.needed} after reading this topic`;
  return bonus ? `Learn & check done: +${bonus} XP for checking what you read` : 'Learn & check done for today';
}
