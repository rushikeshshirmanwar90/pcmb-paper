// Learn & check in the app (src/engagement/learn-check.ts): which topic an answer counts for, and the words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { learnCheckLine } from '../src/engagement/learn-check.ts';
import { checkCellOf } from '../src/features/syllabus/learning-node.ts';

const user = { program: 'NEET' };

test('the topic id is the Learn page id; the study plan cell wins; a whole chapter has none', () => {
  assert.equal(
    checkCellOf({ subject: 'Chemistry', standard: '12th', chapter: 'Electrochemistry', topic: 'Corrosion' }, user),
    JSON.stringify(['unversioned:NEET', 'Chemistry', '12', 'Electrochemistry', 'Corrosion', ''])
  );
  assert.equal(checkCellOf({ subject: 'Chemistry', standard: '12th', chapter: 'Electrochemistry', topic: 'Corrosion', learningCell: 'plan-cell' }, user), 'plan-cell');
  assert.equal(checkCellOf({ subject: 'Chemistry', standard: '12th', chapter: 'Electrochemistry', topic: null }, user), null);
  assert.equal(checkCellOf({ subject: 'Science', standard: '9th', chapter: 'Matter', topic: 'Particles' }, user), null);
});

test('progress and done lines', () => {
  assert.equal(learnCheckLine({ answered: 2, needed: 3, done: false }, null), 'Learn & check: 2 of 3 after reading this topic');
  assert.equal(learnCheckLine({ answered: 3, needed: 3, done: true }, 15), 'Learn & check done: +15 XP for checking what you read');
  assert.equal(learnCheckLine({ answered: 3, needed: 3, done: true }, null), 'Learn & check done for today');
});
