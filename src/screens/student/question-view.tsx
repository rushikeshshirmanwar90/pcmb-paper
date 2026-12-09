import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text, TextInput } from '@/components/app-text';
import { Diagrams } from '@/components/diagrams';
import { Explanation } from '@/components/explanation';
import { Icon, usePalette } from '@/components/kit';
import { MathText } from '@/components/math-text';
import { useLook } from '@/design/look';
import { usePickPop } from '@/design/owl-motion';
import { useOwl } from '@/design/owl-kit';
import { OwlFont, softShadow } from '@/design/owl-tokens';
import { MISSING_OPTION_NOTE, optionSlots } from '@/screens/student/question-options';

export interface QuestionLike {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  answerType: string;
  diagramUrls?: string[];
  optionDiagramUrls?: { A: string[]; B: string[]; C: string[]; D: string[] };
  correctAnswer?: string;
  explanation?: string;
  explanationDiagramUrls?: string[];
}

/**
 * A question to answer or review: its text and figures, then options to tap
 * (or a box for a numerical answer). With `reveal`, the right answer is marked
 * and the solution shown. Marks are never shown by colour alone: a selected
 * option gets a check, and revealed options say "Your answer" / "Correct answer".
 */
export function QuestionView({
  question,
  selected,
  onSelect,
  reveal = false,
  numberLabel,
  solutionOpen = false,
  answerCorrect,
  allowClearSelection = true,
  cardTop,
}: {
  question: QuestionLike;
  selected: string | null;
  /** Leave out to show the question read-only. */
  onSelect?: (value: string | null) => void;
  reveal?: boolean;
  numberLabel?: string;
  /** With `reveal`: show the solution open instead of behind its toggle. */
  solutionOpen?: boolean;
  /** With `reveal`: the server's verdict on the answer, when known (numerical answers are graded there). */
  answerCorrect?: boolean | null;
  /** Learning practice keeps the chosen option selected on repeated taps. */
  allowClearSelection?: boolean;
  /** Owl look: drawn at the top of the question card (the question's chips). */
  cardTop?: ReactNode;
}) {
  const palette = usePalette();
  const numerical = question.answerType === 'Numerical';
  const key = (question.correctAnswer ?? '').trim().toUpperCase();
  const interactive = !!onSelect && !reveal;
  // Student look: outlined option cards; chosen = yellow, right = mint, wrong = soft pink (calm, never red).
  const look = useLook();
  if (look.owl) {
    return <OwlQuestionView question={question} selected={selected} onSelect={onSelect} reveal={reveal} numberLabel={numberLabel} solutionOpen={solutionOpen} answerCorrect={answerCorrect} allowClearSelection={allowClearSelection} cardTop={cardTop} />;
  }

  return (
    <View style={styles.wrap}>
      {numberLabel ? <Text style={[styles.number, { color: palette.primary }]}>{numberLabel}</Text> : null}
      <MathText text={question.questionText} fontSize={16} color={palette.foreground} />
      <Diagrams urls={question.diagramUrls} />

      {numerical ? (
        <NumericalAnswer question={question} selected={selected} onSelect={interactive ? onSelect : undefined} reveal={reveal} verdict={answerCorrect} />
      ) : (
        <View style={styles.options} accessibilityRole={interactive ? 'radiogroup' : undefined}>
          {optionSlots(question, reveal ? question.correctAnswer : null).map(({ key: k, text, figures, missing }) => {
            const isSelected = selected === k;
            const isRight = reveal && key === k;
            const isWrong = reveal && isSelected && key !== k;
            const border = isRight ? palette.success : isWrong ? palette.danger : isSelected ? palette.primary : palette.border;
            const bg = isRight ? palette.successSoft : isWrong ? palette.dangerSoft : isSelected ? palette.primarySoft : palette.card;
            const filled = isSelected || isRight;
            const tag = isRight ? (isSelected ? 'Your answer · correct' : 'Correct answer') : isWrong ? 'Your answer' : null;
            const neoBg = isRight ? palette.success : isWrong ? palette.dangerSoft : isSelected ? palette.primary : palette.card;
            const body = (
              <>
                <OptionKey
                  letter={k}
                  picked={isSelected}
                  // Owl look: the letter pops when it's picked (a tap here, never review or a restored answer).
                  pop={look.owl && interactive}
                  question={question.questionText}
                  boxStyle={[styles.key, { borderColor: border, backgroundColor: filled ? border : 'transparent' }, look.neo && { borderColor: palette.border, borderWidth: 2, backgroundColor: filled ? palette.ink : palette.card }]}
                  textStyle={[styles.keyText, { color: filled ? palette.onPrimary : palette.foreground }, look.neo && { color: filled ? palette.background : palette.foreground }]}
                />
                <View style={styles.optionBody}>
                  {missing ? (
                    <Text style={[styles.missing, { color: palette.mutedForeground }]}>{MISSING_OPTION_NOTE}</Text>
                  ) : (
                    <MathText text={text} fontSize={15} color={palette.foreground} />
                  )}
                  <Diagrams urls={figures} maxHeight={160} />
                  {tag ? <Text style={[styles.tag, { color: isRight ? palette.successInk : palette.dangerInk }, look.neo && { color: palette.foreground }]}>{tag}</Text> : null}
                </View>
                {isRight ? (
                  <Icon name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }} color={palette.success} size={22} />
                ) : isWrong ? (
                  <Icon name={{ ios: 'xmark.circle.fill', android: 'cancel' }} color={palette.danger} size={22} />
                ) : isSelected ? (
                  <Icon name={{ ios: 'checkmark', android: 'check' }} color={palette.primary} size={18} />
                ) : null}
              </>
            );
            const style = [
              styles.option,
              { borderColor: border, backgroundColor: bg, borderWidth: isSelected || isRight ? 2 : 1 },
              look.neo && look.frame('md', interactive ? 'md' : 'sm'),
              look.neo && { backgroundColor: neoBg },
            ];
            return interactive ? (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={missing ? `Option ${k}. ${MISSING_OPTION_NOTE}` : `Option ${k}`}
                testID={`question-option-${k}`}
                accessibilityHint={isSelected && allowClearSelection ? 'Tap again to clear your answer' : undefined}
                // Tapping the chosen option again clears it.
                onPress={() => onSelect(isSelected && allowClearSelection ? null : k)}
                // Feedback on touch-down: the option sinks into its shadow in the student look (classic dims).
                style={({ pressed }) => [...style, pressed && (look.neo ? styles.sink : styles.pressed)]}
              >
                {body}
              </Pressable>
            ) : (
              <View key={k} accessible accessibilityLabel={`Option ${k}${missing ? `. ${MISSING_OPTION_NOTE}` : ''}${tag ? `, ${tag}` : ''}`} style={style}>
                {body}
              </View>
            );
          })}
        </View>
      )}

      {reveal && question.explanation ? (
        <Explanation
          text={question.explanation}
          correctAnswer={numerical ? undefined : question.correctAnswer}
          diagramUrls={question.explanationDiagramUrls}
          defaultCollapsed={!solutionOpen}
        />
      ) : null}
    </View>
  );
}

