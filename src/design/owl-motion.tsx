import React, { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Pattern, Rect, Stop } from 'react-native-svg';
import { haptic } from '@/design/haptics';
import { OwlImage, type OwlArtName } from '@/design/owl-art';
import { owlText, softShadow, type OwlColors } from '@/design/owl-tokens';
import { owlAppPalette } from '@/design/palette';
import { useIsDark, usePlainLook } from '@/design/scope';

/** The owl colours (read here directly: owl-kit imports this file, so this file doesn't import owl-kit). */
const useOwl = (): OwlColors => owlAppPalette(useIsDark()).owl;

// The owl look's motion (HANDOFF §5), all on react-native-reanimated. Every
// piece honours Reduce Motion: stills, final states, no movement.
//   OwlMascot  — a screen's owl: pops in on open, hops and shows a tip on tap.
//   PageTurn   — the exam's page turn between questions.
//   usePickPop — the answer letter's pop when it's picked.
// In the test module only user-triggered motion plays (page turn, pick pop,
// the owl's tap hop); owls there are stills and don't pop in.

// ─── Still owls (the test module) ──────────────────────────────────────────

const StillContext = createContext(false);

/**
 * Everything inside shows still owls: no animated WebP, no pop-in, no idle
 * float (HANDOFF §1, the test module). The tap hop still plays, since the
 * student asked for it.
 */
export function StillOwls({ children }: PropsWithChildren) {
  return <OwlMotionScope still>{children}</OwlMotionScope>;
}

/**
 * Sets whether the owls inside are stills: `still` for the test module
 * (StillOwls); `still={false}` lets a celebration's owl move even when it
 * opens over a still-owl screen (the end of a practice session).
 */
export function OwlMotionScope({ still, children }: PropsWithChildren<{ still: boolean }>) {
  return <StillContext.Provider value={still}>{children}</StillContext.Provider>;
}

// ─── Owl mascot ────────────────────────────────────────────────────────────

/** HANDOFF: the owl shows the cheer owl for 1.3 s after a tap; the bubble stays 2.6 s. */
const CHEER_MS = 1300;
const BUBBLE_MS = 2600;
const POP_EASE = Easing.bezier(0.3, 1.5, 0.5, 1);
const HOP_EASE = Easing.bezier(0.3, 1.4, 0.5, 1);

/**
 * A screen's owl. On open it pops in (scale 0.5 → 1.07 → 1, rising 24, 0.8 s).
 * With `tips`, it's a button ("Tap the owl for a tip"): a tap makes it hop
 * (squash, jump 24 with a 7° tilt that alternates, settle; 0.7 s), swaps to
 * the cheer owl for 1.3 s, and shows the next tip in a speech bubble for
 * 2.6 s. The tips cycle. `still` (test module): still images, no pop-in; the
 * tap hop still plays, since the student asked for it.
 */
