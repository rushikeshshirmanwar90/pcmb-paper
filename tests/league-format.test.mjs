// The leaderboard's words (src/engagement/league-format.ts): you vs. the next rank, calm lines when
// the board isn't up, last week, the closing day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endsText, lastWeekLine, leagueLine, rowLabel, teacherRank, teacherSummary } from '../src/engagement/league-format.ts';

const view = (me, extra = {}) => ({ available: true, board: 'batch', boardName: 'NEET A', week: '2026-W52', endsAt: '2026-12-27T18:29:59.999Z', members: 12, shown: true, top: [], me, lastWeek: null, boards: [], ...extra });

test('you vs. the next rank, never someone by name', () => {
  assert.equal(leagueLine(view({ rank: 4, xp: 320, toNext: 80, hidden: false })), '#4 this week · 80 XP to #3');
  assert.equal(leagueLine(view({ rank: 1, xp: 900, toNext: null, hidden: false })), '#1 this week · 900 XP. Top of NEET A.');
  assert.equal(leagueLine(view({ rank: 6, xp: 50, toNext: 5, hidden: true })), '#6 (only you see this) · 5 XP to #5');
});

test('not on the board yet, the board not up yet, boards off', () => {
  assert.equal(leagueLine(view({ rank: null, xp: 0, toNext: null, hidden: false })), "Earn XP this week to join NEET A's board.");
  assert.equal(leagueLine(view({ rank: 1, xp: 40, toNext: null, hidden: false }, { shown: false, members: 2 })), '40 XP this week. The board starts when 4 batchmates are on it.');
  assert.equal(leagueLine({ available: false, reason: 'off' }), 'Leaderboards are off at your tuition.');
});

test('last week and the closing day', () => {
  assert.equal(lastWeekLine(view(null, { lastWeek: { rank: 4, members: 23, xp: 640 } })), 'Last week: #4 of 23 · 640 XP');
  assert.equal(lastWeekLine(view(null)), null);
  const ends = '2026-12-27T18:29:59.999Z';
  assert.equal(endsText(ends, new Date('2026-12-27T10:00:00Z')), 'Ends tonight');
  assert.equal(endsText(ends, new Date('2026-12-26T10:00:00Z')), 'Ends tomorrow');
  assert.equal(endsText(ends, new Date('2026-12-23T10:00:00Z')), 'Ends in 4 days');
});

test('rows read well on a screen reader', () => {
  assert.equal(rowLabel({ rank: 2, name: 'Riya', level: 12, title: 'Compound', xp: 410, you: false }), 'rank 2, Riya, level 12 Compound, 410 XP this week.');
});

test('teachers: who earned XP, who is hidden, and the off / no-board cases', () => {
  const teacher = (top) => ({ available: true, board: 'batch', boardName: 'NEET A', week: '2026-W52', endsAt: '2026-12-27T18:29:59.999Z', members: top.filter((r) => !r.hidden).length, top });
  const row = (rank, hidden = false) => ({ rank, name: `S${rank}`, level: 3, title: 'Atom', xp: 100 - rank, you: false, hidden });
  assert.equal(teacherSummary(teacher([row(1), row(0, true), row(2)]), 'this'), '3 students earned XP this week · 1 hidden from batchmates');
  assert.equal(teacherSummary(teacher([row(1)]), 'last'), '1 student earned XP last week');
  assert.equal(teacherSummary(teacher([]), 'this'), 'Nobody has earned XP this week yet.');
  assert.equal(teacherSummary({ available: false, reason: 'off' }, 'this'), 'Leaderboards are off for your tuition.');
  assert.match(teacherSummary({ available: false, reason: 'not-on-board' }, 'this'), /set the batch's program and class/);
  assert.equal(teacherRank(row(2)), '#2');
  assert.equal(teacherRank(row(0, true)), 'Hidden');
});

test('board layout: initials, medals, top 10 + you, progress to the next rank, Monday line', async () => {
  const { initialsOf, medalOf, boardItems, rankProgress, homeLeagueLine } = await import('../src/engagement/league-format.ts');
  assert.equal(initialsOf('Sneha Patil'), 'SP');
  assert.equal(initialsOf('aarav'), 'AA');
  assert.equal(initialsOf('  '), '?');
  assert.deepEqual([1, 2, 3, 4].map(medalOf), ['gold', 'silver', 'bronze', null]);

  const row = (rank, you = false) => ({ rank, name: `S${rank}`, level: 4, title: 'Atom', xp: 100 - rank, you });
  const you = { name: 'Sneha', level: 5, title: 'Molecule' };
  const inTop = view({ rank: 2, xp: 98, toNext: 3, hidden: false }, { top: [row(1), row(2, true), row(3)] });
  assert.deepEqual(boardItems(inTop, you).map((i) => i.kind), ['row', 'row', 'row'], 'already in the list: no pinned row');
  const below = view({ rank: 14, xp: 40, toNext: 6, hidden: false }, { top: Array.from({ length: 10 }, (_, i) => row(i + 1)) });
  const items = boardItems(below, you);
  assert.equal(items.length, 12);
  assert.equal(items[10].kind, 'gap');
  assert.deepEqual(items[11], { kind: 'row', rank: 14, name: 'Sneha', level: 5, title: 'Molecule', xp: 40, you: true });
  assert.equal(boardItems(view({ rank: 14, xp: 40, toNext: 6, hidden: true }, { top: [row(1)] }), you).length, 1, 'hidden: no pinned row');
  assert.deepEqual(boardItems(view(null, { shown: false }), you), [], 'board not up: nothing');

  assert.equal(rankProgress(view({ rank: 2, xp: 60, toNext: 20, hidden: false })), 0.75);
  assert.equal(rankProgress(view({ rank: 1, xp: 60, toNext: null, hidden: false })), 1);

  const withLast = view({ rank: 3, xp: 10, toNext: 5, hidden: false }, { lastWeek: { rank: 4, members: 23, xp: 640 } });
  assert.equal(homeLeagueLine(withLast, new Date('2026-12-28T06:00:00Z')), 'Last week: #4 of 23 · 640 XP', 'Monday in India');
  assert.equal(homeLeagueLine(withLast, new Date('2026-12-29T06:00:00Z')), '5 XP to #2', 'other days: the chip shows the rank');
  const tue = new Date('2026-12-29T06:00:00Z');
  assert.equal(homeLeagueLine(view({ rank: 2, xp: 287, toNext: 354, hidden: true }), tue), '354 XP to #1 · only you see your rank');
  assert.equal(homeLeagueLine(view({ rank: 1, xp: 640, toNext: null, hidden: false }), tue), 'Top of the board · 640 XP');
  assert.equal(homeLeagueLine(view({ rank: null, xp: 0, toNext: null, hidden: false }), tue), 'Earn XP this week to get on the board');
});

test('quiet line for teachers', async () => {
  const { quietLine } = await import('../src/engagement/league-format.ts');
  assert.equal(quietLine([]), '');
  assert.equal(quietLine(['Rohit']), 'Rohit');
  assert.equal(quietLine(['Meera', 'Rohit']), 'Meera and Rohit');
  assert.equal(quietLine(['A', 'B', 'C', 'D', 'E']), 'A, B, C and 2 more');
});
