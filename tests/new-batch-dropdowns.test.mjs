import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { classText, deriveScope, printedClass } from '../src/screens/teacher/create-test/scope.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const source = read('src/screens/tuition/new-batch-screen.tsx');
const batches = read('src/screens/tuition/tuition-batches.tsx');

test('Create Batch picks the program, class and year from dropdown lists, one each', () => {
  for (const label of ['Program', 'Class', 'Academic year']) {
    assert.match(source, new RegExp(String.raw`<DropdownSelect\s+label="${label}"\s+required`), label);
  }
  assert.doesNotMatch(source, /<Chips\b/, 'no button rows left');
});

test('the class is 11th, 12th or both, and a batch of both is one batch sent as "both"', () => {
  assert.match(batches, /BATCH_CLASSES: readonly BatchClass\[\] = \[\.\.\.SCHOOL_STANDARDS, BOTH\]/);
  assert.match(batches, /both: 'Both \(11th and 12th\)'/);
  // One createBatch, with the class picked (including 'both').
  assert.match(source, /await tuitionApi\.createBatch\(\{ program, standard, academicYear, name: name\.trim\(\), subjects \}\)/);
  assert.doesNotMatch(source, /for \(const \{ standard, name \} of names\)/, 'never one batch per class');
  // Batch settings offer the same three, and an older batch with no class shows as both.
  assert.match(batches, /<DropdownSelect\s+label="Class"/);
  assert.match(batches, /classOfBatch = \(b: Pick<Batch, 'standard'>\): BatchClass => b\.standard \?\? BOTH/);
});

test('subjects are a multi-select dropdown, kept in the program order', () => {
  assert.match(source, /<MultiSelectDropdown\s+label="Subjects \*"/);
  assert.match(source, /PROGRAM_INFO\[program\]\.allowed\.filter\(\(s\) => picked\.includes\(s\)\)/);
  assert.doesNotMatch(source, /<MultiChips\b/);
});

test('Create Test covers every class its batches are taught: both for 11th + 12th or a batch of both', () => {
  const batch = (id, standard, over = {}) => ({ id, name: id, program: 'JEE', standard, subjects: ['Physics', 'Chemistry', 'Mathematics'], questionBank: 'JEE', ...over });
  const both = deriveScope([batch('a', null, { bothStandards: true })]);
  assert.equal(both.standard, 'both');
  assert.equal(both.label, 'Competitive / JEE / 11th & 12th');
  // An 11th batch and a 12th batch: questions from both classes.
  assert.equal(deriveScope([batch('a', '11th'), batch('b', '12th')]).standard, 'both');
  // A batch of both with a 12th batch: still both, so the both batch gets its 11th questions too.
  assert.equal(deriveScope([batch('a', null, { bothStandards: true }), batch('b', '12th')]).standard, 'both');
  // Batches all of one class keep that class.
  assert.equal(deriveScope([batch('a', '12th'), batch('b', '12th')]).standard, '12th');
  // Different exams still can't share a test.
  assert.match(deriveScope([batch('a', '11th'), batch('n', '11th', { questionBank: 'NEET', program: 'NEET' })]).error, /can't share one test/);
  assert.equal(classText('both'), '11th & 12th');
  assert.equal(classText('12th'), 'Class 12');
  assert.equal(printedClass('both'), '11th & 12th');
  assert.equal(printedClass('11th'), '11th');
});
