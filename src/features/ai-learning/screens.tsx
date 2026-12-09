import React, { useEffect, useRef, useState } from 'react';
import { View, type ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Card } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { type SchoolSubject } from '@/constants/school';
import { assessmentHref, practiceSessionHref, practiceSubjectHref } from '@/screens/student/practice/practice-links';
import { SandboxPractice } from './sandbox-practice';
import { type ExplainMode, type Activity, type Companion, type Diagnostic, type Mistake, type Profile, type Student, type StudyArea, type StudyStep } from './api';
import { useCompanion, useLab, useResume, useStudent } from './state';
import { useExplanation } from './use-explanation';
import { ExplanationView } from './explanation-view';
import { resolveArea } from './navigation';
import { Action, Copy, Empty, Failure, Label, Loading, Meter, openTopic, Page, QuickLink, StudyCard } from './ui';

function openAssessment(p: Companion, area?: StudyArea) {
  if (p.student.synthetic) {
    router.push({ pathname: '/ai-learning/practice', params: { cell: area?.key || p.priorities[0]?.key, mode: 'assessment' } });
  } else if (p.subjects.length) {
    router.push(assessmentHref({ kind: 'build', subject: (area?.subject || p.subjects[0].subject) as SchoolSubject, preset: null }));
  }
}
function StartingPoint({ p }: { p: Companion }) {
  if (!p.subjects.length) return <Card><Copy title>Your study companion</Copy><Copy>Study plans are available for JEE and NEET profiles.</Copy><Action label="Back to TuitionApp" onPress={() => router.replace('/')} /></Card>;
  const intro = <><Label>YOUR NEXT STEP</Label><Copy title>Let’s find your starting point.</Copy><Copy>A short self assessment helps us find what to revise and what you already understand.</Copy></>;
  if (p.student.synthetic) return <Card>{intro}<Action primary label="Preview a Quick Assessment" onPress={() => openAssessment(p)} /><Copy muted>This demo previews saved questions. Sign in to take and save your own assessment.</Copy></Card>;
  return <Card>{intro}<DiagnosticChoices p={p} /></Card>;
}
// Offers only subjects whose existing question bank can fill a Self Assessment.
function DiagnosticChoices({ p }: { p: Companion }) {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<Diagnostic>(`students/${studentId}/diagnostic`);
  if (error) return <Failure error={error} retry={retry} />;
  if (!data) return <Loading />;
  const ready = data.subjects.filter(s => s.ready), waiting = data.subjects.filter(s => !s.ready);
  const start = (subject: string) => router.push(assessmentHref({ kind: 'build', subject: subject as SchoolSubject, preset: null }));
  return <>
    {ready[0] ? <Action primary label="Take a Quick Assessment" onPress={() => start(ready[0].subject)} /> : <Copy>There are not enough practice questions for your class to build a quick assessment yet. Check back soon, or use your class notes meanwhile.</Copy>}
    {ready[0] && <Copy muted>Starts with {ready[0].subject}. You can assess your other subjects afterwards.</Copy>}
    {ready.slice(1).map(s => <Action key={s.subject} label={`Assess ${s.subject}`} onPress={() => start(s.subject)} />)}
    {!!waiting.length && !!ready.length && <Copy muted>Not enough questions yet for {waiting.map(s => s.subject).join(', ')}. These are not marked as weak.</Copy>}
  </>;
}
function Resume({ p }: { p: Companion }) {
  const { cell } = useResume(p.student);
  const area = resolveArea(p.areas, cell || undefined);
  return area ? <Card><Label>CONTINUE WHERE YOU LEFT OFF</Label><Copy>{area.title}</Copy><Copy muted>Your last opened topic. Progress updates after you submit answers.</Copy><Action label="Resume Learning" onPress={() => openTopic(area)} /></Card> : null;
}
export function HomeScreen() {
  const { data: p, error, retry } = useCompanion(true);
  return <Page title="Your Study Plan" retry={retry}>
    {error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
      <Copy muted>{p.exam || 'Your exam'} · Class {p.student.standard}</Copy>
      {!p.starting && <Copy>{p.message}</Copy>}
      {p.starting ? <StartingPoint p={p} /> : p.priorities[0] && <StudyCard area={p.priorities[0]} primary />}
      <Action label="My Study Roadmap" onPress={() => router.push('/ai-learning/recommendations')} />
      <Copy title>{p.starting ? 'Topics to assess' : 'More topics to work on'}</Copy>
      {p.priorities.length ? p.priorities.slice(p.starting ? 0 : 1).map((area, i) => <View key={area.key} style={{ gap: 6 }}><Label>{i + (p.starting ? 1 : 2)}. {area.priority.toUpperCase()}</Label><Copy>{area.subject} · {area.title}</Copy><Action label={`Study ${area.title}`} onPress={() => openTopic(area)} /></View>) : <Copy>Your next assessment will help us suggest specific topics.</Copy>}
      <Copy title>Your progress</Copy><Copy>{p.trend}</Copy>
      {p.subjects.filter(s => s.strengths.length).slice(0, 2).map(s => <Copy key={s.subject}>Doing well in {s.subject}: {s.strengths.slice(0, 2).join(', ')}.</Copy>)}
      <Copy title>Quick actions</Copy>
      <QuickLink label="Practice Questions" icon={{ ios: 'pencil', android: 'edit_note' }} onPress={() => router.push('/ai-learning/practice')} />
      <QuickLink label="Review Mistakes" icon={{ ios: 'arrow.uturn.backward', android: 'history' }} onPress={() => router.push('/ai-learning/mistakes')} />
      <QuickLink label="My Progress" icon={{ ios: 'chart.bar', android: 'trending_up' }} onPress={() => router.push('/ai-learning/history')} />
      <QuickLink label="My Subjects" icon={{ ios: 'book', android: 'menu_book' }} onPress={() => router.push('/ai-learning/profile')} />
      <Resume p={p} />
    </>}
  </Page>;
}
export function StudentsScreen() {
  const { studentId, select, canSwitch, signedIn } = useStudent();
  return canSwitch ? <DemoStudents selected={studentId} select={select} signedIn={signedIn} /> : <Page title="Your Study Plan"><Empty message="Your learning profile uses your own assessments." /></Page>;
}
function DemoStudents({ selected, select, signedIn }: { selected: string; select: (id: string) => void; signedIn: boolean }) {
  const { data, error, retry } = useLab<{ students: Student[] }>('students');
  return <Page title="Demo Students"><Copy>Development only. These ten saved profiles use synthetic assessment history.</Copy>
    {signedIn && <Card><Copy title>My own profile</Copy><Copy>{selected === 'me' ? 'Selected · your real assessments' : 'Use your real assessments.'}</Copy><Action label="Use my own profile" onPress={() => { select('me'); router.replace('/ai-learning' as any); }} /></Card>}
    {error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : data.students.map((s, i) => <Card key={s.studentId}><Copy title>{i + 1}. {s.scenario === 'insufficient' ? 'Finding a starting point' : s.scenario[0].toUpperCase() + s.scenario.slice(1)} · {s.examVersion.includes('jee') ? 'JEE' : 'NEET'}</Copy><Copy>Class {s.standard}{selected === s.studentId ? ' · Selected' : ''}</Copy><Action label={`Use demo ${i + 1}`} onPress={() => { select(s.studentId); router.replace('/ai-learning' as any); }} /></Card>)}
  </Page>;
}
function runStep(step: StudyStep, p: Companion) {
  if (step.kind === 'mistakes') return router.push({ pathname: '/ai-learning/mistakes', params: { cell: step.cell || undefined } });
  const area = resolveArea(p.areas, step.cell || undefined);
  if (step.kind === 'assessment') {
    if (area) return router.push({ pathname: '/ai-learning/practice', params: { cell: area.key, mode: 'assessment' } });
    return openAssessment(p);
  }
  if (area) openTopic(area);
}
export function RecommendationsScreen() {
  const { data: p, error, retry } = useCompanion(true);
  return <Page title="My Study Roadmap" retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
    <Copy title>Today’s study plan</Copy><Copy>{p.starting ? 'Start with a check of your understanding. There is no weak-topic label until we have enough answers.' : 'Work through one step at a time. Your next assessment helps refresh this plan.'}</Copy>
    {p.roadmap.map((step, i) => <Card key={step.id}><Label>STEP {i + 1} · {step.label.toUpperCase()}</Label><Copy title>{step.title}</Copy><Copy>{step.reason}</Copy><Action label={step.action} primary={i === 0} onPress={() => runStep(step, p)} /></Card>)}
    <Resume p={p} />
  </>}</Page>;
}
export function ProfileScreen() {
  const { data: p, error, retry } = useCompanion();
  return <Page title="My Subjects" retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
    <Copy>{p.exam} preparation · Class {p.student.standard}</Copy>
    {p.subjects.map(s => <Card key={s.subject}><Copy title>{s.subject}</Copy><Copy>{s.hasEvidence ? s.trend : `No ${s.subject} assessment history yet. Let's find your starting point.`}</Copy>
      <Copy>Doing well: {s.strengths.slice(0, 2).join(', ') || 'More answers will help identify your strengths.'}</Copy>
      <Copy>Needs attention: {s.attention.slice(0, 2).join(', ') || 'No supported attention areas yet.'}</Copy>
      <Action label={`View ${s.subject}`} onPress={() => router.push({ pathname: '/ai-learning/subject', params: { subject: s.subject } })} />
    </Card>)}
  </>}</Page>;
}
export function SubjectScreen() {
  const { subject } = useLocalSearchParams<{ subject?: string }>();
  const { data: p, error, retry } = useCompanion(true);
  const overview = p?.subjects.find(s => s.subject === subject);
  const areas = p?.areas.filter(a => a.subject === subject && !a.foundation) || [];
  const foundations = p?.areas.filter(a => a.subject === subject && a.foundation) || [];
  return <Page title={overview?.subject || 'Your subject'} retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : !overview ? <Empty message="Choose a subject from your exam's study plan." /> : <>
    <Copy>{overview.trend}</Copy>
    {!overview.hasEvidence && <Copy>No assessments in this subject yet. This does not mean you are weak in it.</Copy>}
    {overview.next ? <StudyCard area={resolveArea(p.areas, overview.next)!} primary /> : <><Copy>No assessments in this subject yet. This does not mean you are weak in it.</Copy>{!p.student.synthetic && <Action primary label={`Assess ${overview.subject}`} onPress={() => router.push(assessmentHref({ kind: 'build', subject: overview.subject as SchoolSubject, preset: null }))} />}</>}
    <Copy title>Doing well</Copy><Copy>{overview.strengths.join(', ') || 'Keep practising; strengths appear when there is enough evidence.'}</Copy>
    <Copy title>Topics that need attention</Copy>
    {areas.filter(a => ['Focus first', 'Practice next'].includes(a.priority)).map(a => <StudyCard key={a.key} area={a} />)}
    {!overview.attention.length && <Copy>No topics currently have enough evidence to need extra attention.</Copy>}
    <Copy title>Not yet studied</Copy><Copy>{overview.unattempted.join(', ') || 'No unattempted topics are listed in your current learning profile.'}</Copy>
    <Copy muted>This profile covers the topics available in your learning history, not the complete exam syllabus.</Copy>
    {areas.filter(a => ['Needs assessment', 'Not yet studied'].includes(a.priority)).map(a => <StudyCard key={a.key} area={a} />)}
    {!!foundations.length && <><Copy title>Class 11 revision</Copy><Copy>Earlier-class answers are kept separate from your Class 12 progress.</Copy>{foundations.map(a => <StudyCard key={a.key} area={a} />)}</>}
    {!p.student.synthetic && <Action label="Browse subject practice" onPress={() => router.push(practiceSubjectHref(overview.subject as SchoolSubject))} />}
  </>}</Page>;
}
function AreasScreen({ strong = false }: { strong?: boolean }) {
  const { data: p, error, retry } = useCompanion(true);
  const areas = p?.areas.filter(a => strong ? a.level === 'Doing well' : ['Focus first', 'Practice next'].includes(a.priority)) || [];
  return <Page title={strong ? 'Doing Well' : 'Topics That Need Attention'} retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : areas.length ? areas.map(a => <StudyCard key={a.key} area={a} />) : <><Empty message={strong ? 'More assessment answers will help identify your strengths.' : 'No topics have enough evidence to need extra attention. Unattempted topics are not treated as weak.'} />{p.starting && <StartingPoint p={p} />}</>}</Page>;
}
export function WeakScreen() { return <AreasScreen />; }
export function StrongScreen() { return <AreasScreen strong />; }
function MistakeCard({ m, area }: { m: Mistake; area: StudyArea }) {
  const [expanded, setExpanded] = useState(false);
  return <Card><Label>{m.repeatedQuestions.length ? 'REPEATED MISTAKES' : 'REVIEW THIS TOPIC'}</Label><Copy title>{area.title}</Copy><Copy muted>{area.subject} · {area.chapter}</Copy>
    <Copy>{m.repeatedQuestions.length ? 'Some questions were missed more than once. Review your steps and compare them with your notes.' : 'You missed questions here. Revisit the concept and try again.'}</Copy>
    <Action label={expanded ? 'Hide questions' : 'Review missed questions'} onPress={() => setExpanded(v => !v)} />
    {expanded && m.attempts.slice(-5).reverse().map((a,i) => <View key={`${a.at}:${i}`} style={{ gap: 6 }}><Label>{new Date(a.at).toLocaleDateString()}</Label><MathText text={a.questionText || 'Question text is unavailable for this saved attempt.'} /><Copy muted>Your saved answer: {a.selected || 'Not recorded'}</Copy></View>)}
    {expanded && <Copy muted>These are saved incorrect attempts. They do not tell us exactly which concept you misunderstood.</Copy>}
    <Action label="Revise related topic" onPress={() => openTopic(area)} />
  </Card>;
}
export function MistakesScreen() {
  const { cell } = useLocalSearchParams<{ cell?: string }>();
  const { studentId } = useStudent();
  const plan = useCompanion();
  const { data, error, retry } = useLab<Mistake[]>(`students/${studentId}/mistakes`);
  const rows = (data || []).filter(m => (!cell || m.key === cell) && resolveArea(plan.data?.areas || [], m.key)).sort((a,b) => b.repeatedQuestions.length - a.repeatedQuestions.length);
  return <Page title="My Mistakes" retry={retry}>{error || plan.error ? <Failure error={error || plan.error!} retry={() => { retry(); plan.retry(); }} /> : !data || !plan.data ? <Loading /> : <>
    <Copy>Use each mistake to choose what to revise next. Only answers you are allowed to review appear here.</Copy>
    {rows.length ? rows.map(m => <MistakeCard key={m.key} m={m} area={resolveArea(plan.data!.areas, m.key)!} />) : <Empty message="No incorrect answers are recorded for these topics. Your next assessments will help fill this notebook." />}
    <Action label="My Study Roadmap" onPress={() => router.push('/ai-learning/recommendations')} />
  </>}</Page>;
}
export function HistoryScreen() {
  const { data: p, error, retry } = useCompanion(true);
  return <Page title="Your Progress" retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
    <Copy title>{p.message}</Copy><Copy>{p.trend}</Copy>
    {p.subjects.map(s => <Card key={s.subject}><Copy title>{s.subject}</Copy><Copy>{s.trend}</Copy>{!!s.strengths.length && <Copy>Doing well: {s.strengths.join(', ')}</Copy>}{!!s.attention.length && <Copy>Next to work on: {s.attention.join(', ')}</Copy>}<Action label={`View ${s.subject}`} onPress={() => router.push({ pathname: '/ai-learning/subject', params: { subject: s.subject } })} /></Card>)}
    <Copy title>Recent assessments</Copy>{p.recent.length ? p.recent.map((h,i) => <Copy key={i}>{new Date(h.at).toLocaleDateString()} · {h.text}</Copy>) : <Copy>No submitted assessments yet.</Copy>}
    <Action label="Topics That Need Attention" onPress={() => router.push('/ai-learning/weak-areas')} />
    <Action label="What I’m Doing Well In" onPress={() => router.push('/ai-learning/strong-areas')} />
    <Action label="Detailed Analysis" onPress={() => router.push('/ai-learning/analysis')} />
    <Action primary label="My Study Roadmap" onPress={() => router.push('/ai-learning/recommendations')} />
  </>}</Page>;
}
export function AnalysisScreen() {
  const { studentId } = useStudent();
  const { data: p, error, retry } = useLab<Profile>(`students/${studentId}/profile`);
  return <Page title="Detailed Analysis" retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
    <Copy>These numbers describe recorded answers, not your exam rank or predicted score.</Copy>
    <Card><Meter label="Correct answers among attempted questions" value={p.summary.accuracy} /><Copy>{p.summary.correct} correct · {p.summary.wrong} incorrect · {p.summary.skipped} skipped</Copy></Card>
    <Copy title>Assessment history</Copy>{p.history.slice().reverse().map(h => <Card key={h.assessmentId}><Meter label={new Date(h.at).toLocaleDateString()} value={h.accuracy} /><Copy>{h.attempted} marked answers · {h.skipped} skipped</Copy></Card>)}
  </>}</Page>;
}
// Resolves a syllabus topic to the student's AI Learning area by exact
// subject + class + chapter + topic. examVersion is implicit (the companion is
// scoped to the student's one exam version, so a match can never cross exams);
// subtopic is not a navigation parameter and learning areas are topic-level, so
// the matched area's subtopic is unambiguous. The class is matched on its
// numeric value because the roadmap reports "11th"/"12th" while a learning area
// carries the class as "11"/"12" — both canonicalize to the same digits, so a
// Class 11 roadmap topic cannot match a Class 12 area. Requires a single
// unambiguous match — zero or multiple matches fail closed to the unavailable
// state. No fuzzy search, first-match, synonym or parent-topic fallback.
function matchSyllabusArea<T extends { subject: string; standard: string; chapter: string; topic: string }>(areas: T[], subject?: string, standard?: string, chapter?: string, topic?: string): T | undefined {
  if (!subject || !standard || !chapter || !topic) return undefined;
  const digits = (s: string) => String(s).replace(/[^0-9]/g, '');
  const want = digits(standard);
  const matches = areas.filter(a => a.subject === subject && a.chapter === chapter && a.topic === topic && digits(a.standard) === want);
  return matches.length === 1 ? matches[0] : undefined;
}