export function OwlMascot({
  name,
  width,
  tips,
  still: stillProp = false,
  tapMood,
  float = false,
  bubbleSide = 'left',
  style,
}: {
  name: OwlArtName;
  width: number;
  tips?: readonly string[];
  still?: boolean;
  /** The owl shown for a moment after a tap: the cheering owl, except a sad owl stays sad. */
  tapMood?: OwlArtName;
  /** A gentle idle float (up 6 and back, 3.4 s), for art without an animated file (the login hero). */
  float?: boolean;
  /** Where the tip bubble opens: left of the owl (header owls) or right of it (centred owls). */
  bubbleSide?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const o = useOwl();
  const stillScope = useContext(StillContext);
  const plain = usePlainLook();
  const still = stillProp || stillScope;
  const pop = useSharedValue(still || reduce ? 1 : 0);
  const drift = useSharedValue(0);
  const hop = useSharedValue(0);
  const [taps, setTaps] = useState(0);
  const [cheer, setCheer] = useState(false);
  const [bubble, setBubble] = useState<string | null>(null);
  const timers = useRef<{ cheer?: ReturnType<typeof setTimeout>; bubble?: ReturnType<typeof setTimeout> }>({});

  useEffect(() => {
    if (!still && !reduce) pop.set(withTiming(1, { duration: 800, easing: POP_EASE }));
  }, [still, reduce, pop]);
  useEffect(() => {
    if (!float || still || reduce) {
      drift.set(0);
      return;
    }
    const half = { duration: 1700, easing: Easing.inOut(Easing.sin) };
    drift.set(withRepeat(withSequence(withTiming(-6, half), withTiming(0, half)), -1));
  }, [float, still, reduce, drift]);
  useEffect(() => {
    const t = timers.current;
    return () => {
      clearTimeout(t.cheer);
      clearTimeout(t.bubble);
    };
  }, []);

  const tilt = taps % 2 ? -7 : 7;
  const popStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pop.value, [0, 0.4], [0, 1], 'clamp'),
    transform: [{ translateY: (1 - pop.value) * 24 }, { scale: 0.5 + 0.5 * pop.value }],
  }));
  const hopStyle = useAnimatedStyle(() => {
    const h = hop.value;
    return {
      transform: [
        { translateY: drift.value + interpolate(h, [0, 0.18, 0.45, 0.72, 1], [0, 0, -24, 0, 0]) },
        { rotate: `${interpolate(h, [0, 0.18, 0.45, 0.72, 1], [0, 0, tilt, 0, 0])}deg` },
        { scaleX: interpolate(h, [0, 0.18, 0.45, 0.72, 1], [1, 1.14, 0.94, 1.07, 1]) },
        { scaleY: interpolate(h, [0, 0.18, 0.45, 0.72, 1], [1, 0.84, 1.08, 0.93, 1]) },
      ],
    };
  });

  const poke = () => {
    if (!tips?.length) return;
    const n = taps + 1;
    setTaps(n);
    haptic.select();
    if (!reduce) {
      hop.set(0);
      hop.set(withTiming(1, { duration: 700, easing: HOP_EASE }));
    }
    const tip = tips[(n - 1) % tips.length];
    setCheer(name !== 'hero' && (tapMood ?? (name === 'sad' ? 'sad' : 'cheer')) !== name);
    setBubble(tip);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(tip);
    clearTimeout(timers.current.cheer);
    clearTimeout(timers.current.bubble);
    timers.current.cheer = setTimeout(() => setCheer(false), CHEER_MS);
    timers.current.bubble = setTimeout(() => setBubble(null), BUBBLE_MS);
  };

  // Teacher and tuition (plain mode): no owl at all.
  if (plain) return null;
  const image = (
    <Animated.View style={[styles.hopOrigin, hopStyle]}>
      <OwlImage name={cheer ? tapMood ?? 'cheer' : name} width={width} still={still} />
    </Animated.View>
  );
  return (
    <Animated.View style={[styles.mascot, popStyle, style]}>
      {bubble ? <TipBubble key={taps} text={bubble} reduce={reduce} colors={o} side={bubbleSide} /> : null}
      {tips?.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Tap the owl for a tip" onPress={poke} hitSlop={6}>
          {image}
        </Pressable>
      ) : (
        image
      )}
    </Animated.View>
  );
}