/**
 * The owl look's question (Exam.dc.html, the question view): the question in a
 * card (radius 22, 1.5 warm border, soft shadow; Nunito 600 17/26), then each
 * option as a full-width row (radius 18, 2px border, the 34 letter bubble).
 * Chosen: navy border, goldSoft row, navy letter. Checked: right green, wrong
 * orange (calm: no red), each said in words too.
 */
function OwlQuestionView({
  question,
  selected,
  onSelect,
  reveal,
  numberLabel,
  solutionOpen,
  answerCorrect,
  allowClearSelection,
  cardTop,
}: {
  question: QuestionLike;
  selected: string | null;
  onSelect?: (value: string | null) => void;
  reveal: boolean;
  numberLabel?: string;
  solutionOpen: boolean;
  answerCorrect?: boolean | null;
  allowClearSelection: boolean;
  cardTop?: ReactNode;
}) {
  const o = useOwl();
  const numerical = question.answerType === 'Numerical';
  const key = (question.correctAnswer ?? '').trim().toUpperCase();
  const interactive = !!onSelect && !reveal;
  return (
    <View style={owlStyles.wrap}>
      <View style={[owlStyles.card, { backgroundColor: o.surface, borderColor: o.border }, softShadow()]}>
        {cardTop}
        {numberLabel ? <Text style={[owlStyles.number, { color: o.slateInk }]}>{numberLabel}</Text> : null}
        <MathText text={question.questionText} fontSize={17} color={o.ink} style={owlStyles.questionText} />
        <Diagrams urls={question.diagramUrls} />
      </View>

      {numerical ? (
        <OwlNumerical question={question} selected={selected} onSelect={interactive ? onSelect : undefined} reveal={reveal} verdict={answerCorrect} />
      ) : (
        <View style={owlStyles.options} accessibilityRole={interactive ? 'radiogroup' : undefined}>
          {optionSlots(question, reveal ? question.correctAnswer : null).map(({ key: k, text, figures, missing }) => {
            const isSelected = selected === k;
            const isRight = reveal && key === k;
            const isWrong = reveal && isSelected && key !== k;
            const [border, bg, letterBg, letterFg, letterBorder] = isRight
              ? [o.green, o.greenSoft, o.greenInk, o.onPrimary, o.greenInk]
              : isWrong
              ? [o.orange, o.orangeSoft, o.orangeInk, o.onPrimary, o.orangeInk]
              : isSelected
              ? [o.primary, o.goldSoft, o.primary, o.onPrimary, o.primary]
              : [o.border, o.surface, o.surface2, o.ink, o.border];
            const tag = isRight ? (isSelected ? 'Your answer · correct' : 'Correct answer') : isWrong ? 'Your answer' : null;
            const body = (
              <>
                <OptionKey
                  letter={k}
                  picked={isSelected}
                  pop={interactive}
                  question={question.questionText}
                  boxStyle={[owlStyles.letter, { backgroundColor: letterBg, borderColor: letterBorder }]}
                  textStyle={[owlStyles.letterText, { color: letterFg }]}
                />
                <View style={owlStyles.optionBody}>
                  {missing ? (
                    <Text style={[owlStyles.missing, { color: o.muted }]}>{MISSING_OPTION_NOTE}</Text>
                  ) : (
                    <MathText text={text} fontSize={16} color={o.ink} style={owlStyles.optionText} />
                  )}
                  <Diagrams urls={figures} maxHeight={160} />
                  {tag ? <Text style={[owlStyles.tag, { color: isRight ? o.greenInk : o.orangeInk }]}>{tag}</Text> : null}
                </View>
                {isRight ? (
                  <Icon name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }} color={o.greenInk} size={22} />
                ) : isWrong ? (
                  <Icon name={{ ios: 'xmark.circle.fill', android: 'cancel' }} color={o.orangeInk} size={22} />
                ) : null}
              </>
            );
            const style = [owlStyles.option, { borderColor: border, backgroundColor: bg }];
            return interactive ? (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={missing ? `Option ${k}. ${MISSING_OPTION_NOTE}` : `Option ${k}`}
                testID={`question-option-${k}`}
                accessibilityHint={isSelected && allowClearSelection ? 'Tap again to clear your answer' : undefined}
                // Tapping the chosen option again clears it.
                onPress={() => onSelect(isSelected && allowClearSelection ? null : k)}
                style={({ pressed }) => [...style, pressed && styles.pressed]}
              >
                {body}
              </Pressable>
            ) : (
              <View key={k} accessible accessibilityLabel={`Option ${k}${missing ? `. ${MISSING_OPTION_NOTE}` : ''}${tag ? `, ${tag}` : ''}`} style={style}>
                {body}
              </View>
            );
          })}
        </View>
      )}

      {reveal && question.explanation ? (
        <Explanation text={question.explanation} correctAnswer={numerical ? undefined : question.correctAnswer} diagramUrls={question.explanationDiagramUrls} defaultCollapsed={!solutionOpen} />
      ) : null}
    </View>
  );
}

