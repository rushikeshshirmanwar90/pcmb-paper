import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Muted, useLoad, usePalette } from '@/components/kit';
import { SkeletonCard } from '@/components/states';
import type { SchoolSubject } from '@/constants/school';
import { face } from '@/design/type';
import { parseNodeId, schoolStandard } from '@/features/syllabus/learning-node';
import { assessmentHref } from '@/screens/student/practice/practice-place';
import { GROUP_TITLE, LEVEL_TONE, learnFromTestHref, questApi, scoreLine, type InsightTopic, type QuestLevel, type TestInsights } from './api';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

const GROUPS: QuestLevel[] = ['weak', 'getting-there', 'strong', 'not-enough'];
/** Questions in the re-check of a weak topic (plan §3.2): a pass moves the topic up. */
export const RECHECK_QUESTIONS = 5;

/**
 * "Your topics from this test" (Quest AI plan §3.1), on the test review: every topic sorted into
 * Weak, Getting there and Strong by the server's one rule, each with what to do next. Weak topics
 * open the Learn page at the right level with this test's mistakes; Getting there opens a worked
 * example; Strong offers to go deeper. Replaces the fixed "revise this topic" text.
 */
export function TestTopicsCard({ testId }: { testId: string }) {
  const insights = useLoad(() => questApi.testInsights(testId), [testId], { cacheKey: `test-insights:${testId}` });
  if (insights.loading) return <SkeletonCard rows={3} label="your topics" />;
  if (!insights.data) {
    return (
      <Card>
        <Muted>{insights.error ?? "Your topics couldn't be loaded."}</Muted>
        <Button label="Retry" variant="secondary" onPress={insights.reload} />
      </Card>
    );
  }
  return <TopicGroups data={insights.data} />;
}

function TopicGroups({ data }: { data: TestInsights }) {
  const palette = usePalette();
  if (!data.topics.length) return <Card><Muted>{"This test's questions aren't sorted into topics, so there is nothing to show here."}</Muted></Card>;
  const preparing = data.topics.some((t) => t.explanation.status === 'preparing');
  return (
    <Card>
      <Text accessibilityRole="header" style={[styles.heading, { color: palette.foreground }]}>
        Your topics from this test
      </Text>
      {preparing ? <Muted>{"Your explanations are being prepared. We'll send you a notification when your study plan is ready."}</Muted> : null}
      {GROUPS.filter((g) => data.counts[g]).map((g) => (
        <View key={g} style={styles.group}>
          <View style={styles.groupTop}>
            <Badge label={`${GROUP_TITLE[g]} (${data.counts[g]})`} tone={LEVEL_TONE[g]} />
          </View>
          {data.topics.filter((t) => t.thisTest.level === g).map((t) => (
            <TopicRow key={t.key} topic={t} testId={data.testId} ai={data.ai} />
          ))}
        </View>
      ))}
      <Muted>{'A topic is rated from the questions put to you, skipped ones included. "Overall" adds your other tests and practice.'}</Muted>
    </Card>
  );
}

const ACTION_LABEL: Record<InsightTopic['action'], string> = { study: 'Study now', practise: 'Practise', 'go-deeper': 'Go deeper', check: 'Check yourself' };

function TopicRow({ topic: t, testId, ai }: { topic: InsightTopic; testId: string; ai: TestInsights['ai'] }) {
  const palette = usePalette();
  const learn = learnFromTestHref(t, testId);
  const parsed = t.cell ? parseNodeId(t.cell) : null;
  const node = parsed?.ok ? parsed.node : null;
  const check = node
    ? assessmentHref({ kind: 'build', subject: node.subject as SchoolSubject, preset: [{ standard: schoolStandard(node.standard), chapter: node.chapter, topic: node.topic }], count: RECHECK_QUESTIONS })
    : null;
  const status = t.explanation.status === 'ready' ? 'Explanation ready' : t.explanation.status === 'preparing' ? 'Explanation being prepared' : null;
  const moved = t.overall.level !== 'not-enough' && t.overall.level !== t.thisTest.level;
  return (
    <View style={[styles.row, { borderColor: palette.border }]} accessible={false}>
      <View style={styles.rowTop}>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: palette.foreground }]} numberOfLines={2}>
            {t.label}
          </Text>
          {t.topic && t.chapter ? <Text style={[styles.detail, { color: palette.mutedForeground }]} numberOfLines={1}>{syllabusLabel(t.chapter)}</Text> : null}
        </View>
        <Text style={[styles.score, { color: palette.foreground }]}>{scoreLine(t.thisTest)}</Text>
      </View>
      {moved ? <Text style={[styles.detail, { color: palette.mutedForeground }]}>{t.line}</Text> : null}
      {ai !== 'off' && status && (t.thisTest.level === 'weak' || t.thisTest.level === 'getting-there') ? (
        <Text style={[styles.detail, { color: palette.mutedForeground }]}>{status}{t.mistakes.length ? ` · ${t.mistakes.length} mistake${t.mistakes.length === 1 ? '' : 's'} to review` : ''}</Text>
      ) : null}
      {learn || check ? (
        <View style={styles.actions}>
          {t.action === 'check' ? (
            check ? <Button label={ACTION_LABEL.check} variant="secondary" size="sm" onPress={() => router.push(check)} /> : null
          ) : learn ? (
            <Button label={ACTION_LABEL[t.action]} variant={t.action === 'study' ? 'primary' : 'secondary'} size="sm" icon={t.action === 'study' ? { ios: 'book', android: 'menu_book' } : undefined} onPress={() => router.push(learn)} />
          ) : null}
          {t.thisTest.level === 'weak' && check ? <Button label="Check again" variant="ghost" size="sm" onPress={() => router.push(check)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  heading: { fontSize: 17, lineHeight: 23, fontFamily: face.bold },
  group: { gap: 8, marginTop: 6 },
  groupTop: { flexDirection: 'row' },
  row: { gap: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontSize: 15, lineHeight: 20, fontFamily: face.bold },
  detail: { fontSize: 13, lineHeight: 18 },
  score: { fontSize: 13, fontFamily: face.semibold, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