/** The tip: a speech bubble (surface, beige border, radius 16 with the corner nearest the owl at 4) that pops from that corner. */
function TipBubble({ text, reduce, colors: o, side }: { text: string; reduce: boolean; colors: OwlColors; side: 'left' | 'right' }) {
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) p.set(withTiming(1, { duration: 350, easing: POP_EASE }));
  }, [reduce, p]);
  const style = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.5], [0, 1], 'clamp'), transform: [{ scale: 0.4 + 0.6 * p.value }] }));
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[styles.bubble, side === 'right' && styles.bubbleRight, { backgroundColor: o.surface, borderColor: o.border }, softShadow(), style]}>
      <Text maxFontSizeMultiplier={1.4} style={[owlText.chip, styles.bubbleText, { color: o.ink }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

// ─── Answer pick pop ───────────────────────────────────────────────────────

/**
 * The letter bubble's pop when an option becomes the picked one: scale 0.6 →
 * 1.25 → 1 in 0.35 s. Only on the change to picked while `live` (never when a
 * question first shows an earlier answer, never in review, never with Reduce Motion).
 * `question` identifies the question shown: when it changes, the new question's
 * saved answer is taken as it is, without a pop.
 */
export function usePickPop(picked: boolean, live: boolean, question: string) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  const was = useRef({ picked, question });
  useEffect(() => {
    const sameQuestion = was.current.question === question;
    if (picked && sameQuestion && !was.current.picked && live && !reduce) {
      s.set(withSequence(withTiming(0.6, { duration: 0 }), withTiming(1.25, { duration: 210, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 140, easing: Easing.inOut(Easing.quad) })));
    }
    was.current = { picked, question };
  }, [picked, live, reduce, s, question]);
  return useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
}

// ─── Page turn ─────────────────────────────────────────────────────────────

/** HANDOFF §5: 0.9 s, ease (0.45, 0.05, 0.35, 1), perspective 1400, around the left edge. */
export const PAGE_TURN_MS = 900;
/** The owl's ride: 0.95 s on the same curve (HANDOFF owlTurn). */
const RIDE_MS = 950;

// The reference's CSS timing functions, as plain functions the UI thread can call.
/** cubic-bezier(0.45, 0.05, 0.35, 1): the page and the owl. */
const TURN_CURVE = Easing.bezierFn(0.45, 0.05, 0.35, 1);
/** ease-in-out: the shade. */
const EASE_IN_OUT = Easing.bezierFn(0.42, 0, 0.58, 1);
/** ease-out: the new page settling in beneath (underReveal). */
const EASE_OUT = Easing.bezierFn(0, 0, 0.58, 1);
/** ease-in: the old page dimming under the one swinging back (underDim). */
const EASE_IN = Easing.bezierFn(0.42, 0, 1, 1);

/**
 * A CSS @keyframes track: `t` runs 0 → 1 at a constant rate and each segment
 * between two stops is eased on its own, as a CSS animation-timing-function
 * is (easing the whole clock and then cutting it into linear pieces makes the
 * speed jump at every stop).
 */
function keyframe(t: number, stops: readonly number[], values: readonly number[], curve: (x: number) => number) {
  'worklet';
  if (t <= stops[0]) return values[0];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i]) {
      const span = stops[i] - stops[i - 1];
      const local = span > 0 ? (t - stops[i - 1]) / span : 1;
      return values[i - 1] + (values[i] - values[i - 1]) * curve(local);
    }
  }
  return values[values.length - 1];
}

export type PageTurnSpec = {
  /** Changes for every turn (restarts the animation). */
  id: number;
  /** 1: Next (the old page turns away); −1: Previous (the earlier page turns back over). */
  dir: 1 | -1;
  /** A still copy of the page being left. */
  from: ReactNode;
  /** A still copy of the page being opened. */
  to: ReactNode;
  /**
   * How far the page was scrolled when the turn began: the copy of the page
   * being left is shifted by it, so the turning sheet shows exactly what was
   * on screen (the screen scrolls the new page to its top as the turn starts).
   */
  fromOffset?: number;
};

/**
 * Something that rides the page edge while it turns (the question card's
 * reading owl): `node` drawn at `at` (its place on the page), then moved along
 * HANDOFF's owlTurn path: down to the corner, across to the left with the
 * edge, gone, then popping back in its place. Previous runs it backwards.
 */
export type PageRider = { node: ReactNode; at: { top: number; right: number } };

// The reference path (owlTurnNext / owlTurnPrev): [progress, x, y, rotate, scale, opacity]; x is for a 358-wide page.
type Frame = [number, number, number, number, number, number];
const RIDE_NEXT: Frame[] = [
  [0, 0, 0, 0, 1, 1],
  [0.14, 4, 48, 10, 1, 1],
  [0.24, 4, 48, 15, 1.05, 1],
  [0.7, -230, 12, -16, 0.92, 1],
  [0.84, -290, -28, -24, 0.86, 1],
  [0.89, -300, -40, -24, 0.8, 0],
  [0.9, 0, -24, 0, 0.5, 0],
  [1, 0, 0, 0, 1, 1],
];
const RIDE_PREV: Frame[] = [
  [0, 0, 0, 0, 1, 1],
  [0.09, 0, -24, 0, 0.5, 0],
  [0.1, -300, -40, -24, 0.8, 0],
  [0.18, -290, -28, -24, 0.86, 1],
  [0.3, -230, 12, -16, 0.92, 1],
  [0.76, 4, 48, 15, 1.05, 1],
  [0.88, 4, 48, 8, 1, 1],
  [1, 0, 0, 0, 1, 1],
];
const channels = (frames: Frame[]) => ({
  stops: frames.map((f) => f[0]),
  x: frames.map((f) => f[1]),
  y: frames.map((f) => f[2]),
  r: frames.map((f) => f[3]),
  s: frames.map((f) => f[4]),
  o: frames.map((f) => f[5]),
});
const RIDE = { next: channels(RIDE_NEXT), prev: channels(RIDE_PREV) };

