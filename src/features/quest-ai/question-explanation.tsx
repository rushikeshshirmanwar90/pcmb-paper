import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Button, Muted, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { SkeletonCard } from '@/components/states';
import { ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import { waitingText } from '@/features/ai-learning/use-explanation';
import { face } from '@/design/type';
import { questApi, type MistakeAnswer } from './api';
import { FeedbackRow } from './feedback-row';

/**
 * The AI explanation of one test question, loaded when asked for: the student's own option first
 * (Quest AI plan D4), then the correct method. Students reach it from their mistakes; a teacher
 * opens the same text from the test's question analysis and can hide it (canHide).
 */
export function QuestionExplanationPanel({ testId, index, label, ready, canHide = false }: { testId: string; index: number; label: string; ready?: boolean; canHide?: boolean }) {
  const palette = usePalette();
  const [state, setState] = useState<{ busy: boolean; answer?: MistakeAnswer; error?: string; waiting?: { position: number | null; since: number } } | null>(null);
  const [hidden, setHidden] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const load = () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setHidden(false);
    setState({ busy: true });
    questApi
      .mistake(testId, index, request.signal, (position) => !request.signal.aborted && setState((s) => ({ busy: true, waiting: { position, since: s?.waiting?.since ?? Date.now() } })))
      .then((answer) => !request.signal.aborted && setState({ busy: false, answer }))
      .catch((e: Error) => !request.signal.aborted && setState({ busy: false, error: e.message }));
  };
  const answer = state?.answer;
  return (
    <>
      {hidden ? <Muted>Hidden. Students no longer see that explanation.</Muted> : null}
      {!state ? <Button label={label} variant="tonal" icon={{ ios: 'sparkles', android: 'auto_awesome' }} onPress={load} /> : null}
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
          <FeedbackRow
            contentId={answer.contentId}
            kind="question"
            canHide={canHide}
            hideExtra={{ testId, index }}
            onHidden={() => {
              setState(null);
              setHidden(true);
            }}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  answer: { gap: 12, marginTop: 4 },
  why: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  whyTitle: { fontSize: 14, lineHeight: 20, fontFamily: face.bold },
});
