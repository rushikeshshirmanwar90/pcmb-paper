// Notification taps: a batch enrollment request opens People › Students;
// every other notification keeps opening its own tab.
//   node --experimental-strip-types --test tests/notification-route.test.mjs
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { routeForNotification } from '../src/services/notification-route.ts';
import { openTestFromNotification, takeTestRequest } from '../src/screens/student/tests-nav.ts';

describe('routeForNotification', () => {
  test('a batch enrollment request opens People › Students, even with a stale home tab', () => {
    assert.deepEqual(routeForNotification({ tab: 'home', kind: 'batch-enrollment' }), { tab: 'people', showStudents: true });
    assert.deepEqual(routeForNotification({ kind: 'batch-enrollment' }), { tab: 'people', showStudents: true });
  });
  test('legacy join requests, tests and reminders keep their tab', () => {
    assert.deepEqual(routeForNotification({ tab: 'home', kind: 'join-request' }), { tab: 'home' });
    assert.deepEqual(routeForNotification({ tab: 'tests', kind: 'test' }), { tab: 'tests' });
    assert.deepEqual(routeForNotification({ tab: 'home', kind: 'timetable' }), { tab: 'home' });
  });
  test('a test notification names its test, so that test opens (F6)', () => {
    const testId = '6b1dad869c6c64e482337037';
    assert.deepEqual(routeForNotification({ tab: 'tests', kind: 'test', testId }), { tab: 'tests', testId });
    // Without an id (older servers) or with a malformed one, the Tests tab is all that opens.
    assert.deepEqual(routeForNotification({ tab: 'tests', kind: 'test' }), { tab: 'tests' });
    for (const bad of ['', 'xyz', `${testId}x`, 42, null, { $ne: 1 }]) assert.deepEqual(routeForNotification({ tab: 'tests', kind: 'test', testId: bad }), { tab: 'tests' }, String(bad));
    // Other kinds never carry one.
    assert.deepEqual(routeForNotification({ tab: 'home', kind: 'timetable', testId }), { tab: 'home' });
  });
  test('no usable data means no navigation', () => {
    assert.equal(routeForNotification(undefined), null);
    assert.equal(routeForNotification({ kind: 'x' }), null);
  });
});

describe('the test a notification asked for', () => {
  const testId = '6b1dad869c6c64e482337037';
  test('is handed over once: the Tests tab opens it, and a later visit to the tab does not open it again', () => {
    assert.equal(takeTestRequest(), null);
    openTestFromNotification(testId);
    assert.equal(takeTestRequest(), testId);
    assert.equal(takeTestRequest(), null);
  });
  test('the latest tap wins', () => {
    openTestFromNotification(testId);
    openTestFromNotification('aaaaaaaaaaaaaaaaaaaaaaaa');
    assert.equal(takeTestRequest(), 'aaaaaaaaaaaaaaaaaaaaaaaa');
  });
});
