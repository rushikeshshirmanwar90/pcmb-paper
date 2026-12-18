import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Card, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { face } from '@/design/type';
import type { TestQuestion } from '@/services/student-api';
import { QuestionExplanationPanel } from './question-explanation';

/**
 * One question the student got wrong in a test (Quest AI plan D4): what they chose, why that
 * option is wrong (their option first), and the correct method. The explanation is one per
 * question, shared by everyone, and checked against the answer key before it is ever shown.
 * Loaded when the student asks, so a page of mistakes doesn't fetch them all at once.
 */
export function MistakeCard({ testId, question, number, chosen, ready }: { testId: string; question: TestQuestion; number: number; chosen: string | null; ready?: boolean }) {
  const palette = usePalette();
  const key = (question.correctAnswer ?? '').trim();
  return (
    <Card>
      <View style={styles.top}>
        <Text style={[styles.title, { color: palette.foreground }]}>Question {number}</Text>
        {chosen ? <Badge label={`You chose ${chosen}`} tone="danger" /> : <Badge label="Skipped" tone="neutral" />}
        {key ? <Badge label={`Answer ${key}`} tone="success" /> : null}
      </View>
      <MathText text={question.questionText} fontSize={15} color={palette.foreground} />
      <QuestionExplanationPanel testId={testId} index={question.index} ready={ready} label={chosen ? `Why was ${chosen} wrong?` : 'Show me how to solve it'} />
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, lineHeight: 22, fontFamily: face.bold, marginRight: 'auto' },
});