/** The owl look's numerical answer box: radius 16, 1.5 warm border; checked: green or orange. */
function OwlNumerical({ question, selected, onSelect, reveal, verdict }: { question: QuestionLike; selected: string | null; onSelect?: (value: string | null) => void; reveal: boolean; verdict?: boolean | null }) {
  const o = useOwl();
  const answer = (question.correctAnswer ?? '').trim();
  const right = reveal && selected !== null && (typeof verdict === 'boolean' ? verdict : sameNumber(selected, answer));
  const wrong = reveal && selected !== null && !right;
  return (
    <View style={styles.numerical}>
      <Text style={[styles.label, { color: o.muted }]}>Your answer</Text>
      <TextInput
        value={selected ?? ''}
        onChangeText={(v) => onSelect?.(v.trim() ? v : null)}
        editable={!!onSelect}
        placeholder={onSelect ? 'Type a number' : 'Not answered'}
        placeholderTextColor={o.muted}
        keyboardType="numbers-and-punctuation"
        accessibilityLabel="Your answer"
        contextMenuHidden
        maxLength={20}
        style={[owlStyles.input, { color: o.ink, borderColor: right ? o.green : wrong ? o.orange : o.border, backgroundColor: right ? o.greenSoft : wrong ? o.orangeSoft : o.surface }]}
      />
      {reveal && answer ? (
        <View style={styles.numericalResult}>
          <Icon name={right ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'info.circle', android: 'info' }} color={right ? o.greenInk : o.muted} size={16} />
          <Text style={[styles.label, { color: right ? o.greenInk : o.ink }]}>{right ? 'Correct' : `Correct answer: ${question.correctAnswer}`}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** An option's letter bubble; with `pop`, it pops (0.6 → 1.25 → 1) the moment it becomes the picked one. */
function OptionKey({ letter, picked, pop, question, boxStyle, textStyle }: { letter: string; picked: boolean; pop: boolean; question: string; boxStyle: StyleProp<ViewStyle>; textStyle: StyleProp<TextStyle> }) {
  const popStyle = usePickPop(picked, pop, question);
  return (
    <Animated.View style={[boxStyle, popStyle]}>
      <Text style={textStyle}>{letter}</Text>
    </Animated.View>
  );
}

function NumericalAnswer({
  question,
  selected,
  onSelect,
  reveal,
  verdict,
}: {
  question: QuestionLike;
  selected: string | null;
  onSelect?: (value: string | null) => void;
  reveal: boolean;
  verdict?: boolean | null;
}) {
  const palette = usePalette();
  const answer = (question.correctAnswer ?? '').trim();
  const right = reveal && selected !== null && (typeof verdict === 'boolean' ? verdict : sameNumber(selected, answer));
  const wrong = reveal && selected !== null && !right;
  const border = right ? palette.success : wrong ? palette.danger : palette.border;
  const look = useLook();
  return (
    <View style={styles.numerical}>
      <Text style={[styles.label, { color: palette.mutedForeground }]}>Your answer</Text>
      <TextInput
        value={selected ?? ''}
        onChangeText={(v) => onSelect?.(v.trim() ? v : null)}
        editable={!!onSelect}
        placeholder={onSelect ? 'Type a number' : 'Not answered'}
        placeholderTextColor={palette.mutedForeground}
        keyboardType="numbers-and-punctuation"
        accessibilityLabel="Your answer"
        contextMenuHidden
        maxLength={20}
        style={[
          styles.input,
          { color: palette.foreground, borderColor: border, backgroundColor: palette.card, borderWidth: right || wrong ? 2 : 1.5 },
          look.neo && look.outline('md'),
          look.neo && { backgroundColor: right ? palette.successSoft : wrong ? palette.dangerSoft : palette.card },
        ]}
      />
      {reveal && answer ? (
        <View style={styles.numericalResult}>
          <Icon
            name={right ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'info.circle', android: 'info' }}
            color={right ? palette.success : palette.mutedForeground}
            size={16}
          />
          <Text style={[styles.label, { color: right ? palette.successInk : palette.foreground }]}>
            {right ? 'Correct' : `Correct answer: ${question.correctAnswer}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** "2", "2.0" and " 2 " are the same answer; text answers compare as written. */
function sameNumber(a: string, b: string) {
  const x = a.trim();
  const y = b.trim();
  if (!x || !y) return false;
  return x === y || (Number.isFinite(Number(x)) && Number.isFinite(Number(y)) && Number(x) === Number(y));
}

const owlStyles = StyleSheet.create({
  wrap: { gap: 12, minWidth: 0 },
  card: { borderRadius: 22, borderWidth: 1.5, padding: 16, gap: 14 },
  number: { fontFamily: OwlFont.body.heavy, fontSize: 13 },
  questionText: { fontFamily: OwlFont.body.semibold, lineHeight: 26 },
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: 2, paddingVertical: 14, paddingHorizontal: 16, minHeight: 62 },
  optionBody: { flex: 1, minWidth: 0, gap: 6 },
  optionText: { fontFamily: OwlFont.body.bold, lineHeight: 22 },
  missing: { fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  letter: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontFamily: OwlFont.body.heavy, fontSize: 15 },
  tag: { fontFamily: OwlFont.body.heavy, fontSize: 12 },
  input: { borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, minHeight: 52 },
});

const styles = StyleSheet.create({
  wrap: { gap: 14, minWidth: 0 },
  number: { fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, minHeight: 56 },
  // minWidth 0 lets long option text and maths wrap instead of pushing the row wider than the screen.
  optionBody: { flex: 1, minWidth: 0, gap: 6 },
  missing: { fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  key: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 14, fontWeight: '800' },
  tag: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  pressed: { opacity: 0.8 },
  sink: { transform: [{ translateX: 2 }, { translateY: 2 }] },
  numerical: { gap: 8 },
  numericalResult: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, minHeight: 50 },
});
