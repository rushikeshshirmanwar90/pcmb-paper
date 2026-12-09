import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the tuition login has the same Test Room as teachers: create tests and every card option', () => {
  const tabs = read('src/navigation/role-tabs.tsx');
  const tuition = tabs.slice(tabs.indexOf('const TUITION_TABS'), tabs.indexOf('const STUDENT_TABS'));
  assert.match(tuition, /key: 'tests'[\s\S]*render: \(\) => <TeacherTestsScreen \/>/);
  assert.doesNotMatch(tabs, /TuitionTestsScreen/);
  const room = read('src/screens/teacher/teacher-tests.tsx');
  assert.match(room, /label="Create test"/);
  for (const option of ['Download PDF', 'Generate Smart PDF', 'View result', 'Retake this test']) assert.match(read('src/screens/teacher/test-card-menu.tsx'), new RegExp(`label: '${option}'`));
});

test("batches come from the tuition's own list, not the teacher-only overview", () => {
  const hook = read('src/screens/teacher/test-room-batches.ts');
  assert.match(hook, /tuitionApi\.batches\(\)/);
  assert.match(hook, /enabled: enabled && !tuition/);
  assert.match(hook, /mySubjects: b\.subjects/);
  for (const file of ['teacher-tests.tsx', 'test-management-screen.tsx']) {
    const source = read(`src/screens/teacher/${file}`);
    assert.match(source, /useTestRoomBatches\(/, file);
    assert.doesNotMatch(source, /schoolApi\.teacherOverview\(\)/, file);
  }
});
