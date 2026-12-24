import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeInLeft,
  interpolate,
  SlideInDown,
  SlideOutUp,
  measure,
  runOnJS,
  useAnimatedProps,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  type DerivedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { haptic } from '@/design/haptics';
import { OwlButton, OwlCard, OwlIcon, OwlText, useOwl } from '@/design/owl-kit';
import { OwlMascot } from '@/design/owl-motion';
import { owlTips, resultOwlByScore } from '@/design/owl-tips';
import { OwlFont } from '@/design/owl-tokens';
import { useEngagement } from '@/engagement/engagement-provider';
import type { MeSnapshot } from '@/engagement/engagement-store';
import { barPercent, levelUpLine, planXp, signed } from '@/engagement/xp-plan';

// The result screen's XP card (HANDOFF §6). Engagement resumes on the results
// screen (never inside the test): the award comes from the progress store,
// where student-api put the submit response's `engagement` field, tagged with
// the test. Every number is the server's; the card only animates between them.

const STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z';
const BURST: [number, number][] = [[-34, -30], [30, -34], [40, 6], [-40, 10], [0, -44], [16, 34]];
const EASE = Easing.out(Easing.cubic);

export type XpReason = { label: string; sub?: string; value: number };

/** Awards already celebrated in this app session, so reopening a result doesn't pop the same XP again. */
const celebrated = new Set<string>();

/**
 * The XP for something just submitted: first as a popup (XpCelebration: the
 * count-up, the level bar, the level change), once per award; then the card
 * stays on the result in its final state, with Replay to watch it again.
 * Nothing when engagement is off, when the store's last award isn't from
 * `source` (an auto-submit has no award to show), when it was already
 * counted, or when it's 0. The award is read once, on open, so a later award
 * can't swap it under the student. The server sends one number: one reason row.
 */
export function SubmitXp({ source, label, sub, heading }: { source: string; label: string; sub?: string; heading: string }) {
  const { enabled, lastAward } = useEngagement();
  const [award] = useState(() => (lastAward && lastAward.source === source ? lastAward : null));
  const key = award ? `${source}@${award.after.xp.total}` : '';
  const [open, setOpen] = useState(() => !!award && !celebrated.has(key));
  if (enabled === false || !award || award.duplicate || award.xpAwarded === 0) return null;
  const xp = { awarded: award.xpAwarded, before: award.before?.xp ?? null, after: award.after.xp, reasons: [{ label, sub, value: award.xpAwarded }], heading };
  return (
    <>
      <XpCard {...xp} animate={false} onReplay={() => setOpen(true)} />
      {open ? (
        <XpCelebration
          {...xp}
          onClose={() => {
            celebrated.add(key);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

/** A test just submitted: participation XP (never marks). */
export function TestXpCard({ testId, testTitle }: { testId: string; testTitle: string }) {
  return <SubmitXp source={`test:${testId}`} label="Test completed" sub={testTitle} heading="XP this test" />;
}

/** A practice test just submitted (self-assessment): XP for the questions tried. */
export function PracticeTestXpCard({ assessmentId, title }: { assessmentId: string; title: string }) {
  return <SubmitXp source={`assessment:${assessmentId}`} label="Practice test done" sub={title} heading="XP this practice test" />;
}

/**
 * The celebration popup (the skill's "celebrate modal"): over the result, a
 * transparent backdrop, "XP earned!", the XP card playing (the count-up, the
 * stars, the level bar), and "Nice!". No owl here. On a level up the title
 * becomes "Level 6!" as the card's badge rolls to the new level. A drop (rare:
 * a voided test) shows the counter rolling down. Every number is the server's.
 * Reduce Motion: the final state, and it closes by itself after a few seconds.
 */
export function XpCelebration({
  awarded,
  before,
  after,
  reasons,
  heading,
  onClose,
}: {
  awarded: number;
  before: MeSnapshot['xp'] | null;
  after: MeSnapshot['xp'];
  reasons: XpReason[];
  heading: string;
  onClose: () => void;
}) {
  const o = useOwl();
  const reduce = useReducedMotion();
  const plan = useMemo(() => planXp(before, after, awarded), [before, after, awarded]);
  const loss = awarded < 0;
  // The level-up moment comes from the card as it plays (at once with Reduce Motion).
  const [leveled, setLeveled] = useState(reduce && plan.levelUp);
  // A moment after the result lands, so the popup arrives after the screen under it ("after the interaction").
  const [ready, setReady] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduce ? 0 : 450);
    return () => clearTimeout(t);
  }, [reduce]);
  // Reduce Motion: it closes by itself (the "Nice!" button still works sooner).
  useEffect(() => {
    if (!reduce || !ready) return;
    const t = setTimeout(() => closeRef.current(), 5000);
    return () => clearTimeout(t);
  }, [reduce, ready]);

  const title = loss ? 'XP update' : leveled ? `Level ${plan.main.level}!` : 'XP earned!';
  return (
    <Modal visible={ready} transparent animationType={reduce ? 'none' : 'fade'} statusBarTranslucent onRequestClose={onClose}>
        <View style={styles.popLayer} accessibilityViewIsModal>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, styles.popScrim, { backgroundColor: o.ink }]} />
          <ScrollView contentContainerStyle={styles.popScroll} bounces={false}>
            <View style={styles.popColumn}>
              <View style={[styles.popCard, { backgroundColor: o.surface, borderColor: o.border }]}>
                <OwlText variant="cardTitle" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.popTitle}>
                  {title}
                </OwlText>
                <XpCard awarded={awarded} before={before} after={after} reasons={reasons} heading={heading} frame="bare" onLevelUp={() => setLeveled(true)} />
                <OwlButton label="Nice!" onPress={onClose} />
              </View>
            </View>
          </ScrollView>
        </View>
    </Modal>
  );
}

