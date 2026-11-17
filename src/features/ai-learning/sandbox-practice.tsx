import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Card, ProgressBar } from '@/components/kit';
import { QuestionView } from '@/screens/student/question-view';
import { type Activity } from './api';
import { emptySandbox, sandboxStep, type SandboxState } from './sandbox';
import { Action, Copy } from './ui';

export function SandboxPractice({ questions, scope, onNavigate }: { questions: NonNullable<Activity['questions']>; scope: string; onNavigate: () => void }) {
  const [state, setState] = useState<SandboxState>(emptySandbox);
  const [ready, setReady] = useState(false);
  const storage = `learning.sandbox.${encodeURIComponent(scope)}`;
  // Drafts only: verdicts are recomputed from the current saved keys, never trusted from storage.
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storage).then(raw => {
      if (!active) return;
      let restored = emptySandbox();
      try {
        const saved = JSON.parse(raw || 'null');
        if (saved && Array.isArray(saved.ids) && saved.ids.join('|') === questions.map(q => q.id).join('|')) {
          const drafts: Record<string, string | null> = {};
          for (const q of questions) if (typeof saved.drafts?.[q.id] === 'string') drafts[q.id] = saved.drafts[q.id].slice(0, 40);
          restored = { ...restored, drafts, index: Math.max(0, Math.min(questions.length - 1, Number.isInteger(saved.index) ? saved.index : 0)) };
        }
      } catch { /* Corrupt or old drafts start a new sandbox. */ }
      setState(restored); setReady(true);
    }).catch(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [storage, questions]);
  useEffect(() => {
    if (ready) void AsyncStorage.setItem(storage, JSON.stringify({ ids: questions.map(q => q.id), drafts: state.drafts, index: state.index })).catch(() => {});
  }, [ready, storage, questions, state.drafts, state.index]);
  const dispatch = (action: Parameters<typeof sandboxStep>[2]) => {
    setState(s => sandboxStep(s, questions, action));
    if (action.type === 'go' || action.type === 'finish' || action.type === 'again') onNavigate();
  };
  const q = questions[state.index];
  const checked = q && Object.hasOwn(state.checked, q.id);
  if (!ready) return <Copy>Restoring your practice…</Copy>;
  if (!q) return <Copy>No complete saved questions are available.</Copy>;
  if (state.summary) {
    const wrong = questions.filter(item => state.checked[item.id] === false);
    return <Card><Copy title>Practice summary</Copy><Copy>{Object.values(state.checked).filter(Boolean).length} correct out of {Object.keys(state.checked).length} checked · {questions.length} questions</Copy>
      <Copy muted>Sandbox only. Your learning history and understanding level have not changed.</Copy>
      {wrong.length ? <><Copy title>Concepts to revise</Copy><Copy>Review the steps in the questions below before practising this topic again.</Copy>{wrong.map(item => <Action key={item.id} label={`Review mistake ${questions.indexOf(item) + 1}`} onPress={() => dispatch({ type: 'go', index: questions.indexOf(item) })} />)}</> : <Copy>No incorrect checked answers.</Copy>}
      <Action label="Practice Again" onPress={() => dispatch({ type: 'again' })} />
    </Card>;
  }
  return <>
    <Copy muted>Interactive sandbox · saved synthetic questions. Answers stay on this device and do not update mastery.</Copy>
    <ProgressBar value={(state.index + 1) / questions.length * 100} />
    <Card><QuestionView allowClearSelection={false} question={q} numberLabel={`Question ${state.index + 1} of ${questions.length}`} selected={state.drafts[q.id] ?? null}
      onSelect={checked ? undefined : value => dispatch({ type: 'select', value })} reveal={checked} answerCorrect={state.checked[q.id]} solutionOpen /></Card>
    {checked ? <Copy title>{state.checked[q.id] ? 'Correct!' : `Incorrect. Correct answer: ${q.correctAnswer}`}</Copy> : <Action primary label="Check Answer" disabled={!state.drafts[q.id]} onPress={() => dispatch({ type: 'check' })} />}
    <Action label="Previous" disabled={state.index === 0} onPress={() => dispatch({ type: 'go', index: state.index - 1 })} />
    {state.index < questions.length - 1 && <Action label="Next Question" onPress={() => dispatch({ type: 'go', index: state.index + 1 })} />}
    <Action label="Finish Practice" onPress={() => dispatch({ type: 'finish' })} />
  </>;
}
