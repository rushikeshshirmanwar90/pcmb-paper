import { useSyncExternalStore } from 'react';

// A tapped "test" notification names a test: the Tests tab opens it. Same pattern as
// screens/tuition/people-nav.ts: the request waits here until the screen takes it, so it works
// whether the tab was already showing or is only now being built. A test that isn't finished opens
// on its start page, as when its card is tapped; it never starts by itself.

let pending: { testId: string; id: number } | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** The notification said: open this test. The latest tap wins. */
export function openTestFromNotification(testId: string) {
  pending = { testId, id: nextId++ };
  notify();
}

/** The test to open, once: asking again gives null. */
export function takeTestRequest(): string | null {
  if (!pending) return null;
  const { testId } = pending;
  pending = null;
  notify();
  return testId;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => pending;

/** Re-renders when a request arrives; the screen then takes it. */
export function useTestRequest() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