/**
 * The test result's owl, big and centred, by the score (owl-tips.ts
 * resultOwlByScore): under 30% sad, 30–60% the normal hello owl, over 60%
 * cheering. Sad as well when the test was ended early or its XP went down.
 * Before the score is out (the "Test submitted" screen): the normal owl.
 * It keeps its face when tapped (no cheer swap on a sad or normal owl).
 */
export function ResultOwl({ testId, justSubmitted, ended, percent, waiting }: { testId: string; justSubmitted: boolean; ended: boolean; percent: number | null; waiting: boolean }) {
  const { lastAward } = useEngagement();
  const [award] = useState(() => (justSubmitted && lastAward && lastAward.source === `test:${testId}` ? lastAward : null));
  const lost = ended || (!!award && award.xpAwarded < 0);
  const { mood, tips } =
    waiting || percent === null
      ? { mood: 'hello' as const, tips: owlTips('submitted') }
      : lost
      ? { mood: 'sad' as const, tips: owlTips('resultLoss') }
      : resultOwlByScore(percent);
  return (
    <View style={styles.resultOwl}>
      {/* A still owl: no animation or pop-in on the result page. */}
      <OwlMascot name={mood} tapMood={mood} width={RESULT_OWL_WIDTH[mood]} still tips={tips} bubbleSide="right" />
    </View>
  );
}

/** Widths that make the three owls look about the same size (their pictures differ in shape). */
const RESULT_OWL_WIDTH = { sad: 170, hello: 165, cheer: 210 } as const;

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

/** Text driven from the UI thread (a read-only input whose text is set each frame), read out as `label`. */
function LiveText({ text, label, style }: { text: DerivedValue<string>; label?: string; style: object | object[] }) {
  const props = useAnimatedProps(() => ({ text: text.value, defaultValue: text.value }) as object);
  return (
    <AnimatedInput
      editable={false}
      caretHidden
      underlineColorAndroid="transparent"
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'auto' : 'no-hide-descendants'}
      maxFontSizeMultiplier={1.3}
      animatedProps={props}
      defaultValue={text.value}
      style={[styles.liveText, style]}
    />
  );
}

/**
 * Gain: each reason slides in; a "+N XP" pill rises above the counter, six
 * gold stars burst from the coin, the counter pops and counts up (650 ms,
 * ease-out cubic), and the level bar fills from the counter's live total.
 * Level-up: the bar holds at 100% for 1.2 s, flashes, the level badge pops and
 * its number rolls to the new level, a gold "Level up!" banner springs in
 * (with a success haptic), then the new level fills.
 * Loss: the row shakes, an orange "−N XP" pill drops, the counter rolls down,
 * the bar drains in orange, then a gentle note.
 * Reduce Motion, or `animate={false}`: the final state at once.
 */
