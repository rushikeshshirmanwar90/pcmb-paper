import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Chips, Muted, SectionTitle, useLoad, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { SkeletonCard } from '@/components/states';
import { face } from '@/design/type';
import { Disclosure, ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import type { Explanation } from '@/features/ai-learning/api';
import { LEVEL_TONE, explanationName, questApi, type ClassTopic, type TopicExplanationRef } from './api';
import { FeedbackRow } from './feedback-row';
import { QuestionExplanationPanel } from './question-explanation';

/**
 * The class's topics from a test, for its teachers (Quest AI plan §4): how the class did on each
 * topic, how many students are weak in it and, for weak topics, which wrong options were chosen
 * most and AI re-teaching notes built from those counts only. No student is named. Below them,
 * the AI explanations students can read on each of the test's topics. Any of these can be hidden
 * (a new one is written).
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
        insights.data.topics.filter((t) => t.level === 'weak').map((t) => <WeakTopic key={`${t.chapter}|${t.topic}`} testId={testId} topic={t} onHidden={insights.reload} />)
      )}
      {insights.data ? <StudentExplanations topics={insights.data.topics} onHidden={insights.reload} /> : null}
    </>
  );
}

/** What students read: every stored explanation of the test's topics, so a teacher can check it and hide a bad one. */
function StudentExplanations({ topics, onHidden }: { topics: ClassTopic[]; onHidden: () => void }) {
  const palette = usePalette();
  const withText = topics.filter((t) => t.studentExplanations?.length);
  if (!withText.length) return null;
  return (
    <>
      <SectionTitle title="AI explanations students read" />
      <Card>
        <Muted>Open one to check it. Hide removes it for every student.</Muted>
        {withText.map((t) => (
          <Disclosure key={`${t.chapter}|${t.topic}`} icon={{ ios: 'sparkles', android: 'auto_awesome' }} title={t.label}>
            {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{t.chapter}</Text> : null}
            <TopicExplanations items={t.studentExplanations!} onHidden={onHidden} />
          </Disclosure>
        ))}
      </Card>
    </>
  );
}

function TopicExplanations({ items, onHidden }: { items: TopicExplanationRef[]; onHidden: () => void }) {
  const [chosen, setChosen] = useState(items[0].jobId);
  // After a hide the list is loaded again: the first one is shown unless the chosen one is still there.
  const item = items.find((e) => e.jobId === chosen) ?? items[0];
  return (
    <View style={styles.notes}>
      {items.length > 1 ? <Chips label="Explanation" choices={items.map((e) => e.jobId)} selected={item.jobId} labels={Object.fromEntries(items.map((e) => [e.jobId, `${explanationName(e)} · ${e.students}`]))} onChange={setChosen} /> : <Muted>{explanationName(item)}</Muted>}
      <Muted>{`${item.students} student${item.students === 1 ? ' is' : "s are"} given this one.`}</Muted>
      {item.status === 'ready' ? <StoredExplanation key={item.contentId} item={item} onHidden={onHidden} /> : <Muted>{item.status === 'preparing' ? 'It is being written.' : 'It is written when a student asks for it.'}</Muted>}
    </View>
  );
}

function StoredExplanation({ item, onHidden }: { item: TopicExplanationRef; onHidden: () => void }) {
  const [round, setRound] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [state, setState] = useState<{ value?: Explanation; error?: string }>({});
  useEffect(() => {
    let left = false;
    questApi.topicExplanation(item.jobId).then((value) => !left && setState({ value })).catch((e: Error) => !left && setState({ error: e.message }));
    return () => {
      left = true;
    };
  }, [item.jobId, round]);
  if (hidden) return <Muted>Hidden. Students no longer see that explanation.</Muted>;
  if (state.error) {
    return (
      <>
        <Muted>{state.error}</Muted>
        <Button label="Try again" variant="secondary" onPress={() => { setState({}); setRound((n) => n + 1); }} />
      </>
    );
  }
  if (!state.value) return <SkeletonCard rows={2} label="the explanation" />;
  return (
    <>
      <ExplanationView explanation={state.value} />
      <ExplanationNotice explanation={state.value} />
      <FeedbackRow contentId={state.value.contentId ?? item.contentId ?? item.jobId} kind="topic" canHide onHidden={() => { setHidden(true); onHidden(); }} />
    </>
  );
}

function WeakTopic({ testId, topic: t, onHidden }: { testId: string; topic: ClassTopic; onHidden: () => void }) {
  const palette = usePalette();
  return (
    <Card>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: palette.foreground }]}>{t.label}</Text>
          {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{t.chapter}</Text> : null}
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
              <QuestionExplanationPanel testId={testId} index={q.index} label="See the AI explanation" canHide />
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
