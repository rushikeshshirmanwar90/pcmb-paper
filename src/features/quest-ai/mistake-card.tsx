import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Muted, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { SkeletonCard } from '@/components/states';
import { ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import { waitingText } from '@/features/ai-learning/use-explanation';
import { face } from '@/design/type';
import type { TestQuestion } from '@/services/student-api';
import { questApi, type MistakeAnswer } from './api';
import { FeedbackRow } from './feedback-row';

/**
 * One question the student got wrong in a test (Quest AI plan D4): what they chose, why that
 * option is wrong (their option first), and the correct method. The explanation is one per
 * question, shared by everyone, and checked against the answer key before it is ever shown.
 * Loaded when the student asks, so a page of mistakes doesn't fetch them all at once.
 */
export function MistakeCard({ testId, question, number, chosen, ready, canHide = false }: { testId: string; question: TestQuestion; number: number; chosen: string | null; ready?: boolean; canHide?: boolean }) {
  const palette = usePalette();
  const [state, setState] = useState<{ busy: boolean; answer?: MistakeAnswer; error?: string; waiting?: { position: number | null; since: number } } | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const load = () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setState({ busy: true });
    questApi
      .mistake(testId, question.index, request.signal, (position) => !request.signal.aborted && setState((s) => ({ busy: true, waiting: { position, since: s?.waiting?.since ?? Date.now() } })))
      .then((answer) => !request.signal.aborted && setState({ busy: false, answer }))
      .catch((e: Error) => !request.signal.aborted && setState({ busy: false, error: e.message }));
  };
  const answer = state?.answer;
  const key = (question.correctAnswer ?? '').trim();
  return (
    <Card>
      <View style={styles.top}>
        <Text style={[styles.title, { color: palette.foreground }]}>Question {number}</Text>
        {chosen ? <Badge label={`You chose ${chosen}`} tone="danger" /> : <Badge label="Skipped" tone="neutral" />}
        {key ? <Badge label={`Answer ${key}`} tone="success" /> : null}
      </View>
      <MathText text={question.questionText} fontSize={15} color={palette.foreground} />
      {!state ? (
        <Button
          label={chosen ? `Why was ${chosen} wrong?` : 'Show me how to solve it'}
          variant="tonal"
          icon={{ ios: 'sparkles', android: 'auto_awesome' }}
          onPress={load}
        />
      ) : null}
      {state?.busy ? (
        <>
          <Muted>{state.waiting ? waitingText(state.waiting) : ready ? 'Opening the explanation…' : 'Writing the explanation. This can take a minute or two.'}</Muted>
          <SkeletonCard rows={2} label="the explanation" />
        </>
      ) : null}
      {state?.error ? (
        <>
          <Muted>{state.error}</Muted>
          <Button label="Try again" variant="secondary" onPress={load} />
        </>
      ) : null}
      {answer?.status === 'unavailable' ? <Muted>{answer.reason}</Muted> : null}
      {answer?.status === 'ready' ? (
        <View style={styles.answer}>
          {answer.chosen && answer.chosenWhy ? (
            <View style={[styles.why, { borderColor: palette.border, backgroundColor: palette.muted }]}>
              <Text style={[styles.whyTitle, { color: palette.foreground }]}>Why {answer.chosen} is wrong</Text>
              <MathText text={answer.chosenWhy.replace(/\*\*/g, '')} fontSize={15} color={palette.foreground} />
            </View>
          ) : null}
          <ExplanationView explanation={answer.explanation} />
          <ExplanationNotice explanation={answer.explanation} />
          <FeedbackRow contentId={answer.contentId} kind="question" canHide={canHide} hideExtra={{ testId, index: question.index }} onHidden={() => setState(null)} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, lineHeight: 22, fontFamily: face.bold, marginRight: 'auto' },
  answer: { gap: 12, marginTop: 4 },
  why: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  whyTitle: { fontSize: 14, lineHeight: 20, fontFamily: face.bold },
});