export function XpCard({
  awarded,
  before,
  after,
  reasons,
  heading = 'XP this test',
  frame = 'card',
  animate = true,
  onReplay,
  onLevelUp,
  onFinish,
}: {
  awarded: number;
  before: MeSnapshot['xp'] | null;
  after: MeSnapshot['xp'];
  reasons: XpReason[];
  /** The overline ("XP this test", "XP this session"). */
  heading?: string;
  /** 'bare': no card border or shadow (inside the celebration popup). */
  frame?: 'card' | 'bare';
  /** false: the final state, not played (the record left on the result after the popup). */
  animate?: boolean;
  /** Replay calls this instead of replaying in place (it opens the popup again). */
  onReplay?: () => void;
  /** The level-up moment, as it plays (or at once when not played). */
  onLevelUp?: () => void;
  /** The animation finished. */
  onFinish?: () => void;
}) {
  const o = useOwl();
  const motionOff = useReducedMotion();
  // Shown in its final state: Reduce Motion, or the record under a popup that already played it.
  const reduce = motionOff || !animate;
  const plan = useMemo(() => planXp(before, after, awarded), [before, after, awarded]);
  const startRange = plan.pre ?? plan.main;

  const [shown, setShown] = useState(reduce ? reasons.length : 0);
  const [shake, setShake] = useState(-1);
  const [beat, setBeat] = useState<{ n: number; text: string; neg: boolean } | null>(null);
  const [draining, setDraining] = useState(false);
  const [levelUp, setLevelUp] = useState(reduce && plan.levelUp);
  const [level, setLevel] = useState(reduce ? plan.main.level : startRange.level);
  const [done, setDone] = useState(reduce);

  const gained = useSharedValue(reduce ? awarded : 0);
  const lo = useSharedValue(reduce ? plan.main.lo : startRange.lo);
  const hi = useSharedValue(reduce ? plan.main.hi : startRange.hi);
  const pop = useSharedValue(1);
  const flash = useSharedValue(0);
  const badge = useSharedValue(1);
  // The level the bar's range belongs to (it switches when the new level starts filling), for "N XP to Lv M".
  const rangeLevel = useSharedValue(reduce ? plan.main.level : startRange.level);
  const run = useRef(0);

  const start = plan.start;
  const counterText = useDerivedValue(() => signed(gained.value));
  const totalText = useDerivedValue(() => `${Math.round(start + gained.value)} XP`);
  const nextText = useDerivedValue(() => `${Math.round(hi.value)} XP`);
  const toNextText = useDerivedValue(() => `${Math.max(0, Math.round(hi.value - (start + gained.value)))} XP to Lv ${rangeLevel.value + 1}`);

  const play = useCallback(async () => {
    const id = ++run.current;
    const alive = () => id === run.current;
    const wait = (ms: number) => new Promise<boolean>((r) => setTimeout(() => r(alive()), ms));
    const tween = (to: number, ms: number) =>
      new Promise<boolean>((r) => gained.set(withTiming(to, { duration: ms, easing: EASE }, (fin) => runOnJS(r)(!!fin)))).then((fin) => fin && alive());

    gained.set(0);
    lo.set(startRange.lo);
    hi.set(startRange.hi);
    rangeLevel.set(startRange.level);
    if (!(await wait(500))) return;

    let g = 0;
    for (let i = 0; i < reasons.length; i++) {
      const v = reasons[i].value;
      setShown(i + 1);
      setShake(v < 0 ? i : -1);
      if (!(await wait(v < 0 ? 750 : 380))) return;
      setBeat((b) => ({ n: (b?.n ?? 0) + 1, text: `${signed(v)} XP`, neg: v < 0 }));
      setDraining(v < 0);
      pop.set(withSequence(withTiming(1.3, { duration: 140 }), withTiming(1, { duration: 260 })));
      const target = g + v;
      const pre = plan.pre;
      if (pre && v > 0 && start + g < pre.to && start + target >= pre.to) {
        // Into a new level: fill the old one, hold full, flash, then the new one.
        if (!(await tween(pre.to - start, 600))) return;
        setLevelUp(true);
        flash.set(withSequence(withTiming(1, { duration: 180 }), withTiming(0, { duration: 520 })));
        badge.set(withSequence(withTiming(1.35, { duration: 200 }), withSpring(1, { damping: 8, stiffness: 180 })));
        haptic.success();
        onLevelUp?.();
        if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`Level up! ${levelUpLine(plan.main.level, before, after)}`);
        // The badge rolls to the new level at the peak of its pop; then the new level's bar fills.
        if (!(await wait(240))) return;
        setLevel(plan.main.level);
        if (!(await wait(960))) return;
        lo.set(plan.main.lo);
        hi.set(plan.main.hi);
        rangeLevel.set(plan.main.level);
        if (!(await tween(target, 500))) return;
      } else {
        if (!(await tween(target, v < 0 ? 900 : 650))) return;
        // A level-up without the old level's range (no earlier snapshot): the banner once the count lands.
        if (plan.levelUp && !plan.pre && v > 0) {
          setLevelUp(true);
          flash.set(withSequence(withTiming(1, { duration: 180 }), withTiming(0, { duration: 520 })));
          badge.set(withSequence(withTiming(1.35, { duration: 200 }), withSpring(1, { damping: 8, stiffness: 180 })));
          haptic.success();
          onLevelUp?.();
        }
      }
      g = target;
      if (!(await wait(450))) return;
      setDraining(false);
    }
    setDone(true);
    onFinish?.();
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${signed(awarded)} XP. ${heading}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarded, badge, flash, gained, hi, lo, plan, pop, reasons, start, startRange, heading, rangeLevel]);

  /** Replay: back to the opening state, then play again. */
  const replay = () => {
    setShown(0);
    setShake(-1);
    setBeat(null);
    setDraining(false);
    setLevelUp(false);
    setLevel(startRange.level);
    setDone(false);
    void play();
  };

  // Plays once, as soon as the card is on screen (it can open below the fold, e.g. under the
  // practice result's score); watched on the UI thread, every frame until it's seen. Replay plays it again.
  const cardRef = useAnimatedRef<Animated.View>();
  const { height: screenHeight } = useWindowDimensions();
  const seen = useSharedValue(false);
  const [inView, setInView] = useState(false);
  const watcher = useFrameCallback(() => {
    'worklet';
    if (seen.value) return;
    const box = measure(cardRef);
    if (box === null) return;
    if (box.pageY < screenHeight - 96 && box.pageY + box.height > 0) {
      seen.value = true;
      runOnJS(setInView)(true);
    }
  }, !reduce);
  useEffect(() => {
    if (!inView) return;
    watcher.setActive(false);
    void play();
    // Plays once, when it comes into view; Replay plays it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);
  useEffect(() => {
    const r = run;
    return () => {
      r.current++;
    };
  }, []);
  // Shown in its final state with a level up: the moment has already happened; say so once.
  useEffect(() => {
    if (reduce && plan.levelUp) onLevelUp?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counterStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const barStyle = useAnimatedStyle(() => ({ width: `${barPercent(start + gained.value, { lo: lo.value, hi: hi.value })}%` }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.6 }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge.value }, { rotate: `${interpolate(badge.value, [1, 1.35], [0, -8])}deg` }] }));

  const loss = awarded < 0;
  const summary = `${heading}: ${signed(awarded)}. Level ${plan.main.level}, ${after.toNext} XP to level ${plan.main.level + 1}.`;
  const Frame = frame === 'bare' ? BareFrame : OwlCard;

  return (
    <Animated.View ref={cardRef} collapsable={false}>
    <Frame style={styles.card}>
      <View accessible accessibilityLabel={summary} style={styles.head}>
        <View style={styles.flex}>
          <OwlText variant="overline" muted>
            {heading}
          </OwlText>
          <OwlText variant="meta" muted style={styles.headSub}>
            For effort, not just marks
          </OwlText>
        </View>
        <View style={styles.counterWrap}>
          <View style={[styles.coin, { backgroundColor: o.gold }]}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={o.onGold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <Path d={STAR} />
            </Svg>
            {beat && !beat.neg && !reduce ? BURST.map(([dx, dy], i) => <BurstStar key={`${beat.n}-${i}`} dx={dx} dy={dy} color={o.star} />) : null}
          </View>
          <Animated.View style={counterStyle}>
            <LiveText text={counterText} style={[styles.counter, { color: loss ? o.orangeInk : o.goldInk }]} />
          </Animated.View>
          {beat && !reduce ? <FloatPill key={beat.n} text={beat.text} neg={beat.neg} colors={o} /> : null}
        </View>
      </View>

      <View>
        {reasons.slice(0, shown).map((r, i) => (
          <ReasonRow key={i} reason={r} shake={shake === i} reduce={reduce} colors={o} />
        ))}
      </View>

      <View style={[styles.levelBox, { backgroundColor: o.surface2 }]}>
        <View style={styles.levelTop}>
          <Animated.View accessible accessibilityLabel={`Level ${level}`} style={[styles.levelBadge, { backgroundColor: o.primary }, badgeStyle]}>
            <OwlIcon name={{ ios: 'star.fill', android: 'star' }} size={13} color={o.onPrimary} />
            <RollingLevel level={level} first={reduce ? plan.main.level : startRange.level} reduce={reduce} color={o.onPrimary} />
          </Animated.View>
          <LiveText text={toNextText} style={[styles.small, { color: o.muted }]} />
        </View>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Level progress" accessibilityValue={{ min: 0, max: 100, now: Math.round(after.progress * 100) }} style={[styles.track, { backgroundColor: o.track }]}>
          <Animated.View style={[styles.fill, { backgroundColor: draining ? o.orange : o.gold }, barStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.flash, flashStyle]} />
          </Animated.View>
        </View>
        <View style={styles.levelFoot}>
          <LiveText text={totalText} style={[styles.small, styles.smallBold, { color: o.muted }]} />
          <LiveText text={nextText} style={[styles.small, styles.smallBold, { color: o.muted }]} />
        </View>
      </View>

      {levelUp ? (
        <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(12)} accessibilityRole="alert" style={[styles.levelUp, { backgroundColor: o.gold }]}>
          <OwlIcon name={{ ios: 'trophy', android: 'emoji_events' }} size={20} color={o.onGold} />
          <View style={styles.flex}>
            <OwlText variant="cardTitle" color={o.onGold} style={styles.levelUpTitle}>
              Level up!
            </OwlText>
            <OwlText variant="chip" color={o.onGold}>
              {levelUpLine(plan.main.level, before, after)}
            </OwlText>
          </View>
        </Animated.View>
      ) : null}

      {done && loss ? (
        <OwlText variant="meta" muted style={styles.note}>
          XP dipped a little this time. Every test and practice session earns it back.
        </OwlText>
      ) : null}

      {(done && !reduce) || onReplay ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Replay the XP animation" onPress={onReplay ?? replay} hitSlop={8} style={({ pressed }) => [styles.replay, pressed && styles.pressed]}>
          <OwlIcon name={{ ios: 'arrow.counterclockwise', android: 'replay' }} size={14} color={o.slateInk} />
          <OwlText variant="chip" color={o.slateInk} style={styles.replayText}>
            Replay
          </OwlText>
        </Pressable>
      ) : null}
    </Frame>
    </Animated.View>
  );
}

