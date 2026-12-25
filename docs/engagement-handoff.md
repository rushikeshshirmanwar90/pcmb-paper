# Engagement in the app: XP, levels, leagues, Learn & check

The full handoff (server, rules, switches, current state, what's next) is in the `papers` repo:
**`papers/docs/engagement/HANDOFF.md`**, with the design in `papers/docs/engagement/XP_LEVELS_LEADERBOARD_PLAN.md`.
This page is the app side only.

**The server decides every number** (XP, levels, ranks, titles). The app only shows what it receives, and
older servers that don't send the new fields still work, because every new field is optional.

## Where things are

| What | Files |
|---|---|
| Progress header (streak, goal, level + title, "How to earn" link) and its "Your progress" sheet (where to earn next, ways to earn, level, folded "How XP is counted") | `src/screens/student/progress-header.tsx`, `progress-sheet.tsx`, `src/engagement/progress-format.ts` (`todayLine`, `waysToEarn`, `earnHint`, `isRestTime`); "Continue" comes from `useContinueItem` in `practice/continue-card.tsx` |
| Store of the latest snapshot and award (incl. `breakdown`, `levelUp`, `earn`) | `src/engagement/engagement-store.ts` |
| XP card / celebration (per-difficulty rows, level-up and new-title line) | `src/screens/student/xp-card.tsx`, `src/engagement/xp-plan.ts` |
| League screen (`/league`) and Home card | `src/screens/student/league-screen.tsx`, `league-card.tsx`, `src/engagement/league-format.ts` |
| Medal colours (gold, silver, bronze; light and dark) | `src/design/medals.ts` |
| Teacher League tab, and the tuition's Batch details → League page | `src/screens/shared/batch-league.tsx` (route `src/app/batch/[batchId]/league.tsx`) |
| Learn & check (practice answers send the topic's Learn page id) | `src/engagement/learn-check.ts`, `checkCellOf` in `src/features/syllabus/learning-node.ts`, `topic-practice-sheet.tsx` |
| Syllabus order (bundled) | `src/data/syllabus.json` (same NCERT order as the server) |
| API calls | `src/services/engagement-api.ts` (`league`, `teacherLeague`, `setLeagueHidden`) |

Wording lives in plain TypeScript files (`*-format.ts`, `xp-plan.ts`) with unit tests in `tests/`
(`league-format`, `engagement-progress`, `xp-card`, `learn-check`), so copy changes are tested without a device.

## Running it locally on the Android emulator

1. **Server:** in `papers`, run `npm run dev:local -- -p 3001`. It uses a local MongoDB that never touches
   the live data. Add `--fresh` to start empty, then create a tuition with `scripts/create-tuition.mjs`.
2. **App:** run `CI=1 npm run expo:local -- --port 8081`. The app then talks to the local server
   (`10.0.2.2:3001` from the emulator).
3. **Open it in Expo Go:**
   ```
   adb reverse tcp:8081 tcp:8081
   adb shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:8081 host.exp.exponent
   ```
   The LAN address may be blocked by the firewall; the adb tunnel avoids that. In CI mode Metro doesn't
   watch files: restart it after edits.

A full native build (`npx expo run:android`) currently fails on Windows when the Android SDK path contains a
space (C++ link error). Expo Go is enough for these screens; use EAS for real builds.

## Checks

```
npx tsc --noEmit
npx expo lint
node --experimental-strip-types --test tests/*.test.mjs
```
One pre-existing failure: `create-test-flow` ("two full-screen routes share one draft").

## Rules to keep

- No engagement UI inside tests (ready check, runner, paused screen).
- Never show marks or accuracy to other students. The League shows name, level and weekly XP only.
- Every engagement surface hides itself when the tuition has engagement off (`enabled === false`).
