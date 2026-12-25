import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Muted, SectionTitle, useLoad, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { SkeletonCard } from '@/components/states';
import { face } from '@/design/type';
import { Disclosure, ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import { LEVEL_TONE, questApi, type ClassTopic } from './api';
import { FeedbackRow } from './feedback-row';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

/**
 * The class's topics from a test, for its teachers (Quest AI plan §4): how the class did on each
 * topic, how many students are weak in it and, for weak topics, which wrong options were chosen
 * most and AI re-teaching notes built from those counts only. No student is named. A bad note can
 * be hidden (a new one is written).
 */
export function ClassTopicsSection({ testId }: { testId: string }) {
  const insights = useLoad(() => questApi.classInsights(testId), [testId], { cacheKey: `class-insights:${testId}` });
  return (
    <>
      <SectionTitle title="Topics to re-teach" />
      {insights.loading ? (
        <SkeletonCard rows={3} label="class topics" />
      ) : !insights.data ? (
        <Card>
          <Muted>{insights.error ?? "The class's topics couldn't be loaded."}</Muted>
          <Button label="Retry" variant="secondary" onPress={insights.reload} />
        </Card>
      ) : !insights.data.topics.some((t) => t.level === 'weak') ? (
        <Card><Muted>No topic is weak for the class in this test.</Muted></Card>
      ) : (
        insights.data.topics.filter((t) => t.level === 'weak').map((t) => <WeakTopic key={`${t.chapter}|${t.topic}`} topic={t} onHidden={insights.reload} />)
      )}
    </>
  );
}

function WeakTopic({ topic: t, onHidden }: { topic: ClassTopic; onHidden: () => void }) {
  const palette = usePalette();
  return (
    <Card>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: palette.foreground }]}>{t.label}</Text>
          {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{syllabusLabel(t.chapter)}</Text> : null}
        </View>
        <Badge label={t.levelLabel} tone={LEVEL_TONE[t.level]} />
      </View>
      <Text style={[styles.detail, { color: palette.foreground }]}>
        {t.shown === null ? 'Not answered' : `${Math.round(t.shown)}% shown correct`} · {t.weakStudents} student{t.weakStudents === 1 ? '' : 's'} weak in it
      </Text>
      {t.questions.length ? (
        <Disclosure icon={{ ios: 'chart.bar', android: 'bar_chart' }} title="What the class chose">
          {t.questions.map((q) => (
            <View key={q.index} style={styles.question}>
              <Text style={[styles.qLabel, { color: palette.foreground }]}>Q{q.index + 1} · answer {q.correctAnswer}</Text>
              <MathText text={q.questionText} fontSize={13} color={palette.mutedForeground} />
              <Text style={[styles.detail, { color: palette.foreground }]}>
                {Object.entries(q.chosen).map(([k, n]) => `${k}: ${n}${k === q.correctAnswer.trim() ? ' ✓' : ''}`).join('   ')}
                {q.skipped ? `   Skipped: ${q.skipped}` : ''}
              </Text>
            </View>
          ))}
        </Disclosure>
      ) : null}
      {t.notes?.status === 'ready' ? (
        <View style={styles.notes}>
          <Text style={[styles.qLabel, { color: palette.foreground }]}>AI re-teaching notes</Text>
          <ExplanationView explanation={t.notes} />
          <ExplanationNotice explanation={t.notes} />
          <FeedbackRow contentId={t.notes.id} kind="teacher" canHide onHidden={onHidden} />
        </View>
      ) : t.notes?.status === 'preparing' ? (
        <Muted>{"Re-teaching notes are being prepared from the class's answers."}</Muted>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontSize: 16, lineHeight: 22, fontFamily: face.bold },
  detail: { fontSize: 13, lineHeight: 18 },
  question: { gap: 4, paddingVertical: 6 },
  qLabel: { fontSize: 14, lineHeight: 20, fontFamily: face.bold },
  notes: { gap: 10, marginTop: 6 },
});
