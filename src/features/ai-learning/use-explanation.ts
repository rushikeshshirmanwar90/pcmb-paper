import { useEffect, useRef, useState } from 'react';
import { labExplain, type ExplainMode, type Explanation } from './api';
import { useStudent } from './state';

export type ExplanationState = { mode: ExplainMode; busy: boolean; result?: Explanation; error?: string };

/**
 * On-demand explanations of one study cell: nothing is generated until the
 * student asks, each mode is asked for once per screen, and only one request
 * runs at a time. Never changes the student's progress.
 */
export function useExplanation(cell: string) {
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
    labExplain(studentId, cell, mode, request.signal).then(result => {
      if (request.signal.aborted) return;
      cache.current.set(mode, result); setState({ cell, mode, busy: false, result });
    }).catch((e: Error) => {
      if (!request.signal.aborted) setState({ cell, mode, busy: false, error: e.message || 'Study help is not available right now. Use your class notes or ask your teacher.' });
    }).finally(() => { pending.current = false; });
  };
  return { state: state?.cell === cell ? state : null, ask };
}