// HANDOFF's keyframes, per direction: the page's angle (pageTurnNext / pageTurnPrev),
// the shade (shadeIn / shadeOut), and the page underneath (underReveal / underDim).
const ANGLE = {
  next: { stops: [0, 0.22, 1], values: [0, -7, -180] },
  prev: { stops: [0, 0.78, 1], values: [-180, -7, 0] },
};
const SHADE = {
  next: { stops: [0, 0.55, 1], values: [0, 1, 1] },
  prev: { stops: [0, 0.45, 1], values: [1, 1, 0] },
};
const REVEAL = { opacity: { stops: [0, 0.6, 1], values: [0.45, 0.9, 1] }, scale: { stops: [0, 1], values: [0.985, 1] } };
const DIM = { opacity: { stops: [0, 1], values: [1, 0.5] }, scale: { stops: [0, 1], values: [1, 0.985] } };

/** The turning sheet: 6 beyond the page on every side, radius 26 (the reference's backing panel). */
const LEAF_BLEED = 6;
const LEAF_RADIUS = 26;
/**
 * Room around the sheet for its drop shadow (10/12 offset, 30 blur). The
 * shadow is drawn inside the sheet's own rasterised layer, so it is painted
 * once and then turns with the sheet at no cost per frame.
 */
const SHADOW_PAD = 48;

/** Layers that only move (rotate, fade, scale) during the turn: drawn once into a texture, then the GPU moves the bitmap. */
const RASTER = { renderToHardwareTextureAndroid: true, shouldRasterizeIOS: true } as const;

/**
 * Wraps the live page (children). While `turn` is set:
 *   Next     — a still copy of the old page, on a rounded paper sheet with a
 *              soft shadow, rotates 0 → −180° around its left edge (a 7° lift
 *              first), darkening as it goes, its lined back showing past 90°;
 *              the new page settles in beneath (opacity 0.45 → 1, scale 0.985 → 1).
 *   Previous — the reverse: the earlier page swings back −180 → 0° over a
 *              still copy of the old one, which dims (1 → 0.5, scale → 0.985).
 * Taps are swallowed until it ends; `onEnd` runs when it does. The copies are
 * hidden from screen readers (the live page underneath is the real one).
 *
 * Smoothness:
 * - nothing is mounted, laid out or re-rendered while it moves: the turn starts
 *   two frames after the copies mount, and the live page is held as it was when
 *   the turn began (a screen re-render mid-turn, e.g. the exam clock's tick,
 *   doesn't touch it);
 * - every moving layer is rasterised and only its transform or opacity changes
 *   per frame (the shade is a sibling of the sheet, not a child; the sheet's
 *   shadow is inside its texture);
 * - the clocks are linear and each keyframe segment is eased like CSS;
 * - the rider stays mounted between turns, so its image is never reloaded.
 */