/** The card's content without its frame (inside the celebration popup, which is the card). */
function BareFrame({ style, children }: { style?: object; children: React.ReactNode }) {
  return <View style={style}>{children}</View>;
}

/**
 * "Lv 5" in the level badge. When the level changes (a level up), the old
 * number slides up and out as the new one slides up from below, like a
 * counter rolling over. The first number just shows; Reduce Motion: no roll.
 */
function RollingLevel({ level, first, reduce, color }: { level: number; first: number; reduce: boolean; color: string }) {
  const changed = level !== first;
  return (
    <View style={styles.rollWindow}>
      <Animated.View key={level} entering={changed && !reduce ? SlideInDown.duration(280) : undefined} exiting={reduce ? undefined : SlideOutUp.duration(220)}>
        <OwlText variant="chip" color={color} style={styles.levelBadgeText}>
          Lv {level}
        </OwlText>
      </Animated.View>
    </View>
  );
}

function ReasonRow({ reason, shake, reduce, colors: o }: { reason: XpReason; shake: boolean; reduce: boolean; colors: ReturnType<typeof useOwl> }) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (shake && !reduce) x.set(withSequence(...[-6, 6, -5, 5, -3, 0].map((v) => withTiming(v, { duration: 70 }))));
  }, [shake, reduce, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const gain = reason.value >= 0;
  const [bg, fg] = gain ? [o.greenSoft, o.greenInk] : [o.orangeSoft, o.orangeInk];
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInLeft.duration(400)}
      accessible
      accessibilityLabel={`${reason.label}${reason.sub ? `, ${reason.sub}` : ''}: ${signed(reason.value)} XP`}
      style={[styles.reason, { borderTopColor: o.border }, style]}
    >
      <View style={[styles.reasonTile, { backgroundColor: bg }]}>
        <OwlText variant="sectionTitle" color={fg} style={styles.reasonSign}>
          {gain ? '+' : '−'}
        </OwlText>
      </View>
      <View style={styles.flex}>
        <OwlText variant="bodyStrong" numberOfLines={1}>
          {reason.label}
        </OwlText>
        {reason.sub ? (
          <OwlText variant="chip" muted numberOfLines={1} style={styles.reasonSub}>
            {reason.sub}
          </OwlText>
        ) : null}
      </View>
      <View style={[styles.reasonValue, { backgroundColor: bg }]}>
        <OwlText variant="chip" color={fg} style={styles.reasonValueText}>
          {signed(reason.value)} XP
        </OwlText>
      </View>
    </Animated.View>
  );
}

