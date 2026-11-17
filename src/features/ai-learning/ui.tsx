import React, { type PropsWithChildren } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/app-text';
import { Button, Card, Icon, usePalette, type IconName } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { type StudyArea } from './api';
import { useStudent } from './state';

export const percent = (value: number | null | undefined) => value == null ? 'Not available yet' : `${value}%`;
export function Copy({ children, title = false, muted = false }: PropsWithChildren<{ title?: boolean; muted?: boolean }>) {
  const p = usePalette();
  return <Text accessibilityRole={title ? 'header' : undefined} style={{ color: muted ? p.mutedForeground : p.foreground, fontSize: title ? 20 : 15, lineHeight: title ? 27 : 22, fontWeight: title ? '700' : '400' }}>{children}</Text>;
}
export function Action({ label, onPress, primary = false, disabled = false, loading = false }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; loading?: boolean }) {
  return <Button label={label} accessibilityLabel={label} onPress={onPress} disabled={disabled} loading={loading} variant={primary ? 'primary' : 'secondary'} style={{ minHeight: 48 }} />;
}
export function Page({ title, children, retry, scrollRef }: PropsWithChildren<{ title: string; retry?: () => void; scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>> }>) {
  const { demo, canSwitch } = useStudent();
  return <StackScreen scrollRef={scrollRef} title={title} subtitle={demo ? 'Demo profile · AI Learning' : 'AI Learning'} onRefresh={retry} onBack={() => router.canGoBack() ? router.back() : router.replace('/')}>
    <View collapsable={false} style={styles.content}>{children}{canSwitch && <Action label="Switch Demo Student" onPress={() => router.push('/ai-learning/students')} />}</View>
  </StackScreen>;
}
export function Loading() {
  const p = usePalette();
  return <View accessibilityLabel="Loading your study plan" accessibilityState={{ busy: true }} style={{ gap: 12 }}><Copy>Getting your next step ready…</Copy>{[130, 70, 70].map((height,i) => <View key={i} style={{ height, borderRadius: 16, backgroundColor: p.muted }} />)}</View>;
}
export function Failure({ error, retry }: { error: string; retry: () => void }) {
  return <Card><Copy title>Let’s try that again</Copy><Copy>{error}</Copy><Action label="Retry" onPress={retry} /></Card>;
}
export function Empty({ message }: { message: string }) { return <Card><Copy>{message}</Copy></Card>; }
export function Meter({ label, value }: { label: string; value: number | null }) {
  const p = usePalette();
  return <View style={{ gap: 6 }} accessibilityLabel={`${label}: ${percent(value)}`}><Copy>{label}: {percent(value)}</Copy><View style={{ backgroundColor: p.muted, height: 8, borderRadius: 4 }}><View style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%`, height: 8, backgroundColor: p.primary, borderRadius: 4 }} /></View></View>;
}
export function openTopic(area: { key: string }) { router.push({ pathname: '/ai-learning/topic', params: { cell: area.key } }); }
export function Label({ children }: PropsWithChildren) {
  const p = usePalette();
  return <Text style={{ color: p.foreground, fontSize: 12, lineHeight: 18, fontWeight: '700', letterSpacing: 1 }}>{children}</Text>;
}
export function StudyCard({ area, primary = false, compact = false }: { area: StudyArea; primary?: boolean; compact?: boolean }) {
  const p = usePalette();
  return <Card style={primary ? { borderColor: p.primary, borderWidth: 2 } : undefined}>
    <Label>{primary ? 'WHAT TO STUDY NEXT' : area.priority.toUpperCase()}</Label>
    <Copy muted>{area.subject} · {area.chapter}{area.foundation ? ' · Class 11 revision' : ''}</Copy>
    <Copy title>{area.title}</Copy>
    {!compact && <Copy>{area.reason}</Copy>}
    <Action label={primary ? 'Start Learning' : `Study ${area.title}`} primary={primary} onPress={() => openTopic(area)} />
  </Card>;
}
export function QuickLink({ label, icon, onPress }: { label: string; icon: IconName['android']; onPress: () => void }) {
  const p = usePalette();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon name={{ ios: 'book', android: icon }} color={p.foreground} size={22} /><View style={{ flex: 1 }}><Action label={label} onPress={onPress} /></View></View>;
}
const styles = StyleSheet.create({ content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 16, paddingBottom: 24 } });
