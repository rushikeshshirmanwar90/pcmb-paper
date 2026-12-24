// The result screen's XP card: how an award plays (from the server's numbers only),
// and the store's record of the last award with its source.
//   node --experimental-strip-types --test tests/xp-card.test.mjs
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addSessionAward, barPercent, planXp, sessionReasons, signed } from '../src/engagement/xp-plan.ts';
import { createEngagementStore } from '../src/engagement/engagement-store.ts';

/** A level-range snapshot as the server sends it. */
const xp = (total, level, lo, hi) => ({ total, level, levelStartXp: lo, nextLevelXp: hi, intoLevel: total - lo, toNext: hi - total, progress: (total - lo) / (hi - lo) });

describe('planXp', () => {
  test('gain inside one level: the bar moves within the current range, no level-up', () => {
    const plan = planXp(xp(680, 5, 600, 1000), xp(760, 5, 600, 1000), 80);
    assert.equal(plan.start, 680);
    assert.equal(plan.end, 760);
    assert.equal(plan.levelUp, false);
    assert.equal(plan.pre, null);
    assert.deepEqual(plan.main, { level: 5, lo: 600, hi: 1000 });
  });

  test('gain into a new level with the old range known: fill the old one to its end first', () => {
    const plan = planXp(xp(975, 5, 600, 1000), xp(1055, 6, 1000, 1500), 80);
    assert.equal(plan.levelUp, true);
    assert.deepEqual(plan.pre, { level: 5, lo: 600, hi: 1000, to: 1000 });
    assert.deepEqual(plan.main, { level: 6, lo: 1000, hi: 1500 });
  });

  test('level-up without an earlier snapshot: still a level-up, but only the new level fills', () => {
    const plan = planXp(null, xp(1055, 6, 1000, 1500), 80);
    assert.equal(plan.levelUp, true);
    assert.equal(plan.pre, null);
    assert.equal(plan.start, 975);
  });

  test("a stale snapshot that doesn't add up is ignored (no wrong pre-fill)", () => {
    // Another award landed in between: before.total + 80 ≠ after.total.
    const plan = planXp(xp(900, 5, 600, 1000), xp(1055, 6, 1000, 1500), 80);
    assert.equal(plan.pre, null);
    assert.equal(plan.levelUp, true);
  });

  test('loss: flagged, never a level-up; the bar drains within the server range', () => {
    const plan = planXp(xp(680, 5, 600, 1000), xp(650, 5, 600, 1000), -30);
    assert.equal(plan.loss, true);
    assert.equal(plan.levelUp, false);
    assert.equal(barPercent(plan.start, plan.main), 20);
    assert.equal(barPercent(plan.end, plan.main), 12.5);
  });

  test('the bar ends exactly where the server says (progress)', () => {
    const after = xp(1055, 6, 1000, 1500);
    const plan = planXp(xp(975, 5, 600, 1000), after, 80);
    assert.equal(barPercent(plan.end, plan.main), after.progress * 100);
  });
});

describe('barPercent and signed', () => {
  test('clamped to 0–100; a zero-width range is 0', () => {
    assert.equal(barPercent(500, { lo: 600, hi: 1000 }), 0);
    assert.equal(barPercent(1200, { lo: 600, hi: 1000 }), 100);
    assert.equal(barPercent(700, { lo: 600, hi: 600 }), 0);
  });
  test('signs: plus, a real minus, and plain zero', () => {
    assert.equal(signed(80), '+80');
    assert.equal(signed(-30), '−30');
    assert.equal(signed(0), '0');
    assert.equal(signed(79.6), '+80');
  });
});

describe('engagement store: the last award', () => {
  const me = (total) => ({
    enabled: true,
    xp: xp(total, 5, 600, 1000),
    today: { date: '2026-11-20', xp: 0, goal: 100, goalKey: 'g', goalMet: false, practiceXp: 0, practiceCap: 60 },
    streak: { current: 0, longest: 0, freezes: 0, maxFreezes: 2, securedToday: false },
  });

  test('records the award, its source and the snapshot from before it', () => {
    const store = createEngagementStore();
    store.reset('s1');
    store.finishLoad(store.beginLoad(), me(680));
    store.publish({ enabled: true, xpAwarded: 80, duplicate: false, me: me(760) }, 's1', 'test:t1');
    const a = store.get().lastAward;
    assert.equal(a.source, 'test:t1');
    assert.equal(a.xpAwarded, 80);
    assert.equal(a.before.xp.total, 680);
    assert.equal(a.after.xp.total, 760);
  });

  test('no source by default (practice answers); none before anything loaded', () => {
    const store = createEngagementStore();
    store.reset('s1');
    store.publish({ enabled: true, xpAwarded: 5, duplicate: false, me: me(685) }, 's1');
    assert.equal(store.get().lastAward.source, null);
    assert.equal(store.get().lastAward.before, null);
  });

  test('engagement switched off, a sign-out, or a reply for someone else: no award kept', () => {
    const store = createEngagementStore();
    store.reset('s1');
    store.publish({ enabled: true, xpAwarded: 80, duplicate: false, me: me(760) }, 's1', 'test:t1');
    store.publish({ enabled: false }, 's1', 'test:t2');
    assert.equal(store.get().lastAward, null);
    store.publish({ enabled: true, xpAwarded: 80, duplicate: false, me: me(760) }, 's1', 'test:t1');
    store.reset('s2');
    assert.equal(store.get().lastAward, null);
    store.publish({ enabled: true, xpAwarded: 80, duplicate: false, me: me(760) }, 's1', 'test:t1');
    assert.equal(store.get().lastAward, null);
  });
});

