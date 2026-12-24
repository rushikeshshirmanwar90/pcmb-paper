import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/app-text';
import { usePalette } from '@/components/kit';
import type { PdfStage } from '@/services/question-pdf';

// ─── PDF generation animation ───────────────────────────────────────────────
// Full-overlay animation shown while the PDF is being generated — same
// pattern as the practice WorkingScreen: animated illustration, rotating
// lines, hopping dots.

const STEP_MS = 1800;

/**
 * Full-overlay animation shown while the PDF is being generated.
 * Covers the form so the teacher knows work is in progress.
 */
export function PdfGeneratingAnimation({
  stage,
  questionCount,
}: {
  stage: PdfStage;
  questionCount: number;
}) {
  const palette = usePalette();
  const lines =
    stage === 'downloading'
      ? ['Downloading your PDF…', 'Saving to your phone…', 'Almost there…']
      : [
          `Laying out ${questionCount} question${questionCount === 1 ? '' : 's'}…`,
          'Rendering diagrams and formulas…',
          'Adding answer key…',
          'Typesetting the paper…',
          'Finalising your PDF…',
          'Almost ready…',
        ];
  // The line shown is remembered with its stage, so a new stage starts again
  // from its first line without resetting state inside the effect.
  const [step, setStep] = useState({ stage, index: 0 });
  const index = step.stage === stage ? step.index : 0;

  useEffect(() => {
    const timer = setInterval(
      () =>
        setStep((s) => ({
          stage,
          index: Math.min((s.stage === stage ? s.index : 0) + 1, lines.length - 1),
        })),
      STEP_MS
    );
    return () => clearInterval(timer);
  }, [stage, lines.length]);

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: palette.background }]}
      accessibilityViewIsModal
      accessibilityLiveRegion="polite"
    >
      <PrintingPages />
      <View style={styles.copy}>
        <Text
          style={[styles.title, { color: palette.foreground }]}
          accessibilityRole="header"
        >
          {stage === 'downloading' ? 'Saving your PDF' : 'Generating your PDF'}
        </Text>
        <View style={styles.lineSlot}>
          <Animated.View
            key={`${stage}-${index}`}
            entering={FadeInDown.duration(260)}
            exiting={FadeOutUp.duration(200)}
            style={styles.lineInner}
          >
            <Text style={[styles.line, { color: palette.foreground }]} numberOfLines={2}>
              {lines[Math.min(index, lines.length - 1)]}
            </Text>
          </Animated.View>
        </View>
        <HoppingDots />
        <Text style={[styles.facts, { color: palette.mutedForeground }]}>
          {questionCount} question{questionCount === 1 ? '' : 's'}
        </Text>
      </View>
    </View>
  );
}

// ─── Printing pages illustration ───────────────────────────────────────────

/** Three pages stacking — the top one slides in from above, then the next repeats. */
function PrintingPages() {
  const palette = usePalette();
  const reduce = useReducedMotion();
  const p = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    p.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 0 }),
        withDelay(300, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })),
        withDelay(600, withTiming(1, { duration: 0 })),
        withTiming(0, { duration: 0 })
      ),
      -1
    );
  }, [p, reduce]);

  const topCard = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [
      { translateY: (1 - p.value) * -40 },
      { scale: 0.92 + p.value * 0.08 },
    ],
  }));

  const page = (extraStyle?: object) => (
    <View
      style={[
        styles.page,
        { backgroundColor: palette.card, borderColor: palette.border },
        extraStyle,
      ]}
    >
      {[92, 76, 55, 76, 55, 42].map((w, i) => (
        <View
          key={i}
          style={[
            styles.pageLine,
            {
              backgroundColor: palette.foreground,
              width: `${w}%`,
              opacity: i % 2 === 0 ? 0.18 : 0.09,
            },
          ]}
        />
      ))}
      <View
        style={[styles.pageAns, { backgroundColor: palette.primary, opacity: 0.18 }]}
      />
    </View>
  );

  return (
    <View
      style={styles.deck}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {page({
        transform: [{ rotate: '-7deg' }, { translateX: -12 }],
        backgroundColor: palette.primarySoft,
      })}
      {page({ transform: [{ rotate: '5deg' }, { translateX: 10 }] })}
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, topCard]}>
        {page()}
      </Animated.View>
    </View>
  );
}

// ─── Hopping dots ───────────────────────────────────────────────────────────

function HoppingDots() {
  const palette = usePalette();
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <HopDot key={i} delay={i * 140} color={palette.foreground} />
      ))}
    </View>
  );
}

function HopDot({ delay, color }: { delay: number; color: string }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    y.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(-7, { duration: 260, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 300 })
        ),
        -1
      )
    );
  }, [delay, reduce, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  wrap: {
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 36,
  },
  deck: {
    width: 200,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  page: {
    position: 'absolute',
    width: 148,
    height: 192,
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  pageLine: { height: 7, borderRadius: 3.5 },
  pageAns: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  copy: { alignItems: 'center', gap: 14, maxWidth: 320 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', textAlign: 'center' },
  lineSlot: {
    minHeight: 48,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineInner: { alignItems: 'center' },
  line: { fontSize: 17, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 8, height: 16, alignItems: 'flex-end' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  facts: { fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
});
