import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySandbox, sandboxStep, sandboxCorrect } from '../src/features/ai-learning/sandbox.ts';
import { readPracticeDrafts } from '../src/screens/student/practice-drafts.ts';
const questions = [{ id: 'one', answerType: 'MCQ', correctAnswer: 'A' }, { id: 'two', answerType: 'MCQ', correctAnswer: 'C' }];
test('select/change, next/previous and checking preserve answers by stable question id', () => {
  let s = emptySandbox();
  s = sandboxStep(s, questions, { type: 'select', value: 'A' });
  assert.equal(s.drafts.one, 'A'); assert.deepEqual(s.checked, {});
  s = sandboxStep(s, questions, { type: 'select', value: 'B' });
  s = sandboxStep(s, questions, { type: 'go', index: 1 });
  s = sandboxStep(s, questions, { type: 'select', value: 'C' });
  s = sandboxStep(s, questions, { type: 'go', index: 0 });
  assert.equal(s.drafts.one, 'B'); assert.equal(s.drafts.two, 'C');
  s = sandboxStep(s, questions, { type: 'check' }); assert.equal(s.checked.one, false);
  const again = sandboxStep(s, questions, { type: 'check' }); assert.equal(again, s);
  assert.equal(sandboxStep(s, questions, { type: 'select', value: 'A' }), s);
  s = sandboxStep(s, questions, { type: 'go', index: 1 });
  s = sandboxStep(s, questions, { type: 'check' }); assert.equal(s.checked.two, true);
  s = sandboxStep(s, questions, { type: 'finish' }); assert.equal(s.summary, true);
  assert.deepEqual(sandboxStep(s, questions, { type: 'again' }), emptySandbox());
});
test('no answer cannot be checked; navigation stays inside question list', () => {
  const s = emptySandbox(); assert.equal(sandboxStep(s, questions, { type: 'check' }), s);
  assert.equal(sandboxStep(s, questions, { type: 'go', index: -1 }).index, 0);
  assert.equal(sandboxStep(s, questions, { type: 'go', index: 99 }).index, 1);
});
test('sandbox numerical marking follows stored-key tolerance; invalid values fail', () => {
  const q = { id: 'n', answerType: 'Numerical', correctAnswer: '2' };
  assert(sandboxCorrect(q, '2.0')); assert(sandboxCorrect(q, '2.01'));
  assert(!sandboxCorrect(q, '2.1')); assert(!sandboxCorrect(q, 'Infinity'));
  assert(!sandboxCorrect({ ...q, correctAnswer: '' }, '0'));
});
test('draft restoration rejects corrupt data, arbitrary properties and overlong answers', () => {
  assert.deepEqual(readPracticeDrafts('{broken'), {});
  const id = 'a'.repeat(24);
  assert.deepEqual(readPracticeDrafts(JSON.stringify({ [id]: 'B', invalid: 'A', ['b'.repeat(24)]: 'x'.repeat(41) })), { [id]: 'B' });
});