describe('session XP (topic practice)', () => {
  const snap = (total) => ({ xp: xp(total, 5, 600, 1000) });
  const award = (source, xpAwarded, before, after, duplicate = false) => ({ source, xpAwarded, duplicate, before: before === null ? null : snap(before), after: snap(after) });

  test('adds up each answer: before from the first award, after from the latest', () => {
    let s = addSessionAward(null, award('pyq:a', 10, 680, 690), 'pyq:a');
    s = addSessionAward(s, award('pyq:b', 15, 690, 705), 'pyq:b');
    assert.equal(s.total, 25);
    assert.equal(s.answers, 2);
    assert.equal(s.before.total, 680);
    assert.equal(s.after.total, 705);
    // ...so the card's plan uses the earlier snapshot: it adds up.
    assert.equal(planXp(s.before, s.after, s.total).start, 680);
  });
  test("ignores another answer's award, a repeat, and 0 XP (daily cap, re-answers)", () => {
    const s = addSessionAward(null, award('pyq:a', 10, 680, 690), 'pyq:a');
    assert.equal(addSessionAward(s, award('pyq:x', 10, 690, 700), 'pyq:b'), s);
    assert.equal(addSessionAward(s, award('pyq:b', 10, 690, 700, true), 'pyq:b'), s);
    assert.equal(addSessionAward(s, award('pyq:b', 0, 690, 690), 'pyq:b'), s);
    assert.equal(addSessionAward(null, null, 'pyq:a'), null);
  });
  test('XP v2: one row per difficulty, Hard first, with the level factor when it is below full', () => {
    const v2 = (source, xpAwarded, before, after, breakdown) => ({ ...award(source, xpAwarded, before, after), breakdown });
    let s = addSessionAward(null, v2('pyq:a', 6, 600, 606, { difficulty: 'Easy', levelFactor: 0.6 }), 'pyq:a');
    s = addSessionAward(s, v2('pyq:b', 24, 606, 630, { difficulty: 'Hard', levelFactor: 1 }), 'pyq:b');
    s = addSessionAward(s, v2('pyq:c', 24, 630, 654, { difficulty: 'Hard', levelFactor: 1 }), 'pyq:c');
    assert.deepEqual(sessionReasons(s), [
      { label: 'Hard questions', sub: '2 answers', value: 48 },
      { label: 'Easy questions', sub: '1 answer · Easy pays 60% at your level', value: 6 },
    ]);
    // The popup shows only what came after the last one it showed.
    const shown = s;
    s = addSessionAward(s, v2('pyq:d', 16, 654, 670, { difficulty: 'Medium', levelFactor: 1 }), 'pyq:d');
    assert.deepEqual(sessionReasons(s, shown), [{ label: 'Medium questions', sub: '1 answer', value: 16 }]);
  });
  test('without difficulties from the server: one Practice questions row, as before', () => {
    let s = addSessionAward(null, award('pyq:a', 10, 680, 690), 'pyq:a');
    s = addSessionAward(s, award('pyq:b', 15, 690, 705), 'pyq:b');
    assert.deepEqual(sessionReasons(s), [{ label: 'Practice questions', sub: 'From 2 answers this session', value: 25 }]);
    assert.deepEqual(sessionReasons(s, addSessionAward(null, award('pyq:a', 10, 680, 690), 'pyq:a')), [{ label: 'Practice questions', sub: 'From 1 answer', value: 15 }]);
  });
  test('the store keeps the breakdown of the last award', () => {
    const store = createEngagementStore();
    store.reset('s1');
    store.publish({ enabled: true, xpAwarded: 16, duplicate: false, me: { enabled: true, ...snap(760) }, breakdown: { difficulty: 'Medium', levelFactor: 1 } }, 's1', 'pyq:q1');
    assert.deepEqual(store.get().lastAward.breakdown, { difficulty: 'Medium', levelFactor: 1 });
  });
  test('a drop is added too (the card then plays the decrease)', () => {
    const s = addSessionAward(null, award('pyq:a', -5, 680, 675), 'pyq:a');
    assert.equal(s.total, -5);
    assert.equal(planXp(s.before, s.after, s.total).loss, true);
  });
});

describe('level-up line', () => {
  test('names a new title when the band changes, else just the level', async () => {
    const { levelUpLine } = await import('../src/engagement/xp-plan.ts');
    const x = (level, title) => ({ ...xp(0, level, 0, 100), title });
    assert.equal(levelUpLine(5, x(4, 'Atom'), x(5, 'Molecule')), 'You’re now Lv 5 · New title: Molecule');
    assert.equal(levelUpLine(6, x(5, 'Molecule'), x(6, 'Molecule')), 'You’re now Lv 6.');
    assert.equal(levelUpLine(6, null, x(6, 'Molecule')), 'You’re now Lv 6.', 'no earlier snapshot: no claim about a new title');
  });
});