export function TopicScreen() {
  const { cell, subject, standard, chapter, topic } = useLocalSearchParams<{ cell?: string; subject?: string; standard?: string; chapter?: string; topic?: string }>();
  const { data: p, error, retry } = useCompanion();
  const area = cell ? resolveArea(p?.areas || [], cell) : matchSyllabusArea(p?.areas || [], subject, standard, chapter, topic);
  const { remember } = useResume(p?.student);
  useEffect(() => { if (area) remember(area.key); }, [area, remember]);
  return <Page key={cell || `${subject}|${standard}|${chapter}|${topic}` || 'no-topic'} title="Your Learning Topic" retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : !area ? <><Empty message="This topic is not in the selected student's current plan." /><Action label="Open My Study Roadmap" onPress={() => router.replace('/ai-learning/recommendations')} /></> : <>
    <Label>{area.priority.toUpperCase()}</Label><Copy title>{area.title}</Copy><Copy muted>{area.subject} · {area.chapter} · {area.foundation ? 'Class 11 revision' : `Class ${area.standard} study profile`}</Copy>
    {area.topic !== area.title && <Copy muted>{area.topic}</Copy>}
    {area.understanding ? <Copy>Understanding: {area.understanding.name}. {area.understanding.hint}</Copy> : <Copy muted>More practice needed before we can describe your understanding level here.</Copy>}
    <Copy>{area.reason}</Copy>
    <Copy title>Learning objectives</Copy>
    <Copy>• Explain the main idea of {area.title} in your own words.</Copy>
    <Copy>• Apply it to a question and check each step.</Copy>
    <ExplainCard key={`${p.student.studentId}:${area.key}`} area={area} />
    <TopicActions cell={area.key} p={p} />
    {area.progress && <Copy muted>{area.progress.correct} correct of {area.progress.attempted} checked answers · {area.progress.mistakes} mistakes to review</Copy>}
    {area.hasMistakes && <Action label="Review Mistakes" onPress={() => router.push({ pathname: '/ai-learning/mistakes', params: { cell: area.key } })} />}
    <Copy muted>{area.next}</Copy>
    <Copy muted>{area.examNote}</Copy>
    <Action label="My Study Roadmap" onPress={() => router.push('/ai-learning/recommendations')} />
  </>}</Page>;
}
function TopicActions({ cell, p }: { cell: string; p: Companion }) {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<Activity>(`students/${studentId}/activity?cell=${encodeURIComponent(cell)}`);
  return error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : <Card><Copy title>Practice Your Understanding</Copy><Copy>{data.note}</Copy>
    {data.mode === 'demo' ? <>
      {data.available && <Action primary label="Preview Practice Questions" onPress={() => router.push({ pathname: '/ai-learning/practice', params: { cell } })} />}
      {data.available ? <Action label="Preview assessment" onPress={() => openAssessment(p, data.area)} /> : <Action label="Choose another demo topic" onPress={() => router.push('/ai-learning/practice')} />}
    </> : <>
      {data.available && data.place && <Action primary label="Practice Questions" onPress={() => router.push(practiceSessionHref({ ...data.place!, learningCell: cell }, 'continue'))} />}
      {data.available && !data.assessmentAvailable && <Copy muted>For a self assessment, choose additional topics to include enough questions.</Copy>}
      <Action label={data.assessmentAvailable ? 'Check Understanding' : 'Choose an assessment topic'} onPress={() => router.push(assessmentHref({ kind: 'build', subject: data.area.subject as SchoolSubject, preset: data.assessmentAvailable && data.place ? [{ ...data.place, topic: data.place.topic || '' }] : null }))} />
    </>}
  </Card>;
}
export function PracticeScreen() {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { cell, mode } = useLocalSearchParams<{ cell?: string; mode?: string }>();
  const { data: p, error, retry } = useCompanion();
  const area = resolveArea(p?.areas || [], cell);
  return <Page scrollRef={scrollRef} title={mode === 'assessment' ? 'Check Understanding' : 'Practice Questions'} retry={retry}>{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : cell && !area ? <Empty message="Choose a topic from your current study plan to practise." /> : area ? <>
    <Copy title>{area.title}</Copy><Copy muted>{area.subject} · {area.chapter}</Copy>
    {p.student.synthetic ? <DemoPractice key={`${p.student.studentId}:${area.key}`} cell={area.key} onNavigate={() => scrollRef.current?.scrollTo({ y: 0, animated: false })} /> : <TopicActions cell={area.key} p={p} />}
  </> : <>
    <Copy>Choose a topic to check the questions available for your next practice.</Copy>{p.priorities.map(a => <StudyCard key={a.key} area={a} />)}
    {!p.student.synthetic && !!p.subjects.length && <Action primary label="Take a Quick Assessment" onPress={() => openAssessment(p)} />}
    {p.student.synthetic && !p.priorities.length && <Empty message="This demo has no saved question samples. Choose another demo profile to explore practice." />}
  </>}</Page>;
}
function DemoPractice({ cell, onNavigate }: { cell: string; onNavigate: () => void }) {
  const { studentId, signedIn, select } = useStudent();
  const { data, error, retry } = useLab<Activity>(`students/${studentId}/activity?cell=${encodeURIComponent(cell)}`);
  return error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : <>
    {data.questions?.length ? <SandboxPractice questions={data.questions} scope={`${studentId}:${cell}`} onNavigate={onNavigate} /> : <Empty message="No complete saved question sample is available for this topic. Review it in your class notes." />}
    <Copy muted>Personal practice saves checked answers to your own study plan.</Copy>
    {signedIn ? <Action label="Back to My Learning" onPress={() => { select('me'); router.replace('/ai-learning' as any); }} /> : <Action label="Open Sign In" onPress={() => router.replace('/')} />}
    <Action label="Back to Study Plan" onPress={() => router.replace('/ai-learning' as any)} />
  </>;
}
const EXPLAIN_MODES: { mode: ExplainMode; label: string }[] = [{ mode: 'simpler', label: 'Simpler' }, { mode: 'example', label: 'Example' }, { mode: 'detailed', label: 'More Detail' }];
// On demand only: nothing is generated until the student asks, and it never changes their progress.
function ExplainCard({ area }: { area: StudyArea }) {
  const { state: current, ask } = useExplanation(area.key);
  return <Card><Copy title>Understand This Topic</Copy>
    <Copy>Ask for an explanation of {area.title}{area.understanding ? ` at your ${area.understanding.name} level` : ''}.</Copy>
    {!current ? <Action primary label="Explain This Topic" onPress={() => ask('simpler')} /> : EXPLAIN_MODES.map(m => <Action key={m.mode} label={m.label} disabled={current.busy} loading={current.busy && current.mode === m.mode} onPress={() => ask(m.mode)} />)}
    {current?.busy && <Copy muted>Preparing your explanation. The first one can take a few minutes. You can return to the topic while you wait.</Copy>}
    {current?.error && <Copy>{current.error}</Copy>}
    {current?.result && <><ExplanationView explanation={current.result} /><Copy muted>{current.result.notice}</Copy>{current.result.source && <Copy muted>Source: Class {current.result.source.standard} · {current.result.source.subject} · {current.result.source.chapter} · {current.result.source.topicNumber} {current.result.source.topic}{current.result.source.subtopic ? ` · ${current.result.source.subtopic}` : ''}</Copy>}</>}
  </Card>;
}
