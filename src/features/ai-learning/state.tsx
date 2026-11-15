import React, { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { labGet } from './api';

const Selection = createContext({ studentId: 'synthetic-01', select: (_id: string) => {} });
export function LabProvider({ children }: PropsWithChildren) {
  const [studentId, select] = useState('synthetic-01');
  return <Selection.Provider value={{ studentId, select }}>{children}</Selection.Provider>;
}
export const useStudent = () => useContext(Selection);

export function useLab<T>(path: string) {
  const [retryCount, setRetry] = useState(0);
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>({ path });
  const requestKey = `${path}:${retryCount}`;
  useEffect(() => {
    const controller = new AbortController();
    labGet<T>(path, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ path: requestKey, data });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setResult({ path: requestKey, error: error.message || 'Cannot reach the local lab.' });
    });
    return () => controller.abort();
  }, [path, requestKey]);
  // A new selection cannot briefly render the previous student's response.
  return { ...(result.path === requestKey ? result : { path }), retry: () => setRetry(n => n + 1) };
}
