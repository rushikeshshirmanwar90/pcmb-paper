import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Card } from '@/components/kit';
import { type Area, type History, type Mistake, type Profile, type Recommendation, type Student } from './api';
import { useLab, useStudent } from './state';
import { Action, AreaCard, Copy, Empty, Evidence, Failure, Loading, Meter, openTopic, Page, percent } from './ui';

const views = [
  ['profile', 'Learning profile'], ['weak-areas', 'Weak areas'],
  ['recommendations', 'Priority recommendations'], ['mistakes', 'Mistake notebook'], ['history', 'Performance history'],
] as const;

export function HomeScreen() {
  const { studentId } = useStudent();
  const { data: p, error, retry } = useLab<Profile>(`students/${studentId}/profile`);
  return <Page title="AI Learning"><Copy title>Your learning overview</Copy><Copy>Explore evidence, choose a learning target and plan revision.</Copy>
    <View style={{ gap: 8 }}>{views.map(([path,label]) => <Action key={path} label={label} onPress={() => router.push(`/ai-learning/${path}`)} />)}</View>
    {error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
      <Card><Copy title>Overall mastery</Copy><Meter label="Correct / all markable questions" value={p.summary.mastery} /><Evidence stats={p.summary} /></Card>
      <Card><Copy title>Preparation progress</Copy><Meter label="Mapped areas encountered" value={p.coverage.total ? Math.round(p.coverage.encountered / p.coverage.total * 100) : null} /><Copy>{p.coverage.sufficientEvidence} of {p.coverage.total} mapped areas have sufficient evidence.</Copy><Copy>Scope: {p.coverage.scope}. This is not exam readiness.</Copy></Card>
      <AreaSummary title="Strong areas" areas={p.strongAreas} empty="No areas meet the strong evidence threshold yet." />
      <AreaSummary title="Weak areas" areas={p.weakAreas} empty="No evidence-supported weak areas." />
      <AreaSummary title="Not studied" areas={p.notStudiedAreas} empty="All mapped areas have some assessment evidence." />
      <AreaSummary title="Needs diagnosis" areas={p.needsDiagnosisAreas} empty="No mapped areas need additional diagnostic evidence." />
      <Copy title>Priority recommendations</Copy><Recommendations rows={p.recommendations.slice(0,3)} />
      <Copy title>Revision suggestions</Copy><Recommendations rows={p.revisionRecommendations.slice(0,3)} empty="No revision suggestions are due from the current evidence." />
    </>}
  </Page>;
}
function AreaSummary({ title, areas, empty }: { title: string; areas: Area[]; empty: string }) {
  return <><Copy title>{title} · {areas.length}</Copy>{areas.length ? areas.map(area => <AreaCard key={area.key} area={area} />) : <Empty message={empty} />}</>;
}
export function StudentsScreen() {
  const { studentId, select } = useStudent();
  const { data, error, retry } = useLab<{ students: Student[] }>('students');
  return <Page title="Synthetic students"><Copy>Development demonstrations only. These profiles are authored synthetic scenarios, not real students.</Copy>
    {error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : !data.students.length ? <Empty message="No synthetic profiles are available. Run the lab seed." /> : data.students.map(s => <Card key={s.studentId}><Copy title>{s.studentId}{studentId === s.studentId ? ' · Selected' : ''}</Copy><Copy>Class {s.standard} · {s.scenario} scenario</Copy><Copy>{s.examVersion.includes('jee') ? 'JEE Main' : 'NEET UG'} · Synthetic profile</Copy><Action label={`Use ${s.studentId}`} onPress={() => { select(s.studentId); router.replace('/ai-learning'); }} /></Card>)}
  </Page>;
}
export function ProfileScreen() {
  const { studentId } = useStudent();
  const { data: p, error, retry } = useLab<Profile>(`students/${studentId}/profile`);
  return <Page title="Learning profile">{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : <>
    <Card><Copy title>Historical improvement</Copy><Evidence stats={p.summary} /><Copy>Trend compares recent 14-day evidence with earlier sessions. Both windows require independent evidence.</Copy></Card>
    <AreaSummary title="Subjects" areas={p.subjects} empty="No mapped subjects." />
    <AreaSummary title="Topics" areas={p.topics} empty="No mapped topics." />
    <Copy>Topic mastery aggregates its subtopics; open a topic to inspect its individual subtopics.</Copy>
    <AreaSummary title="Subtopic mastery" areas={p.subtopics} empty="No mapped subtopics." />
  </>}</Page>;
}
export function WeakScreen() {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<{ weak: Area[] }>(`students/${studentId}/areas`);
  return <Page title="Weak areas"><Copy>Only areas with sufficient attempted-answer evidence and accuracy below 40% appear here. Missing evidence is never treated as weakness.</Copy>{error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : data.weak.length ? data.weak.map(area => <AreaCard key={area.key} area={area} why />) : <Empty message="No supported weak areas. Check the learning profile for Not Studied or Needs Diagnosis areas." />}</Page>;
}
function Recommendations({ rows, empty = 'No mapped recommendations are available.' }: { rows: Recommendation[]; empty?: string }) {
  return rows.length ? <>{rows.map((r,i) => <Card key={r.key}><Copy title>{i+1}. {r.subtopic}</Copy><Copy>{r.priority.toUpperCase()} · Priority score {r.score} · {r.subject}</Copy><Copy>{r.topic} · Accuracy: {percent(r.accuracy)}</Copy><Copy>{r.reason}</Copy><Copy>Suggested action: {r.action}</Copy><Copy>Question-bank availability: {r.bankAvailability}. Mapping is provisional.</Copy><Action label="Open learning target" onPress={() => openTopic(r)} /></Card>)}</> : <Empty message={empty} />;
}
export function RecommendationsScreen() {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<Recommendation[]>(`students/${studentId}/recommendations`);
  return <Page title="Priority recommendations"><Copy>Ranked from supported evidence and editorial prerequisite importance. Diagnostic and first-learning actions are labelled separately.</Copy>{error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : <Recommendations rows={data} />}</Page>;
}
export function MistakesScreen() {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<Mistake[]>(`students/${studentId}/mistakes`);
  return <Page title="Mistake notebook"><Copy>Incorrect answers indicate revision targets. A misconception has not been diagnosed.</Copy>{error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : !data.length ? <Empty message="No incorrect attempts were recorded for this student." /> : data.map(m => <Card key={m.key}><Copy title>{m.subtopic}</Copy><Copy>{m.subject} · {m.topic}</Copy><Copy>{m.incorrect} incorrect attempts · {m.repeatedQuestions.length} repeatedly missed questions</Copy>{m.repeatedQuestions.map((q,i) => <Copy key={q.sourceId}>Question {i+1}: missed in {q.count} sessions · {m.attempts.find(a => a.sourceId === q.sourceId)?.questionText}</Copy>)}<Copy>Recent incorrect attempts</Copy>{m.attempts.slice(-5).reverse().map((a,i) => <Copy key={`${a.sourceId}:${a.at}:${i}`}>{new Date(a.at).toLocaleDateString()} · {a.questionText} · Your answer: {a.selected}</Copy>)}<Copy>Suggested revision target: {m.subtopic}. {m.category}.</Copy><Action label="Revise related topic" onPress={() => openTopic(m)} /></Card>)}</Page>;
}
export function HistoryScreen() {
  const { studentId } = useStudent();
  const { data, error, retry } = useLab<History[]>(`students/${studentId}/history`);
  const { data: p, error: summaryError, retry: retrySummary } = useLab<Profile>(`students/${studentId}/profile`);
  return <Page title="Performance history"><Copy>Accuracy over time · each bar represents a submitted assessment. Values and dates remain readable without relying on colour.</Copy>
    {p ? <Card><Copy title>Overall direction: {p.summary.trend}</Copy><Copy>Recent versus historical change: {p.summary.improvement == null ? 'Insufficient evidence' : `${p.summary.improvement} percentage points`}. Improving ≥15, declining ≤−15, otherwise stable.</Copy></Card> : summaryError ? <Failure error={summaryError} retry={retrySummary} /> : <Loading />}
    {error ? <Failure error={error} retry={retry} /> : !data ? <Loading /> : !data.length ? <Empty message="No submitted history is available yet." /> : data.map(h => <Card key={h.assessmentId}><Meter label={new Date(h.at).toLocaleDateString()} value={h.accuracy} /><Copy>{h.attempted} attempts · mastery {percent(h.mastery)} · {h.skipped} skipped</Copy></Card>)}
  </Page>;
}
export function TopicScreen() {
  const params = useLocalSearchParams<{ cell?: string }>();
  const { studentId } = useStudent();
  const { data: p, error, retry } = useLab<Profile>(`students/${studentId}/profile`);
  // Resolve the exact scoped identity against the current student's profile.
  const leaf = p?.subtopics.find(a => a.key === params.cell);
  const topic = p?.topics.find(a => a.key === params.cell);
  const area = leaf || topic;
  const siblings = p?.subtopics.filter(a => topic ? a.key.startsWith(topic.key.slice(0,-1) + ',') : a.key === leaf?.key) ?? [];
  return <Page title="Topic detail">{error ? <Failure error={error} retry={retry} /> : !p ? <Loading /> : !area ? <Empty message="This topic is unavailable for the selected student's exam and class. Open a target from their learning profile." /> : <>
    <Card><Copy title>{area.subtopic || area.topic}</Copy><Copy>{area.subject} · {area.chapter} · {area.topic}</Copy><Copy title>Overview</Copy><Evidence stats={area} /><Copy>Synthetic diagnostic evidence with a provisional editorial syllabus mapping. A teaching overview is coming next.</Copy></Card>
    {topic && siblings.map(a => <AreaCard key={a.key} area={a} />)}
    {['Important Points','Formulas','Common Mistakes','Practice Questions','AI Explanation'].map(section => <Card key={section}><Copy title>{section}</Copy><Copy>{section === 'Practice Questions' ? 'Question-bank availability is unknown. No verified practice catalogue is connected.' : section === 'Common Mistakes' ? 'No supported misconception diagnosis or reviewed teaching notes are available.' : section === 'AI Explanation' ? 'Coming in Phase 2C. No AI-generated explanation or answer is available.' : 'Reviewed content is not available yet. This section will be added in a later phase.'}</Copy></Card>)}
  </>}</Page>;
}
