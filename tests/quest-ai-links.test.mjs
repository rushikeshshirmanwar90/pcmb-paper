// Quest AI after a test: links from a test's topics to the Learn page and the 5-question re-check.
//   node --experimental-strip-types --test tests/quest-ai-links.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { learnFromTestHref, scoreLine, testIdFrom } from '../src/features/quest-ai/links.ts';
import { assessmentFromParams, assessmentHref } from '../src/screens/student/practice/practice-place.ts';

const cell = JSON.stringify(['unversioned:JEE', 'Physics', '11', 'Motion in a Plane', 'Projectile Motion', '']);
const TEST = '6b1dad869c6c64e482337037';

test('a weak topic opens the Learn page with its test, level and style', () => {
  const href = String(learnFromTestHref({ cell, explainLevel: 'Foundation', mode: 'simpler' }, TEST));
  const q = new URLSearchParams(href.split('?')[1]);
  assert.equal(href.split('?')[0], '/syllabus/learn');
  assert.deepEqual([q.get('id'), q.get('from'), q.get('level'), q.get('mode')], [cell, `test:${TEST}`, 'Foundation', 'simpler']);
  assert.equal(testIdFrom(q.get('from')), TEST);
  // No level yet: none is sent. No cell: no link.
  assert.equal(new URLSearchParams(String(learnFromTestHref({ cell, explainLevel: null, mode: 'example' }, TEST)).split('?')[1]).get('level'), null);
  assert.equal(learnFromTestHref({ cell: null, explainLevel: 'Foundation', mode: 'simpler' }, TEST), null);
});

test('only a well-formed test id is read from ?from=', () => {
  for (const bad of [undefined, '', 'test:', 'test:xyz', `quiz:${TEST}`, `test:${TEST}x`]) assert.equal(testIdFrom(bad), null, String(bad));
});

test('score lines count skipped questions as asked', () => {
  assert.equal(scoreLine({ asked: 4, correct: 1, notAttempted: false }), '1 of 4 correct');
  assert.equal(scoreLine({ asked: 3, correct: 0, notAttempted: true }), 'Skipped all 3');
});

test('Check again opens a self assessment on the topic with 5 questions', () => {
  const href = String(assessmentHref({ kind: 'build', subject: 'Physics', preset: [{ standard: '11th', chapter: 'Motion in a Plane', topic: 'Projectile Motion' }], count: 5 }));
  const params = Object.fromEntries(new URLSearchParams(href.split('?')[1]));
  const open = assessmentFromParams(params);
  assert.equal(open.kind, 'build');
  assert.equal(open.count, 5);
  assert.deepEqual(open.preset, [{ standard: '11th', chapter: 'Motion in a Plane', topic: 'Projectile Motion' }]);
  // Out of range or junk: no count, the student picks.
  assert.equal(assessmentFromParams({ new: 'Physics', count: '500' }).count, undefined);
  assert.equal(assessmentFromParams({ new: 'Physics', count: 'x' }).count, undefined);
});
