// The leaderboard's words (src/engagement/league-format.ts): you vs. the next rank, calm lines when
// the board isn't up, last week, the closing day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endsText, lastWeekLine, leagueLine, rowLabel } from '../src/engagement/league-format.ts';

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
