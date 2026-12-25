import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Chips, EmptyView, ErrorView, Icon, Muted, SectionTitle, useLoad, usePalette } from '@/components/kit';
import { SkeletonCard } from '@/components/states';
import { StackScreen } from '@/components/stack-screen';
import { programOf, programSubjects, type SchoolSubject } from '@/constants/school';
import { useSignedInUser } from '@/context/auth-context';
import { useDataVersion } from '@/context/data-version';
import { useTabNavigation } from '@/context/tab-context';
import type { ExplainMode, StudyArea } from '@/features/ai-learning/api';
import { Disclosure, ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import { resolveArea } from '@/features/ai-learning/navigation';
import { useCompanion } from '@/features/ai-learning/state';
import { useExplanation, waitingText } from '@/features/ai-learning/use-explanation';
import { testIdFrom, questApi } from '@/features/quest-ai/api';
import { FeedbackRow } from '@/features/quest-ai/feedback-row';
import { MistakeCard } from '@/features/quest-ai/mistake-card';
import { dayLabel } from '@/services/school-api';
import { LEVEL_LABEL, LEVEL_TONE, studentApi, type RoadmapChapter, type SyllabusUnit } from '@/services/student-api';
import { assessmentHref, practiceSessionHref } from '@/screens/student/practice/practice-place';
import { face } from '@/design/type';
import { findNode, nodeId, nodeScope, nodeTitle, parseNodeId, schoolStandard, syllabusVersionOf, type LearningNode } from './learning-node';
import { questionLine, readingPointer, type ReadingPointer } from './learning-material';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

/**
 * One syllabus unit's learning page (Syllabus → subject → chapter → topic):
 * the one place a student studies a topic. Learn it (AI explanations grounded
 * in its NCERT section, and where to read it), test it (a self assessment on
 * this topic, or past-paper practice), and see their progress on it.
 * Opened by its stable ID only (/syllabus/learn?id=…, see learning-node.ts), so
 * a deep link works with no other state. It loads just the node's subject
 * roadmap to confirm the unit still exists, and the unit's textbook links and
 * question counts (GET /student/syllabus-unit). It shows only what's stored.
 */
export function SubtopicLearningScreen() {
  // from=test:<id>, level and mode: opened from a test's topics (Quest AI), see quest-ai/api.ts learnFromTestHref.
  const { id, from, level, mode } = useLocalSearchParams<{ id?: string; from?: string; level?: string; mode?: string }>();
  const fromTest: FromTest | null = (() => {
    const testId = testIdFrom(from);
    return testId ? { testId, level: LEVELS.includes(level as never) ? level! : null, mode: MODES.includes(mode as ExplainMode) ? (mode as ExplainMode) : 'simpler' } : null;
  })();
  const user = useSignedInUser();
  const { goToTab } = useTabNavigation();
  // Back where the student came from; a deep link with no history lands on the Syllabus tab.
  const back = () => {
    if (router.canGoBack()) return router.back();
    router.replace('/');
    goToTab('syllabus');
  };
  const parsed = parseNodeId(id);
  if (!parsed.ok) {
    return parsed.reason === 'invalid' ? (
      <Unavailable onBack={back} title="This link doesn't open a topic" text="It may be incomplete. Open the topic again from your Syllabus." />
    ) : (
      <Unavailable onBack={back} title="This topic can't be opened yet" text="It refers to a subtopic or syllabus version that isn't mapped to your syllabus yet." />
    );
  }
  const scope = nodeScope(parsed.node, { version: syllabusVersionOf(user), subjects: programSubjects(programOf(user)) });
  if (scope !== 'ok') {
    return <Unavailable onBack={back} title="Not in your syllabus" text={scope === 'other-version' ? "This topic belongs to another exam's syllabus." : `${parsed.node.subject} isn't one of your subjects.`} />;
  }
  // Keyed by the ID, so moving to another unit never shows the last one's data.
  return <NodeScreen key={id} node={parsed.node} onBack={back} fromTest={fromTest} />;
}

/** Opened from a test's topics: the test, the level to explain at and the style to start with. */
type FromTest = { testId: string; level: string | null; mode: ExplainMode };
const LEVELS = ['Foundation', 'Developing', 'Proficient', 'Advanced'];

function Unavailable({ title, text, onBack }: { title: string; text: string; onBack: () => void }) {
  return (
    <StackScreen title="Syllabus" onBack={onBack}>
      <EmptyView icon={{ ios: 'book.closed', android: 'menu_book' }} title={title} text={text} action={<Button label="Back to Syllabus" variant="secondary" onPress={onBack} />} />
    </StackScreen>
  );
}

function NodeScreen({ node, onBack, fromTest }: { node: LearningNode; onBack: () => void; fromTest: FromTest | null }) {
  const version = useDataVersion();
  const subject = node.subject as SchoolSubject;
  // The same answer the Syllabus tab loads for this subject: one subject, never the whole syllabus.
  const roadmap = useLoad(() => studentApi.roadmap(subject), [subject, version], { cacheKey: `student-roadmap:${subject}:${version}` });
  const found = roadmap.data ? findNode(roadmap.data.chapters, node) : null;
  const id = nodeId(node);
  // Loaded beside the roadmap; if it fails, the rest of the page still works.
  const unit = useLoad(() => studentApi.syllabusUnit(id), [id, version], { cacheKey: `syllabus-unit:${id}:${version}` });

  return (
    <StackScreen title={node.subject} subtitle="Syllabus" onBack={onBack} onRefresh={roadmap.refresh} refreshing={roadmap.refreshing}>
      {roadmap.loading ? (
        <SkeletonCard rows={4} label="this topic" />
      ) : roadmap.error && !roadmap.data ? (
        <ErrorView message={roadmap.error} onRetry={roadmap.reload} />
      ) : !found ? (
        <EmptyView
          icon={{ ios: 'book.closed', android: 'menu_book' }}
          title="Topic not found"
          text={`This topic isn't in your ${node.subject} syllabus any more. It may have been renamed or removed.`}
          action={<Button label="Back to Syllabus" variant="secondary" onPress={onBack} />}
        />
      ) : (
        <NodeContent node={node} chapter={found.chapter} topic={found.topic} unit={unit} fromTest={fromTest} />
      )}
    </StackScreen>
  );
}

type RoadmapTopic = RoadmapChapter['topics'][number];
type UnitLoad = { data: SyllabusUnit | null; loading: boolean; error: string | null; reload: () => void };

function NodeContent({ node, chapter, topic, unit, fromTest }: { node: LearningNode; chapter: RoadmapChapter; topic: RoadmapTopic; unit: UnitLoad; fromTest: FromTest | null }) {
  const palette = usePalette();
  // AI Learning's read of this exact topic (matched by ID, never by name), once the
  // student has answered questions on it. Optional: the page never waits for it.
  const companion = useCompanion();
  const area = companion.data?.exam ? resolveArea(companion.data.areas, nodeId(node)) : undefined;
  return (
    <>
      <Card>
        {/* Where this unit sits; wraps rather than truncates so long names stay readable. */}
        <Text style={[styles.crumbs, { color: palette.mutedForeground }]} accessibilityLabel={`${node.subject}, class ${node.standard}, chapter ${syllabusLabel(chapter.chapter)}`}>
          {node.subject} › Class {node.standard} › {syllabusLabel(chapter.chapter)}
        </Text>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.foreground }]}>
          {syllabusLabel(nodeTitle(node))}
        </Text>
        {node.topic ? null : <Muted>Whole chapter</Muted>}
        {chapter.marks !== null || topic.level !== 'not-enough' ? (
          <View style={styles.badges}>
            {chapter.marks !== null ? <Badge label={`Chapter · ${chapter.marks} marks`} tone="violet" /> : null}
            {topic.level !== 'not-enough' ? <Badge label={LEVEL_LABEL[topic.level]} tone={LEVEL_TONE[topic.level]} /> : null}
          </View>
        ) : null}
      </Card>

      <SectionTitle title="Learn" />
      <UnitPart unit={unit} label="study help" render={(data) => <LearnCard node={node} unit={data} area={area} fromTest={fromTest} />} />

      {fromTest ? <TestMistakes testId={fromTest.testId} cell={nodeId(node)} /> : null}

      <SectionTitle title="Test yourself" />
      <UnitPart unit={unit} label="practice questions" render={(data) => <TestCard node={node} unit={data} />} />

      <SectionTitle title="Your progress" />
      <Card>
        <Fact
          done={!!topic.coveredOn}
          icon={topic.coveredOn ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'circle', android: 'radio_button_unchecked' }}
          text={topic.coveredOn ? `Covered in class ${dayLabel(topic.coveredOn)}` : 'Not covered in class yet'}
        />
        <Fact
          icon={{ ios: 'chart.bar', android: 'bar_chart' }}
          text={topic.answered ? `${topic.accuracy}% right in ${topic.answered} answers` : 'No answers recorded for this topic yet'}
        />
        {area?.understanding ? (
          <Fact icon={{ ios: 'sparkles', android: 'auto_awesome' }} text={`Your level: ${area.understanding.name}. ${area.understanding.hint}`} />
        ) : null}
      </Card>
    </>
  );
}

