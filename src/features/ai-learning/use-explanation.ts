import { useEffect, useRef, useState } from 'react';
import { labExplain, type ExplainMode, type Explanation } from './api';
import { useStudent } from './state';

/**
 * waiting: the explanation is being prepared in the background (Quest AI); position is its place
 * in line (0 while it is being written), null when unknown.
 */
export type ExplanationState = { mode: ExplainMode; busy: boolean; result?: Explanation; error?: string; waiting?: { position: number | null; since: number } };

/**
 * On-demand explanations of one study cell: nothing is generated until the
 * student asks, each mode is asked for once per screen, and only one request
 * runs at a time. Never changes the student's progress. level: the topic's
 * level from a test (Quest AI), sent so the explanation fits it while the
 * student's overall level isn't known yet.
 */
export function useExplanation(cell: string, level: string | null = null) {
  const { studentId } = useStudent();
  const [state, setState] = useState<(ExplanationState & { cell: string }) | null>(null);
  const pending = useRef(false);
  const cache = useRef(new Map<ExplainMode, Explanation>());
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const ask = (mode: ExplainMode) => {
    if (pending.current) return;
    const saved = cache.current.get(mode);
    if (saved) return setState({ cell, mode, busy: false, result: saved });
    pending.current = true;
    const request = new AbortController(); controller.current = request;
    setState(previous => ({ cell, mode, busy: true, result: previous?.result }));
    const onWaiting = (position: number | null) => {
      if (!request.signal.aborted) setState(previous => (previous ? { ...previous, waiting: { position, since: previous.waiting?.since ?? Date.now() } } : previous));
    };
    labExplain(studentId, cell, mode, request.signal, { level, onWaiting }).then(result => {
      if (request.signal.aborted) return;
      cache.current.set(mode, result); setState({ cell, mode, busy: false, result });
    }).catch((e: Error) => {
      if (!request.signal.aborted) setState({ cell, mode, busy: false, error: e.message || 'Study help is not available right now. Use your class notes or ask your teacher.' });
    }).finally(() => { pending.current = false; });
  };
  return { state: state?.cell === cell ? state : null, ask };
}

/** What to tell a student while their explanation is prepared in the background. */
export function waitingText(waiting: NonNullable<ExplanationState['waiting']>, now = Date.now()) {
  const line = waiting.position === 0 ? 'Being written now.' : waiting.position ? `Being prepared. You're #${waiting.position} in line.` : 'Being prepared.';
  // After a while: it carries on without them, and stays ready for when they come back.
  return now - waiting.since > 90_000 ? `${line} You can leave this page: it will be here when you come back.` : line;
}
