import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';
import * as bankScope from '../src/screens/teacher/make-pdf/bank-scope.ts';
import * as testQuestions from '../src/screens/teacher/test-questions.ts';
import * as scope from '../src/screens/teacher/create-test/scope.ts';

// retake.ts imports its neighbours without file extensions, as the app's bundler allows; load it with those mapped.
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const exports = {};
const deps = { '../make-pdf/bank-scope': bankScope, '../test-questions': testQuestions, './scope': scope };
runInNewContext(ts.transpileModule(read('src/screens/teacher/create-test/retake.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, require: id => { assert.ok(id in deps, id); return deps[id]; } });
// Results come from another VM context: compared as plain JSON.
const plain = v => JSON.parse(JSON.stringify(v));
const retakeDraft = (...a) => plain(exports.retakeDraft(...a));
const { retakeTitle } = exports;

const batch = (id, over = {}) => ({ id, name: `Batch ${id}`, program: 'JEE', standard: '12th', subjects: ['Physics', 'Chemistry', 'Mathematics'], questionBank: 'JEE', ...over });
const copy = (id, subject) => ({ sourceId: id, subject, questionText: `Q ${id}`, optionA: '1', optionB: '2', optionC: '3', optionD: '4', correctAnswer: 'A', answerType: 'MCQ', explanation: '', chapter: 'C', topic: 'T' });
const detail = (over = {}) => ({
  test: { id: 't1', title: 'Kinematics weekly', subject: 'Physics, Chemistry', standard: '12th', batch: { id: 'b1', name: 'Batch b1' }, batches: [{ id: 'b1', name: 'Batch b1' }, { id: 'b2', name: 'Batch b2' }], marksPerQuestion: 4, negativeMarks: 1, durationMinutes: 90, ...over },
  questions: [copy('p1', 'Physics'), copy('c1', 'Chemistry'), copy('p2', 'Physics')],
});

test('the title says Retake once', () => {
  assert.equal(retakeTitle('Kinematics weekly'), 'Kinematics weekly (Retake)');
  assert.equal(retakeTitle('Kinematics weekly (Retake)'), 'Kinematics weekly (Retake)');
});

test('a retake fills the questions by subject, the batches still available, and the marking; open to all students', () => {
  const draft = retakeDraft(detail(), [batch('b1'), batch('b2'), batch('b3')]);
  assert.equal(draft.title, 'Kinematics weekly (Retake)');
  assert.deepEqual(draft.batchIds, ['b1', 'b2']);
  assert.deepEqual(draft.selections.map(s => [s.subject, s.questions.map(q => q._id)]), [['Physics', ['p1', 'p2']], ['Chemistry', ['c1']]]);
  assert.deepEqual(draft.selections[0].scope, { ...bankScope.EMPTY_BANK_SCOPE, course: 'Competitive', standard: '12th', exam: 'JEE', subject: 'Physics', search: '' });
  assert.deepEqual(draft.questions.map(q => q._id), ['p1', 'p2', 'c1']);
  assert.equal(draft.subject, 'Physics, Chemistry');
  assert.deepEqual([draft.correct, draft.wrong, draft.minutes], ['4', '1', '90']);
  assert.equal(draft.audienceMode, 'all');
  assert.deepEqual(draft.excludedStudentIds, []);
  assert.equal(draft.retakeOf, 't1');
  // A batch the teacher no longer has is left out.
  assert.deepEqual(retakeDraft(detail(), [batch('b2')]).batchIds, ['b2']);
});

test('a retake says why it cannot be filled in', () => {
  assert.match(retakeDraft(detail(), [batch('b9')]).error, /batches/);
  assert.match(retakeDraft(detail(), [batch('b1', { subjects: ['Physics'] })]).error, /Chemistry/);
});

test('the menu offers Retake for closed tests, and it opens Create Test with only the test id', () => {
  const menu = read('src/screens/teacher/test-card-menu.tsx');
  assert.match(menu, /label: 'Retake this test'/);
  const tests = read('src/screens/teacher/teacher-tests.tsx');
  assert.match(tests, /\/create-test\?retakeOf=\$\{encodeURIComponent\(menuTest\.id\)\}/);
});
