import { useSyncExternalStore } from 'react';
import { labExplain, type ExplainMode, type Explanation } from '@/features/ai-learning/api';

// Mr. Owl's explanations: the server's AI explanation of a topic (POST
// /ai-learning/me/explain), asked for when the student taps Explain and kept
// here for the app session, by student, topic and mode. So closing Mr. Owl
// doesn't stop one being prepared (it shows when they come back), and asking
// again, from the same chat or another, never makes the server write it twice.
// A request already under way or done is never sent again; one that failed is
// retried on the next ask. Each chat keeps its own copy once it comes
// (chat-store.ts explainIn), so an old chat shows it after the app restarts.

/** waiting: being prepared in the background (position in line, 0 while being written). */
export type ExplainEntry = { status: 'busy' | 'ready' | 'error'; result?: Explanation; error?: string; waiting?: { position: number | null; since: number } };

/** Enough for a long chat; the oldest finished ones go first. */
const KEEP = 40;

type Request = { owner: string; controller: AbortController; done: Promise<Explanation | null> };

const entries = new Map<string, ExplainEntry>();
const requests = new Map<string, Request>();
const listeners = new Set<() => void>();

const keyOf = (owner: string, cell: string, mode: ExplainMode) => JSON.stringify([owner, cell, mode]);

function put(key: string, entry: ExplainEntry) {
  entries.delete(key);
  entries.set(key, entry);
  for (const old of entries.keys()) {
    if (entries.size <= KEEP) break;
    if (!requests.has(old)) entries.delete(old);
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Asks for a topic's explanation in a mode, unless it's already under way or done. Resolves with
 * it (at once if it's here), or null if it failed or was stopped. `owner`: the signed-in student's id.
 */
export function askExplanation(owner: string, cell: string, mode: ExplainMode): Promise<Explanation | null> {
  const key = keyOf(owner, cell, mode);
  const now = entries.get(key);
  if (now?.status === 'ready' && now.result) return Promise.resolve(now.result);
  const running = requests.get(key);
  if (running) return running.done;
  const controller = new AbortController();
  let settle: (result: Explanation | null) => void = () => {};
  const done = new Promise<Explanation | null>((resolve) => {
    settle = resolve;
  });
  // Listed first, so making room for it never drops it.
  requests.set(key, { owner, controller, done });
  put(key, { status: 'busy' });
  labExplain('me', cell, mode, controller.signal, {
    onWaiting: (position) => {
      if (controller.signal.aborted) return;
      put(key, { status: 'busy', waiting: { position, since: entries.get(key)?.waiting?.since ?? Date.now() } });
    },
  })
    .then(
      (result) => {
        if (controller.signal.aborted) return settle(null);
        put(key, { status: 'ready', result });
        settle(result);
      },
      (e: unknown) => {
        if (!controller.signal.aborted) put(key, { status: 'error', error: e instanceof Error && e.message ? e.message : "I couldn't explain this just now. Try again in a little while." });
        settle(null);
      },
    )
    .finally(() => {
      if (requests.get(key)?.controller === controller) requests.delete(key);
    });
  return done;
}

/** The explanation of a topic in a mode, as it is now: null before it's asked for. */
export function useExplanationEntry(owner: string, cell: string, mode: ExplainMode): ExplainEntry | null {
  const key = keyOf(owner, cell, mode);
  const read = () => entries.get(key) ?? null;
  return useSyncExternalStore(subscribe, read, read);
}

/** Stops waiting for a student's explanations and forgets them (they signed out, or Mr. Owl went away). */
export function forgetExplanations(owner: string) {
  for (const [key, r] of requests) {
    if (r.owner !== owner) continue;
    r.controller.abort();
    requests.delete(key);
  }
  for (const key of [...entries.keys()]) if ((JSON.parse(key) as string[])[0] === owner) entries.delete(key);
  listeners.forEach((l) => l());
}
