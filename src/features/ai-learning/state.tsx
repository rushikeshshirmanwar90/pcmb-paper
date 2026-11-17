import React, { createContext, useCallback, useContext, useState, type PropsWithChildren } from 'react';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/context/auth-context';
import { labGet, type Companion, type Student } from './api';
import { localLearningDemo } from './config';
import { resumeKey, validResume } from './navigation';
import { useDataVersion } from '@/context/data-version';

type Cached = { data: unknown; at: number };
// `demo` is true only while a synthetic profile is selected; `canSwitch` marks local demo builds.
const Selection = createContext({ studentId: 'me', demo: false, canSwitch: false, signedIn: false, select: (_id: string) => {}, cache: new Map<string, Cached>() });
export function LabProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const signedInStudent = user?.role === 'student';
  // A signed-in student opens their own profile; synthetic data is for signed-out local demos only.
  const [studentId, setStudent] = useState(localLearningDemo && !signedInStudent ? 'synthetic-01' : 'me');
  const [cache] = useState(() => new Map<string, Cached>());
  const select = (id: string) => { cache.clear(); setStudent(id); };
  return <Selection.Provider value={{ studentId, demo: localLearningDemo && studentId !== 'me', canSwitch: localLearningDemo, signedIn: signedInStudent, select, cache }}>{children}</Selection.Provider>;
}
export const useStudent = () => useContext(Selection);

export function useLab<T>(path: string, fresh = false) {
  const { cache } = useStudent();
  const version = useDataVersion();
  const [retryCount, setRetry] = useState(0);
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>({ path });
  const requestKey = `${path}:${retryCount}:${version}`;
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    // Only the compact plan is cached in this mounted student's navigation tree.
    // Question bodies and released mistakes are re-authorized on every visit.
    const cacheable = path.endsWith('/companion');
    const cacheKey = `${path}:${version}`;
    const hit = cacheable ? cache.get(cacheKey) : undefined;
    if (!fresh && retryCount === 0 && hit && Date.now() - hit.at < 30000) {
      setResult({ path: requestKey, data: hit.data as T });
      return () => controller.abort();
    }
    labGet<T>(path, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (cacheable) {
        for (const key of cache.keys()) if (key.startsWith(`${path}:`)) cache.delete(key);
        cache.set(cacheKey, { data, at: Date.now() });
      }
      setResult({ path: requestKey, data });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setResult({ path: requestKey, error: error.message || 'Your study plan could not be loaded. Please try again.' });
    });
    return () => {
      controller.abort();
      // Never keep previously authorized question bodies on a blurred screen.
      if (!cacheable) setResult({ path: requestKey });
    };
  }, [path, requestKey, retryCount, cache, fresh, version]));
  return { ...(result.path === requestKey ? result : { path }), retry: () => setRetry(n => n + 1) };
}
export function useCompanion(fresh = false) {
  const { studentId } = useStudent();
  return useLab<Companion>(`students/${studentId}/companion`, fresh);
}

// A last-opened topic is a bookmark, never evidence of learning or completion.
export function useResume(student?: Student) {
  const scope = student ? resumeKey(student) : '';
  const [saved, setSaved] = useState<{ scope: string; cell: string } | null>(null);
  useFocusEffect(useCallback(() => {
    let current = true;
    if (scope) void AsyncStorage.getItem(scope).then(value => {
      const cell = validResume(value);
      if (current) setSaved(cell ? { scope, cell } : null);
    }).catch(() => { if (current) setSaved(null); });
    return () => { current = false; };
  }, [scope]));
  const remember = useCallback((cell: string) => {
    if (scope) void AsyncStorage.setItem(scope, JSON.stringify({ cell })).catch(() => {});
  }, [scope]);
  return { cell: saved?.scope === scope ? saved.cell : null, remember };
}