export function PageTurn({
  turn,
  onEnd,
  rider,
  fill = true,
  children,
}: {
  turn: PageTurnSpec | null;
  onEnd: () => void;
  rider?: PageRider | null;
  /** true: fills its parent (around a scroll view); false: as tall as its content (inside scrolling content). */
  fill?: boolean;
  children: ReactNode;
}) {
  const o = useOwl();
  // Linear clocks, 0 → 1; the easing is applied per keyframe segment in the styles below.
  const p = useSharedValue(0);
  const q = useSharedValue(0);
  // The page's width, for the rider's sideways travel. A shared value: measuring never re-renders.
  const width = useSharedValue(358);
  // Only plain values go into the worklets below (never `turn`: it holds React elements).
  const dir = turn?.dir ?? 1;
  const turning = turn !== null;
  const fromOffset = turn?.fromOffset ?? 0;
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  const finish = () => onEndRef.current();

  // The live page as it was when this turn began: while it turns, a re-render of
  // the screen (the exam clock ticks every second) reuses the same element, so
  // React skips it and the page's texture is never redrawn mid-turn.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const heldPage = useMemo(() => children, [turn?.id]);
  const page = turning ? heldPage : children;

  useEffect(() => {
    if (!turn) {
      // The overlay is gone: back to the start, ready for the next turn (so its first frame isn't the end of this one).
      p.set(0);
      q.set(0);
      return;
    }
    // Two frames after the copies mount (and their layers are drawn), so nothing is being created while it moves.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        p.set(withTiming(1, { duration: PAGE_TURN_MS, easing: Easing.linear }));
        // Ends with the owl's ride (50 ms after the page), so the owl lands back in its place before the overlay goes.
        q.set(withTiming(1, { duration: RIDE_MS, easing: Easing.linear }, (done) => done && runOnJS(finish)()));
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn?.id]);

  const angleTrack = dir === 1 ? ANGLE.next : ANGLE.prev;
  const shadeTrack = dir === 1 ? SHADE.next : SHADE.prev;
  const angle = () => {
    'worklet';
    return keyframe(p.value, angleTrack.stops, angleTrack.values, TURN_CURVE);
  };
  const rotate = () => {
    'worklet';
    return [{ perspective: 1400 }, { rotateY: `${angle()}deg` }];
  };
  // Next: the new page settles in beneath. (Previous: it's hidden under the old copy, which dims instead.)
  const live = useAnimatedStyle(() => {
    if (!turning || dir !== 1) return { opacity: 1, transform: [{ scale: 1 }] };
    return {
      opacity: keyframe(p.value, REVEAL.opacity.stops, REVEAL.opacity.values, EASE_OUT),
      transform: [{ scale: keyframe(p.value, REVEAL.scale.stops, REVEAL.scale.values, EASE_OUT) }],
    };
  });
  const under = useAnimatedStyle(() => ({
    opacity: keyframe(p.value, DIM.opacity.stops, DIM.opacity.values, EASE_IN),
    transform: [{ scale: keyframe(p.value, DIM.scale.stops, DIM.scale.values, EASE_IN) }],
  }));
  // The front shows until the sheet is edge-on; past 90° its lined back does.
  const front = useAnimatedStyle(() => ({ transform: rotate(), opacity: angle() > -90 ? 1 : 0 }));
  const back = useAnimatedStyle(() => ({ transform: rotate(), opacity: angle() > -90 ? 0 : 1 }));
  const shade = useAnimatedStyle(() => ({
    transform: rotate(),
    opacity: angle() > -90 ? keyframe(p.value, shadeTrack.stops, shadeTrack.values, EASE_IN_OUT) : 0,
  }));
  const path = dir === 1 ? RIDE.next : RIDE.prev;
  const riderStyle = useAnimatedStyle(() => {
    const t = q.value;
    const k = width.value / 358;
    return {
      opacity: turning ? keyframe(t, path.stops, path.o, TURN_CURVE) : 0,
      transform: [
        { translateX: keyframe(t, path.stops, path.x, TURN_CURVE) * k },
        { translateY: keyframe(t, path.stops, path.y, TURN_CURVE) },
        { rotate: `${keyframe(t, path.stops, path.r, TURN_CURVE)}deg` },
        { scale: keyframe(t, path.stops, path.s, TURN_CURVE) },
      ],
    };
  });

  /** The page being left, shifted to show what was on screen. */
  const leaving = (node: ReactNode) => (fromOffset ? <View style={{ transform: [{ translateY: -fromOffset }] }}>{node}</View> : node);

  return (
    <View style={fill ? styles.flex : null} onLayout={(e: LayoutChangeEvent) => width.set(e.nativeEvent.layout.width)}>
      <Animated.View {...(turning ? RASTER : null)} style={[fill && styles.flex, live]}>
        {page}
      </Animated.View>
      {turn ? (
        // Swallows every touch on the page while it turns. Not clipped: the sheet's near edge grows as it swings
        // towards you (the scroll view clips at its own edges).
        <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {dir === -1 ? (
            <Animated.View {...RASTER} style={[StyleSheet.absoluteFill, styles.underPage, { backgroundColor: o.bg }, under]}>
              {leaving(turn.from)}
            </Animated.View>
          ) : null}
          {/* The sheet's front: the page on rounded paper, its shadow inside the same texture. */}
          <Animated.View {...RASTER} pointerEvents="none" style={[styles.leafWrap, front]}>
            <View style={[styles.leafShadow, styles.frontShadow, { backgroundColor: o.bg }]} />
            <View style={[styles.leafFace, { backgroundColor: o.bg }]}>{dir === 1 ? leaving(turn.from) : turn.to}</View>
          </Animated.View>
          {/* Its shade: a sibling, so fading it never redraws the sheet. */}
          <Animated.View {...RASTER} pointerEvents="none" style={[styles.leafShade, shade]}>
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="pageShade" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0.35" stopColor="#000000" stopOpacity={0} />
                  <Stop offset="1" stopColor="#000000" stopOpacity={0.3} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#pageShade)" />
            </Svg>
          </Animated.View>
          {/* The sheet's back: lined paper, its shadow on the other side. */}
          <Animated.View {...RASTER} pointerEvents="none" style={[styles.leafWrap, back]}>
            <View style={[styles.leafShadow, styles.backShadow, { backgroundColor: o.surface2 }]} />
            <View style={[styles.leafFace, styles.leafBack, { backgroundColor: o.surface2, borderColor: o.border }]}>
              <PaperLines color={o.border} />
            </View>
          </Animated.View>
        </View>
      ) : null}
      {rider ? (
        // Always mounted (its image stays decoded); seen only while a page turns.
        <Animated.View {...RASTER} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.rider, { top: rider.at.top, right: rider.at.right }, riderStyle]}>
          {rider.node}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The page's back: ruled lines every 31 points, one SVG pattern (not a view per line). */
function PaperLines({ color }: { color: string }) {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="paperLines" x="0" y="0" width="8" height="31" patternUnits="userSpaceOnUse">
          <Rect x="0" y="30" width="8" height="1" fill={color} />
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#paperLines)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mascot: { position: 'relative', transformOrigin: '50% 100%' },
  hopOrigin: { transformOrigin: '50% 100%' },
  bubble: {
    position: 'absolute',
    right: '78%',
    top: -4,
    zIndex: 2,
    maxWidth: 170,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 4,
    transformOrigin: '100% 100%',
  },
  bubbleText: { fontSize: 13, lineHeight: 17 },
  // Centred owls: the bubble opens to the right, its corner nearest the owl (bottom-left) at 4.
  // `right: 'auto'` really clears the left-side bubble's `right` (undefined doesn't, and with both edges set
  // the bubble was squeezed to nothing); it starts past the owl's middle so it stays on screen, and is never narrower than 130.
  bubbleRight: { right: 'auto', left: '55%', top: 0, minWidth: 130, borderBottomLeftRadius: 4, borderBottomRightRadius: 16, transformOrigin: '0% 100%' },
  // HANDOFF: the owl turns about 50% / 80% of its box.
  rider: { position: 'absolute', transformOrigin: '50% 80%' },
  underPage: { overflow: 'hidden' },
  // The sheet's layer: the sheet (6 beyond the page) plus room for its shadow; it turns about the sheet's left edge.
  leafWrap: {
    position: 'absolute',
    left: -(LEAF_BLEED + SHADOW_PAD),
    right: -(LEAF_BLEED + SHADOW_PAD),
    top: -(LEAF_BLEED + SHADOW_PAD),
    bottom: -(LEAF_BLEED + SHADOW_PAD),
    padding: SHADOW_PAD,
    transformOrigin: `${SHADOW_PAD}px 50%`,
  },
  leafShadow: { position: 'absolute', left: SHADOW_PAD, right: SHADOW_PAD, top: SHADOW_PAD, bottom: SHADOW_PAD, borderRadius: LEAF_RADIUS },
  frontShadow: { boxShadow: '10px 12px 30px 0px rgba(0,0,0,0.22)' },
  backShadow: { boxShadow: '-10px 12px 30px 0px rgba(0,0,0,0.22)' },
  // The face: the page copy inset by the bleed, so it lines up with the live page beneath.
  leafFace: { flex: 1, borderRadius: LEAF_RADIUS, overflow: 'hidden', padding: LEAF_BLEED },
  leafBack: { borderWidth: 1.5, padding: 0 },
  leafShade: {
    position: 'absolute',
    left: -LEAF_BLEED,
    right: -LEAF_BLEED,
    top: -LEAF_BLEED,
    bottom: -LEAF_BLEED,
    borderRadius: LEAF_RADIUS,
    overflow: 'hidden',
    transformOrigin: 'left center',
  },
});
