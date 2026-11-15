import React, { type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/app-text';
import { Card, usePalette } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { type Area, type Stats } from './api';
import { useStudent } from './state';

export const percent = (value: number | null | undefined) => value == null ? 'Unavailable' : `${value}%`;
export const stateLabel = (value: string) => value.replace(/\b\w/g, c => c.toUpperCase());
export function Copy({ children, title = false }: PropsWithChildren<{ title?: boolean }>) {
  const p = usePalette();
  return <Text style={{ color: p.foreground, fontSize: title ? 20 : 15, lineHeight: title ? 28 : 23, fontWeight: title ? '700' : '400' }}>{children}</Text>;
}
export function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const p = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, { borderColor: p.borderStrong, backgroundColor: pressed ? p.muted : p.card }]}><Copy>{label}</Copy></Pressable>;
}
export function Page({ title, children }: PropsWithChildren<{ title: string }>) {
  const { studentId } = useStudent();
  return <StackScreen title={title} subtitle="AI Learning · Synthetic demonstration" onBack={() => router.canGoBack() ? router.back() : router.replace('/ai-learning')}>
    <View style={styles.content}><Copy>SYNTHETIC DATA · {studentId}</Copy><Action label="Switch synthetic student" onPress={() => router.push('/ai-learning/students')} />{children}</View>
  </StackScreen>;
}
export function Loading() {
  const p = usePalette();
  return <View accessibilityLabel="Loading learning data" accessibilityState={{ busy: true }} style={{ gap: 12 }}><Copy>Loading learning evidence…</Copy>{[0,1,2].map(i => <View key={i} style={{ height: 90, borderRadius: 16, backgroundColor: p.muted }} />)}</View>;
}
export function Failure({ error, retry }: { error: string; retry: () => void }) {
  return <Card><Copy title>Could not load this view</Copy><Copy>{error}</Copy><Action label="Retry" onPress={retry} /></Card>;
}
export function Empty({ message }: { message: string }) { return <Card><Copy>{message}</Copy></Card>; }
export function Meter({ label, value }: { label: string; value: number | null }) {
  const p = usePalette();
  return <View style={{ gap: 6 }} accessibilityLabel={`${label}: ${percent(value)}`}><Copy>{label}: {percent(value)}</Copy><View style={{ backgroundColor: p.muted, height: 10, borderRadius: 5 }}><View style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%`, height: 10, backgroundColor: p.primary, borderRadius: 5 }} /></View></View>;
}
export function Evidence({ stats }: { stats: Stats }) {
  return <View style={{ gap: 5 }}><Copy>{stateLabel(stats.classification)} · Accuracy {percent(stats.accuracy)}</Copy><Copy>{stats.attempted} attempts · {stats.correct} correct · {stats.wrong} incorrect · {stats.skipped} skipped</Copy><Copy>{stats.distinctQuestions} distinct questions · {stats.assessmentCount} sessions</Copy><Copy>Evidence confidence: {Math.round(stats.confidence * 100)}% (heuristic)</Copy><Copy>Trend: {stateLabel(stats.trend)}{stats.improvement == null ? '' : ` · ${stats.improvement > 0 ? '+' : ''}${stats.improvement} percentage points`}</Copy></View>;
}
export function openTopic(area: { key: string }) { router.push({ pathname: '/ai-learning/topic', params: { cell: area.key } }); }
export function AreaCard({ area, why = false }: { area: Area; why?: boolean }) {
  return <Card><Copy title>{area.subtopic || area.topic || area.subject}</Copy><Copy>{area.subject}{area.topic ? ` · ${area.topic}` : ''}</Copy><Evidence stats={area} />{why && <Copy>Accuracy is below 40%, with at least 10 attempts, 5 distinct questions and 2 sessions. These errors support revision; they do not diagnose a misconception.</Copy>}{area.topic && <Action label="Open topic" onPress={() => openTopic(area)} />}</Card>;
}
const styles = StyleSheet.create({ content: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 16, paddingBottom: 32 }, action: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' } });
