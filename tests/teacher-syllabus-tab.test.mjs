import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the teacher login has a Syllabus tab, after Batches and before Tests', () => {
  const tabs = read('src/navigation/role-tabs.tsx');
  const teacher = tabs.slice(tabs.indexOf('const TEACHER_TABS'), tabs.indexOf('const TUITION_TABS'));
  assert.match(teacher, /key: TEACHER_SYLLABUS_TAB,\s*label: 'Syllabus'[\s\S]*render: \(\) => <TeacherSyllabusScreen \/>/);
  const order = ["key: 'batches'", 'key: TEACHER_SYLLABUS_TAB', "key: 'tests'"].map((k) => teacher.indexOf(k));
  assert(order.every((i) => i >= 0), 'batches, syllabus and tests are all teacher tabs');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'Batches, then Syllabus, then Tests');
  // At most five tabs: the bottom bar's limit.
  assert((teacher.match(/^\s*(\{ \.\.\.PROFILE_TAB|\{ key:|\{\n\s*key:)/gm) ?? []).length <= 5);
});

test('the Syllabus tab marks topics with the shared, editable syllabus view', () => {
  const screen = read('src/screens/teacher/teacher-syllabus.tsx');
  assert.match(screen, /export const TEACHER_SYLLABUS_TAB = 'syllabus'/);
  // Keyed by batch, so a new batch starts on its own first subject.
  assert.match(screen, /<SyllabusProgressView key=\{batch\.id\} batchId=\{batch\.id\} subjects=\{batch\.mySubjects\} editable refreshKey=/);
  // Batches come from the overview the other teacher tabs share.
  assert.match(screen, /cacheKey: keys\.teacherOverview/);
});

test('the shared syllabus view reloads when its refresh key changes', () => {
  const view = read('src/screens/shared/syllabus-progress.tsx');
  assert.match(view, /refreshKey\?: string \| number/);
  assert.match(view, /\[batchId, subject, refreshKey\]/);
});
