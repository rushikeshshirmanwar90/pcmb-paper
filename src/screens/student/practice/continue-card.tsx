import React from 'react';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Card, Icon, SectionTitle, useLoad, usePalette, type IconName, IconTile } from '@/components/kit';
import { programOf, programSubjects, questionBankOf, type SchoolStandard } from '@/constants/school';
import { useSignedInUser } from '@/context/auth-context';
import { useTabDataVersion } from '@/context/data-version';
import { assessmentHref, loadLastPractised, practiceSessionHref } from '@/screens/student/practice/practice-links';
import { summaryLine } from '@/screens/student/self-assessment';
import { ALL_CHAPTER_QUESTIONS, statsAt, type PracticeNode } from '@/screens/student/topic-practice';
import { studentApi, type AssessmentSummary } from '@/services/student-api';
import { face } from '@/design/type';
import { shape } from '@/design/student-shape';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

// "Continue where you left off" (Zeigarnik): one card, the most useful
// unfinished thing. An unfinished self-assessment comes first (its clock may be
// running); otherwise the topic practised last, while it still has questions
// left. One tap opens it straight away. Nothing shows when there's nothing to
// continue, or for programs without a question bank.

type Item = { kind: 'assessment'; a: AssessmentSummary } | { kind: 'topic'; node: PracticeNode; answered: number; questions: number };

/** What there is to continue: its name, a line about it and where it opens. Null when there's nothing (or no question bank). */
export type ContinueItem = { name: string; meta: string; icon: IconName; href: Href };

export function useContinueItem(): ContinueItem | null {
  const user = useSignedInUser();
  const program = programOf(user);
  const hasBank = questionBankOf(program) !== null;
  const version = useTabDataVersion('practice');
  const assessments = useLoad(() => studentApi.assessments(), [version], { enabled: hasBank, cacheKey: 'self-assessments' });
  const last = useLoad(() => loadLastPractised(user.id), [user.id, version], { enabled: hasBank });
  const lastPlace = last.data && programSubjects(program).includes(last.data.subject) ? last.data : null;
  const tree = useLoad(() => (lastPlace ? studentApi.practiceTree(lastPlace.subject) : Promise.resolve(null)), [lastPlace?.subject, version], {
    enabled: hasBank && !!lastPlace,
    cacheKey: lastPlace ? `practice-tree:${lastPlace.subject}` : undefined,
  });

  const unfinished = (assessments.data ?? []).find((a) => a.state === 'in-progress') ?? null;
  let item: Item | null = unfinished ? { kind: 'assessment', a: unfinished } : null;
  if (!item && lastPlace && tree.data?.subject === lastPlace.subject) {
    const stats = statsAt(tree.data.chapters, lastPlace);
    if (stats && stats.questions > 0 && stats.remaining > 0) {
      item = {
        kind: 'topic',
        node: { subject: lastPlace.subject, standard: lastPlace.standard as SchoolStandard, chapter: lastPlace.chapter, topic: lastPlace.topic },
        answered: stats.answered,
        questions: stats.questions,
      };
    }
  }
  if (!hasBank || !item) return null;
  return item.kind === 'assessment'
    ? { name: syllabusLabel(item.a.title), meta: `Self-assessment · ${summaryLine(item.a)}`, icon: { ios: 'pause.circle', android: 'pause_circle' }, href: assessmentHref({ kind: 'session', id: item.a.id }) }
    : {
        name: syllabusLabel(item.node.topic) ?? `${syllabusLabel(item.node.chapter)} · ${ALL_CHAPTER_QUESTIONS}`,
        meta: `${item.node.subject}${item.node.topic ? ` · ${syllabusLabel(item.node.chapter)}` : ''} · ${item.answered} of ${item.questions} done`,
        icon: { ios: 'book', android: 'menu_book' },
        href: practiceSessionHref(item.node, 'continue'),
      };
}

export function ContinueCard({ title = 'Continue' }: { title?: string }) {
  const palette = usePalette();
  const router = useRouter();
  const item = useContinueItem();
  if (!item) return null;
  const { name, meta, icon } = item;

  return (
    <>
      {item ? (
        <>
          <SectionTitle title={title} />
          <Card style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Continue ${name}. ${meta}`}
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.muted }]}
            >
              <IconTile icon={icon} tone="accent" />
              <View style={styles.flex}>
                <Text style={[styles.title, { color: palette.foreground }]} numberOfLines={2}>
                  {name}
                </Text>
                <Text style={[styles.meta, { color: palette.mutedForeground }]} numberOfLines={2}>
                  {meta}
                </Text>
              </View>
              <Text style={[styles.action, { color: palette.primaryInk }]}>Continue</Text>
              <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={16} />
            </Pressable>
          </Card>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, borderRadius: shape.radius.lg - 2 },
  tile: { width: 40, height: 40, borderRadius: shape.radius.sm, borderWidth: shape.border, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, lineHeight: 20, fontFamily: face.bold },
  meta: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  action: { fontSize: 15, fontFamily: face.bold, textDecorationLine: shape.link },
});