/** "+80 XP" rising and fading above the counter (or "−30 XP" dropping, in orange). */
function FloatPill({ text, neg, colors: o }: { text: string; neg: boolean; colors: ReturnType<typeof useOwl> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }));
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.15, 0.7, 1], [0, 1, 1, 0]),
    transform: [{ translateY: (neg ? 22 : -22) * p.value }],
  }));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.float, { backgroundColor: neg ? o.orangeSoft : o.goldSoft }, style]}>
      <OwlText variant="chip" color={neg ? o.orangeInk : o.goldInk} style={styles.floatText}>
        {text}
      </OwlText>
    </Animated.View>
  );
}

/** One of six gold stars bursting from the coin. */
function BurstStar({ dx, dy, color }: { dx: number; dy: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.25, 1], [0, 1, 0]),
    transform: [{ translateX: dx * p.value }, { translateY: dy * p.value }, { scale: 0.3 + 0.7 * p.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.burst, style]}>
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Path d={STAR} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  resultOwl: { alignItems: 'center', paddingTop: 4 },
  // The celebration popup
  popLayer: { flex: 1 },
  popScrim: { opacity: 0.55 },
  popScroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  popColumn: { width: '100%', maxWidth: 400, alignSelf: 'center', alignItems: 'center' },
  popOwl: { marginBottom: -34, zIndex: 2 },
  popCard: { width: '100%', borderWidth: 1.5, borderRadius: 28, paddingTop: 22, paddingHorizontal: 18, paddingBottom: 18, gap: 12, boxShadow: '0px 20px 50px 0px rgba(0,0,0,0.35)' },
  popTitle: { textAlign: 'center', fontSize: 24, lineHeight: 29 },
  // The level badge's rolling number: a window one line tall.
  rollWindow: { height: 17, overflow: 'hidden', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  card: { position: 'relative', gap: 0 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headSub: { marginTop: 2 },
  counterWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coin: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  burst: { position: 'absolute', left: 11, top: 11, width: 12, height: 12 },
  liveText: { padding: 0, margin: 0 },
  counter: { minWidth: 76, textAlign: 'right', fontFamily: OwlFont.heading.bold, fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] },
  float: { position: 'absolute', right: 0, top: -14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  floatText: { fontSize: 14, lineHeight: 18 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, marginTop: 8 },
  reasonTile: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  reasonSign: { fontFamily: OwlFont.body.heavy, fontSize: 18, lineHeight: 22 },
  reasonSub: { fontFamily: OwlFont.body.regular, marginTop: 1 },
  reasonValue: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  reasonValueText: { fontSize: 13, lineHeight: 17 },
  levelBox: { marginTop: 10, padding: 12, borderRadius: 16 },
  levelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  levelBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999 },
  levelBadgeText: { fontSize: 13, lineHeight: 17 },
  small: { fontFamily: OwlFont.body.heavy, fontSize: 12, lineHeight: 16 },
  smallBold: { fontFamily: OwlFont.body.bold },
  track: { marginTop: 10, height: 12, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999, overflow: 'hidden' },
  flash: { backgroundColor: '#FFFFFF' },
  levelFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  levelUp: { marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  levelUpTitle: { fontSize: 18, lineHeight: 22 },
  note: { marginTop: 12, marginHorizontal: 2, lineHeight: 19 },
  replay: { marginTop: 10, minHeight: 36, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  replayText: { fontSize: 13, lineHeight: 17 },
});