function Fact({ icon, text, done = false }: { icon: React.ComponentProps<typeof Icon>['name']; text: string; done?: boolean }) {
  const palette = usePalette();
  return (
    <View style={styles.fact}>
      <Icon name={icon} color={done ? palette.success : palette.mutedForeground} size={18} />
      <Text style={[styles.body, styles.flex, { color: palette.foreground }]}>{text}</Text>
    </View>
  );
}

function CardTitle({ children }: { children: string }) {
  const palette = usePalette();
  return <Text accessibilityRole="header" style={[styles.cardTitle, { color: palette.foreground }]}>{children}</Text>;
}

/** The unit answer's loading and error states, kept to its own card. */
function UnitPart({ unit, label, render }: { unit: UnitLoad; label: string; render: (data: SyllabusUnit) => React.ReactNode }) {
  if (unit.data) return <>{render(unit.data)}</>;
  if (unit.error) {
    return (
      <Card>
        <Muted>{`Couldn't load ${label}.`}</Muted>
        <Button label="Retry" variant="secondary" onPress={unit.reload} />
      </Card>
    );
  }
  return <SkeletonCard rows={2} label={label} />;
}

const MODES = ['simpler', 'example', 'detailed'] as const satisfies readonly ExplainMode[];
const MODE_LABELS: Record<ExplainMode, string> = { simpler: 'Explain simply', example: 'Show an example', detailed: 'Go deeper' };

