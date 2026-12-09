// What the owls say: real tips first, the reference fallbacks after, and nothing unkind or untrue.
//   node --experimental-strip-types --test tests/owl-tips.test.mjs
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { OWL_TIPS, owlTips, resultOwlByScore } from '../src/design/owl-tips.ts';

describe('owlTips', () => {
  test('real tips first, then the fallbacks; empty and repeated lines dropped', () => {
    assert.deepEqual(owlTips('practice', ['Pick up Genetics where you left off.', null, '', false, 'PYQs are gold!']), [
      'Pick up Genetics where you left off.',
      'PYQs are gold!',
      '10 minutes a day adds up.',
      'Pick a topic, let’s go!',
    ]);
  });
  test('with no real data, the reference tips', () => {
    assert.deepEqual(owlTips('login'), [...OWL_TIPS.login]);
  });
  test('every screen has at least one tip', () => {
    for (const [key, tips] of Object.entries(OWL_TIPS)) assert.ok(tips.length > 0, key);
  });
});

describe('copy rules', () => {
  const all = Object.values(OWL_TIPS).flat();
  test('no blame, no untrue promises (lines left out of the references on purpose)', () => {
    for (const banned of ['Stay in the app this time.', 'Try dark mode at night.', 'Best score yet!']) assert.ok(!all.includes(banned), banned);
    for (const t of all) assert.doesNotMatch(t, /cheat|caught|fail|hurry|last chance/i, t);
  });
  test('no emoji (HANDOFF §1)', () => {
    for (const t of all) assert.doesNotMatch(t, /\p{Extended_Pictographic}/u, t);
  });
  test('short enough for the bubble', () => {
    for (const t of all) assert.ok(t.length <= 48, t);
  });
});

describe('result owl, by score (practice and tests)', () => {
  test('under 30% (negative marks included): the sad owl', () => {
    for (const pct of [-25, -1, 0, 15, 29]) assert.equal(resultOwlByScore(pct).mood, 'sad', `${pct}%`);
  });
  test('30% to 60%, both ends included: the hello (normal) owl', () => {
    for (const pct of [30, 45, 60]) assert.equal(resultOwlByScore(pct).mood, 'hello', `${pct}%`);
  });
  test('over 60%: the cheering owl', () => {
    for (const pct of [61, 80, 100]) assert.equal(resultOwlByScore(pct).mood, 'cheer', `${pct}%`);
  });
  test('a low score gets kind tips, never the score thrown back or a cheer', () => {
    const { tips } = resultOwlByScore(10);
    assert.ok(tips.length > 0);
    for (const t of tips) assert.doesNotMatch(t, /%|hooray|hoot/i, t);
  });
  test('the middle and top bands say the score first', () => {
    assert.equal(resultOwlByScore(45).tips[0], 'You scored 45%.');
    assert.equal(resultOwlByScore(85).tips[0], 'You scored 85%. Hoot hoot!');
  });
});

test('3 out of 40 (7.5%) is the sad owl; decimals from the server are fine', () => {
  assert.equal(resultOwlByScore((3 / 40) * 100).mood, 'sad');
  assert.equal(resultOwlByScore(29.9).mood, 'sad');
  assert.equal(resultOwlByScore(60.4).mood, 'cheer');
  assert.equal(resultOwlByScore(47.5).tips[0], 'You scored 48%.');
});
