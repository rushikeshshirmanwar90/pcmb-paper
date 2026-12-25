import React, { type PropsWithChildren } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';
import { router } from 'expo-router';
import { NeoText } from '@/design/neo-kit';
import { Button, Card, Icon, ProgressBar, SkeletonCards, usePalette, type IconName } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { type StudyArea } from './api';
import { useStudent } from './state';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

export const percent = (value: number | null | undefined) => value == null ? 'Not available yet' : `${value}%`;

// NeoText variants give Copy/Label the student "neo" type scale instead of
// hand-rolled font sizes; colours still come from the kit palette.
export function Copy({ children, title = false, muted = false }: PropsWithChildren<{ title?: boolean; muted?: boolean }>) {
  return <NeoText variant={title ? 'heading' : 'body'} soft={muted} accessibilityRole={title ? 'header' : undefined}>{children}</NeoText>;
}

export function Action({ label, onPress, primary = false, disabled = false, loading = false }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; loading?: boolean }) {
  // The kit Button already defaults to a 48pt height, so no minHeight override is needed.
  return <Button label={label} accessibilityLabel={label} onPress={onPress} disabled={disabled} loading={loading} variant={primary ? 'primary' : 'secondary'} />;
}

export function Page({ title, children, retry, scrollRef }: PropsWithChildren<{ title: string; retry?: () => void; scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>> }>) {
  const { demo, canSwitch } = useStudent();
  return <StackScreen scrollRef={scrollRef} title={title} subtitle={demo ? 'Demo profile · AI Learning' : 'AI Learning'} onRefresh={retry} onBack={() => router.canGoBack() ? router.back() : router.replace('/')}>
    <View collapsable={false} style={styles.content}>{children}{canSwitch && <Action label="Switch Demo Student" onPress={() => router.push('/ai-learning/students')} />}</View>
  </StackScreen>;
}

// Kit skeleton stands in for the study-plan cards on first load.
export function Loading() {
  return <SkeletonCards count={3} label="Loading your study plan" />;
}

// Preserves the "Retry" label and callback exactly; ErrorView's default action
// is "Try again", so this stays a kit Card + Button composition.
export function Failure({ error, retry }: { error: string; retry: () => void }) {
  return <Card><Copy title>Let’s try that again</Copy><Copy>{error}</Copy><Action label="Retry" onPress={retry} /></Card>;
}

export function Empty({ message }: { message: string }) { return <Card><Copy>{message}</Copy></Card>; }

export function Meter({ label, value }: { label: string; value: number | null }) {
  return <View style={{ gap: 6 }} accessibilityLabel={`${label}: ${percent(value)}`}><Copy>{label}: {percent(value)}</Copy><ProgressBar value={value ?? 0} /></View>;
}

export function openTopic(area: { key: string }) { router.push({ pathname: '/ai-learning/topic', params: { cell: area.key } }); }

// overline is the kit eyebrow scale; colour is kept on the foreground (ink) to
// match the existing labels rather than the variant's softer inkSoft.
export function Label({ children }: PropsWithChildren) {
  const p = usePalette();
  return <NeoText variant="overline" style={{ color: p.foreground }}>{children}</NeoText>;
}

export function StudyCard({ area, primary = false, compact = false }: { area: StudyArea; primary?: boolean; compact?: boolean }) {
  const p = usePalette();
  return <Card style={primary ? { borderColor: p.primary, borderWidth: 2 } : undefined}>
    <Label>{primary ? 'WHAT TO STUDY NEXT' : area.priority.toUpperCase()}</Label>
    <Copy muted>{area.subject} · {syllabusLabel(area.chapter)}{area.foundation ? ' · Class 11 revision' : ''}</Copy>
    <Copy title>{area.title}</Copy>
    {!compact && <Copy>{area.reason}</Copy>}
    <Action label={primary ? 'Start Learning' : `Study ${area.title}`} primary={primary} onPress={() => openTopic(area)} />
  </Card>;
}

export function QuickLink({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const p = usePalette();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon name={icon} color={p.foreground} size={22} /><View style={{ flex: 1 }}><Action label={label} onPress={onPress} /></View></View>;
}

const styles = StyleSheet.create({ content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 16, paddingBottom: 24 } });