/**
 * Learning the topic. Every topic of a JEE/NEET syllabus can be explained. When the
 * server can ground it in exactly one confirmed NCERT section (`explainable`) the
 * explanation comes from that section; otherwise it is a general one, and the
 * card says so before the student asks. How the matching works is never shown.
 */
function LearnCard({ node, unit, area, fromTest }: { node: LearningNode; unit: SyllabusUnit; area?: StudyArea; fromTest: FromTest | null }) {
  const palette = usePalette();
  const read = readingPointer(unit);
  if (unit.identity.status !== 'ok' || !unit.textbook) {
    return (
      <Card>
        <CardTitle>Study this topic</CardTitle>
        <Muted>AI explanations are available for the JEE and NEET syllabuses.</Muted>
        <Text style={[styles.body, { color: palette.foreground }]}>Start with your textbook and class notes.</Text>
      </Card>
    );
  }
  // The overall level when known; from a test, that test's level until then (Quest AI plan D2).
  const level = area?.understanding?.name ?? fromTest?.level ?? null;
  return <ExplainCard key={nodeId(node)} cell={nodeId(node)} grounded={unit.textbook.explainable} level={level} hint={fromTest?.level ?? null} startMode={fromTest?.mode ?? null} read={read} />;
}

function ExplainCard({ cell, grounded, level, hint, startMode, read }: { cell: string; grounded: boolean; level: string | null; hint: string | null; startMode: ExplainMode | null; read: ReadingPointer | null }) {
  const palette = usePalette();
  const { state, ask } = useExplanation(cell, hint);
  // Opened from a test: the explanation it was prepared for is shown at once (it is usually stored already).
  const asked = useRef(false);
  useEffect(() => {
    if (startMode && !asked.current) {
      asked.current = true;
      ask(startMode);
    }
  }, [startMode, ask]);
  const pitch = grounded
    ? (level ? `Explained at your ${level} level, from your NCERT textbook.` : 'Explained from your NCERT textbook, step by step.')
    : `${level ? `Explained at your ${level} level. ` : ''}This topic isn't linked to a textbook section yet, so this is a general explanation. Check it with your textbook or teacher.`;
  return (
    <Card>
      <CardTitle>Understand it with AI</CardTitle>
      <Muted>{pitch}</Muted>
      {!state ? (
        <Button label="Explain this topic" icon={{ ios: 'sparkles', android: 'auto_awesome' }} onPress={() => ask('simpler')} />
      ) : (
        <Chips label="Explanation style" choices={MODES} selected={state.mode} labels={MODE_LABELS} onChange={ask} />
      )}
      {state?.busy ? (
        <>
          <Muted>{state.waiting ? waitingText(state.waiting) : 'Writing your explanation. The first one can take a few minutes; switching style after that is quicker.'}</Muted>
          {state.result ? null : <SkeletonCard rows={3} label="your explanation" />}
        </>
      ) : null}
      {state?.error && !state.busy ? (
        <>
          <Text style={[styles.body, { color: palette.foreground }]}>{state.error}</Text>
          <Button label="Try again" variant="secondary" onPress={() => ask(state.mode)} />
        </>
      ) : null}
      {state?.result ? (
        <View style={[styles.answer, state.busy && styles.stale]}>
          <ExplanationView explanation={state.result} />
          <ExplanationNotice explanation={state.result} />
          {state.result.contentId && !state.busy ? <FeedbackRow key={state.result.contentId} contentId={state.result.contentId} kind="topic" /> : null}
        </View>
      ) : null}
      {read ? <Reading read={read} /> : null}
    </Card>
  );
}

