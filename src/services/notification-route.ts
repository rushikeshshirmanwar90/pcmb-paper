// Where a tapped notification leads, from its data payload. Pure, so it is
// testable without the notifications module.

export type NotificationRoute = { tab: string; showStudents?: boolean; testId?: string };

export function routeForNotification(data: unknown): NotificationRoute | null {
  const d = (data ?? {}) as { tab?: unknown; kind?: unknown };
  // A student asked to join a batch: People › Students, where pending enrollments wait.
  if (d.kind === 'batch-enrollment') return { tab: 'people', showStudents: true };
  if (typeof d.tab !== 'string') return null;
  // A test notification names its test (a 24-digit hex id); anything else only opens the tab.
  const testId = (d as { testId?: unknown }).testId;
  if (d.kind === 'test' && typeof testId === 'string' && /^[a-f0-9]{24}$/.test(testId)) return { tab: d.tab, testId };
  return { tab: d.tab };
}