/**
 * "Your mistakes in this test" (Quest AI plan §3.2): the questions on this topic the student got
 * wrong in the test they came from, each with why their option was wrong.
 */
function TestMistakes({ testId, cell }: { testId: string; cell: string }) {
  const data = useLoad(() => Promise.all([questApi.testInsights(testId), studentApi.test(testId)]), [testId], { cacheKey: `test-mistakes:${testId}` });
  if (data.loading) return <SkeletonCard rows={2} label="your mistakes" />;
  if (!data.data) return null;
  const [insights, test] = data.data;
  const topic = insights.topics.find((t) => t.cell === cell);
  const wrong = topic?.wrong ?? [];
  const ready = new Set(topic?.mistakes.filter((m) => m.ready).map((m) => m.index));
  return (
    <>
      <SectionTitle title="Your mistakes in this test" />
      {!wrong.length ? (
        <Card><Muted>{topic?.thisTest.notAttempted ? `You skipped this topic's questions in ${insights.title}. Start with the explanation above, then check yourself.` : `No wrong answers on this topic in ${insights.title}.`}</Muted></Card>
      ) : (
        wrong.map((index) => {
          const question = test.questions.find((q) => q.index === index);
          if (!question) return null;
          const chosen = test.attempt?.answers.find((a) => a.index === index)?.selected ?? null;
          return <MistakeCard key={index} testId={testId} question={question} number={test.questions.indexOf(question) + 1} chosen={chosen} ready={ready.has(index)} />;
        })
      )}
    </>
  );
}

/** Where to read the topic in the NCERT textbook: closed until the student wants it. */
function Reading({ read }: { read: ReadingPointer }) {
  return (
    <Disclosure icon={{ ios: 'book', android: 'menu_book' }} title={read.sections.length ? 'Read it in your textbook' : 'Find it in your textbook'}>
      <Muted>{read.book}</Muted>
      {read.sections.map((s) => <Muted key={s}>{s}</Muted>)}
    </Disclosure>
  );
}

/** Checking understanding: a scored self assessment on this topic, and past-paper practice. */
function TestCard({ node, unit }: { node: LearningNode; unit: SyllabusUnit }) {
  const q = unit.questions;
  if (!q || q.status === 'no-bank') return <Card><Muted>Practice questions are available for JEE and NEET.</Muted></Card>;
  if (q.status !== 'available' || !q.counts) return <Card><Muted>There are no practice questions for this topic yet.</Muted></Card>;
  const { pyqs, all } = q.counts;
  const standard = schoolStandard(node.standard);
  const subject = node.subject as SchoolSubject;
  return (
    <Card>
      <CardTitle>Check your understanding</CardTitle>
      <Muted>{questionLine(all.total, pyqs.total)}</Muted>
      <Button
        label="Take a self assessment"
        icon={{ ios: 'checklist', android: 'checklist' }}
        onPress={() => router.push(assessmentHref({ kind: 'build', subject, preset: [{ standard, chapter: node.chapter, topic: node.topic }] }))}
      />
      <Muted>A scored set of questions on just this topic. You pick how many before you start.</Muted>
      {pyqs.total ? (
        <Button
          label="Practise past-paper questions"
          variant="secondary"
          icon={{ ios: 'clock.arrow.circlepath', android: 'history' }}
          onPress={() => router.push(practiceSessionHref({ subject, standard, chapter: node.chapter, topic: node.topic || null }, 'continue'))}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  crumbs: { fontSize: 13, lineHeight: 18, fontFamily: face.semibold },
  title: { fontSize: 22, lineHeight: 28, fontFamily: face.heavy },
  cardTitle: { fontSize: 16, lineHeight: 22, fontFamily: face.bold },
  body: { fontSize: 15, lineHeight: 22 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  // The explanation's sections get room from the buttons above and the notice below.
  answer: { gap: 14, marginTop: 6 },
  // The previous explanation stays readable, dimmed, while the next one is written.
  stale: { opacity: 0.5 },
});
