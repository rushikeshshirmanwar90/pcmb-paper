import React, { useEffect, type PropsWithChildren, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { SymbolView } from 'expo-symbols';
import { StatusBar } from 'expo-status-bar';
import type { IconName } from '@/components/kit';
import { haptic as hx } from '@/design/haptics';
import { useFill } from '@/design/neo-kit';
import { OwlImage, type OwlArtName } from '@/design/owl-art';
import { OwlMascot } from '@/design/owl-motion';
import { owlTips } from '@/design/owl-tips';
import { Owl, OwlFont, owlText, softShadow, type OwlColors } from '@/design/owl-tokens';
import { owlAppPalette, type OwlPalette } from '@/design/palette';
import { useIsDark, usePlainLook } from '@/design/scope';
import { STATUS, statusWord, type StatusKind } from '@/design/status';
import { chipsFor, subjectsLabel, subjectsOf } from '@/shared/subjects';

// The Owl look (design/owl-handoff, HANDOFF §3): cream page, white cards with
// a 1.5px warm-beige border and a soft warm shadow, pill buttons and chips,
// navy for the one main action, gold for the active tab and the second filled
// button, Fredoka headings and numbers over Nunito body. Components that
// stand in for a classic kit component take the same props; kit.tsx picks
// the look from the design scope. Only rendered in the student scope.

export function useOwlPalette(): OwlPalette {
  return owlAppPalette(useIsDark());
}

/** The exact owl tokens (HANDOFF names: bg, surface, muted, goldSoft…). */
export function useOwl(): OwlColors {
  return useOwlPalette().owl;
}

const noPad = Platform.OS === 'android' ? { includeFontPadding: false } : null;

// ─── Text and icons ────────────────────────────────────────────────────────

export type OwlTextVariant = keyof typeof owlText;

/** Text in the owl type scale (owl-tokens.ts OwlType). Ink by default; `muted` for secondary text. */
export function OwlText({ variant = 'body', muted, color, style, ...rest }: TextProps & { variant?: OwlTextVariant; muted?: boolean; color?: string }) {
  const o = useOwl();
  const big = variant === 'screenTitle' || variant === 'cardTitle' || variant === 'bigNumber';
  const heading = variant === 'screenTitle' || variant === 'cardTitle' || variant === 'sectionTitle';
  return (
    <Text
      maxFontSizeMultiplier={big ? 1.3 : 1.6}
      textBreakStrategy={heading ? 'balanced' : undefined}
      lineBreakStrategyIOS={heading ? 'push-out' : undefined}
      {...rest}
      style={[owlText[variant], noPad, { color: color ?? (muted ? o.muted : o.ink) }, style]}
    />
  );
}

export function OwlIcon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const o = useOwl();
  return <SymbolView name={{ ios: name.ios, android: name.android, web: name.android }} tintColor={color ?? o.ink} size={size} />;
}

const CHEVRON: IconName = { ios: 'chevron.right', android: 'chevron_right' };
const CHECK: IconName = { ios: 'checkmark', android: 'check' };

// ─── Press feedback ────────────────────────────────────────────────────────

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A press that answers on press-down: a small critically damped scale (no bounce); Reduce Motion and plain mode dim instead. */
function usePressScale() {
  const motionOff = useReducedMotion();
  const plain = usePlainLook();
  const reduce = motionOff || plain;
  const scale = useSharedValue(1);
  const dim = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: dim.value }));
  const set = (down: boolean) => {
    if (reduce) dim.set(down ? 0.8 : 1);
    else scale.set(withSpring(down ? 0.97 : 1, { duration: 260, dampingRatio: 1 }));
  };
  return { style, onPressIn: () => set(true), onPressOut: () => set(false) };
}

// ─── Button ────────────────────────────────────────────────────────────────

/**
 * primary: navy, the ONE main action per screen · gold: the second filled
 * button · soft: tile-coloured ("Review answers" next to a primary) ·
 * outline: surface with a beige border, text in `color` (Log out → orangeInk)
 * · ghost: a slate text link.
 */
export type OwlButtonVariant = 'primary' | 'gold' | 'soft' | 'outline' | 'ghost';

export function OwlButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  color,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: OwlButtonVariant;
  /** md 48 high · compact 40 high. */
  size?: 'md' | 'compact';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Text colour for outline (default ink) and ghost (default slateInk). */
  color?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const o = useOwl();
  const press = usePressScale();
  const off = disabled || loading;
  const [bg, fg, border] =
    variant === 'primary'
      ? [o.primary, o.onPrimary, 'transparent']
      : variant === 'gold'
      ? [o.gold, o.onGold, 'transparent']
      : variant === 'soft'
      ? [o.tile, o.tileInk, 'transparent']
      : variant === 'outline'
      ? [o.surface, color ?? o.ink, o.border]
      : ['transparent', color ?? o.slateInk, 'transparent'];
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      hitSlop={size === 'compact' ? 4 : undefined}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() => {
        if (variant === 'primary') hx.tap();
        onPress();
      }}
      style={[
        styles.button,
        { minHeight: size === 'compact' ? Owl.size.buttonCompact : Owl.size.button, backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : 1 },
        variant === 'ghost' && styles.ghost,
        style,
        press.style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <OwlIcon name={icon} size={16} color={fg} /> : null}
      <OwlText variant="button" color={fg} numberOfLines={1} style={styles.shrink}>
        {label}
      </OwlText>
    </AnimatedPressable>
  );
}

/** A small slate text link ("Week", "See all"), e.g. on the right of a section header. */
export function OwlLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const o = useOwl();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} hitSlop={12} style={({ pressed }) => pressed && styles.pressed}>
      <OwlText variant="chip" color={o.slateInk} style={styles.link}>
        {label}
      </OwlText>
    </Pressable>
  );
}

// ─── Chips ─────────────────────────────────────────────────────────────────

export type OwlChipTone = 'gold' | 'orange' | 'green' | 'slate' | 'neutral';

const chipColors = (o: OwlColors, tone: OwlChipTone): [string, string] =>
  tone === 'gold' ? [o.goldSoft, o.goldInk] : tone === 'orange' ? [o.orangeSoft, o.orangeInk] : tone === 'green' ? [o.greenSoft, o.greenInk] : tone === 'slate' ? [o.slateSoft, o.slateInk] : [o.surface2, o.muted];

/** A label pill ("Closes soon", "Physics", "Done"): soft fill, ink-coloured text, optional 13px icon. Not tappable. */
export function OwlChip({ label, tone = 'slate', icon, accessibilityLabel }: { label: string; tone?: OwlChipTone; icon?: IconName; accessibilityLabel?: string }) {
  const o = useOwl();
  const [bg, fg] = chipColors(o, tone);
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? label} style={[styles.chip, { backgroundColor: bg }]}>
      {icon ? <OwlIcon name={icon} size={13} color={fg} /> : null}
      <OwlText variant="chip" color={fg} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </OwlText>
    </View>
  );
}

const STATUS_TONE: Record<StatusKind, OwlChipTone> = {
  live: 'gold',
  due: 'orange',
  new: 'slate',
  upcoming: 'slate',
  done: 'green',
  missed: 'orange',
  locked: 'neutral',
};

/** "Due today", "Done", "Missed": colour + word + icon, the same on every screen. */
export function OwlStatusChip({ kind, word }: { kind: StatusKind; word?: string }) {
  return <OwlChip label={statusWord(kind, word)} tone={STATUS_TONE[kind]} icon={STATUS[kind].icon as IconName} />;
}

const BADGE_TONE: Record<'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'violet', OwlChipTone> = {
  neutral: 'neutral',
  primary: 'gold',
  success: 'green',
  warning: 'gold',
  danger: 'orange',
  violet: 'slate',
};

export function OwlBadge({ label, tone = 'neutral' }: { label: string; tone?: keyof typeof BADGE_TONE }) {
  return <OwlChip label={label} tone={BADGE_TONE[tone]} />;
}

export function OwlSubjectChips({ subjects, max = 3 }: { subjects: string | string[] | null | undefined; max?: number }) {
  const list = Array.isArray(subjects) ? subjects : subjectsOf(subjects);
  if (!list.length) return null;
  const { shown, more } = chipsFor(list, max);
  return (
    <View accessible accessibilityLabel={subjectsLabel(list)} style={styles.chipWrap}>
      {shown.map((s) => (
        <OwlChip key={s} label={s} tone="slate" />
      ))}
      {more ? (
        <OwlText variant="meta" muted>
          +{more}
        </OwlText>
      ) : null}
    </View>
  );
}

/** A choice pill in a picker (subjects, topics): selected → navy with a check; otherwise surface with a beige border. */
export function OwlSelectChip({ label, selected, onPress, role }: { label: string; selected: boolean; onPress: () => void; role: 'radio' | 'checkbox' }) {
  const o = useOwl();
  const fg = selected ? o.onPrimary : o.ink;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        hx.select();
        onPress();
      }}
      style={({ pressed }) => [styles.selectChip, { backgroundColor: selected ? o.primary : o.surface, borderColor: selected ? o.primary : o.border }, pressed && styles.pressed]}
    >
      {selected ? <OwlIcon name={CHECK} size={13} color={fg} /> : null}
      <OwlText variant="chip" color={fg} numberOfLines={1} style={styles.selectChipText}>
        {label}
      </OwlText>
    </Pressable>
  );
}

export function OwlChipRow<T extends string>({
  label,
  choices,
  selected,
  onPress,
  labels,
  role,
}: {
  label?: string;
  choices: readonly T[];
  selected: T[];
  onPress: (value: T) => void;
  labels?: Partial<Record<T, string>>;
  role: 'radio' | 'checkbox';
}) {
  return (
    <View style={styles.field}>
      {label ? <OwlText variant="bodyStrong">{label}</OwlText> : null}
      <View style={styles.chipWrapWide} accessibilityRole={role === 'radio' ? 'radiogroup' : undefined} accessibilityLabel={label}>
        {choices.map((c) => (
          <OwlSelectChip key={c} label={labels?.[c] ?? c} selected={selected.includes(c)} onPress={() => onPress(c)} role={role} />
        ))}
      </View>
    </View>
  );
}

// ─── Card, icon tile, section header, rows ─────────────────────────────────

/**
 * The card: surface, 1.5 beige border, radius 22, padding 16, soft warm
 * shadow. `tone` gives a flat soft panel instead (goldSoft "Start practice",
 * the syllabus link strip): no border, no shadow.
 */
export function OwlCard({ children, style, tone = 'surface' }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; tone?: 'surface' | 'goldSoft' | 'surface2' | 'slateSoft' | 'greenSoft' | 'orangeSoft' }>) {
  const o = useOwl();
  const dark = useIsDark();
  const plain = tone === 'surface';
  return <View style={[styles.card, { backgroundColor: o[tone] }, plain && { borderWidth: Owl.border.card, borderColor: o.border, ...softShadow(dark) }, style]}>{children}</View>;
}

/** 40×40, radius 12, tile fill, icon 20 in tileInk (or `color`: the progress tiles colour their icon). */
export function OwlIconTile({ icon, size = Owl.size.iconTile, radius = Owl.radius.tile, color, fill }: { icon: IconName; size?: number; radius?: number; color?: string; fill?: string }) {
  const o = useOwl();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: radius, backgroundColor: fill ?? o.tile, alignItems: 'center', justifyContent: 'center', flex: 0 }}>
      <OwlIcon name={icon} size={Math.round(size / 2)} color={color ?? o.tileInk} />
    </View>
  );
}

/**
 * A section heading (Fredoka 600 19) with an optional action on the right
 * (an OwlLink). The handoff's 22 above / 10 below assumes no gap between
 * blocks; inside a Screen (12 between blocks) the margins here make it 22 / 10.
 */
export function OwlSectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <OwlText variant="sectionTitle" accessibilityRole="header" numberOfLines={2} style={styles.flex}>
        {title}
      </OwlText>
      {action}
    </View>
  );
}

/** A row inside a card: icon tile, title, details, a chevron when it opens a page; 1px beige divider. */
export function OwlListRow({
  title,
  subtitle,
  icon,
  right,
  onPress,
  last = false,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  accessibilityLabel?: string;
}) {
  const o = useOwl();
  const body = (
    <>
      {icon ? <OwlIconTile icon={icon} /> : null}
      <View style={styles.flex}>
        <OwlText variant="bodyStrong" numberOfLines={1}>
          {title}
        </OwlText>
        {subtitle ? (
          <OwlText variant="meta" muted numberOfLines={2} style={styles.rowSub}>
            {subtitle}
          </OwlText>
        ) : null}
      </View>
      {right}
      {onPress ? <OwlIcon name={CHEVRON} size={16} color={o.muted} /> : null}
    </>
  );
  const divider = !last && { borderBottomWidth: 1, borderBottomColor: o.border };
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [styles.row, divider, pressed && styles.pressed]}>
      {body}
    </Pressable>
  ) : (
    <View accessibilityLabel={accessibilityLabel} style={[styles.row, divider]}>
      {body}
    </View>
  );
}

export function OwlMuted({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <OwlText variant="meta" muted style={style as object}>
      {children}
    </OwlText>
  );
}

const STAT_ICON: Record<'primary' | 'success' | 'violet' | 'warning' | 'danger' | 'neutral', keyof OwlColors> = {
  primary: 'goldInk',
  success: 'greenInk',
  violet: 'slateInk',
  warning: 'goldInk',
  // orangeInk, not orange: plain orange on the tile is 2.5:1, under the 3:1 icons need.
  danger: 'orangeInk',
  neutral: 'tileInk',
};

/** A progress tile (Home: streak / goal / level): small coloured icon tile, a Fredoka number, a short label. */
export function OwlStatTile({ label, value, icon, tone = 'primary', children }: PropsWithChildren<{ label: string; value: string | number; icon: IconName; tone?: keyof typeof STAT_ICON }>) {
  const o = useOwl();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.stat, { backgroundColor: o.surface, borderColor: o.border }]}>
      <OwlIconTile icon={icon} size={34} radius={11} color={o[STAT_ICON[tone]]} />
      <OwlText variant="bigNumber" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.tabular}>
        {value}
      </OwlText>
      {children}
      <OwlText variant="chip" muted numberOfLines={2} style={styles.statLabel}>
        {label}
      </OwlText>
    </View>
  );
}

// ─── Progress, segmented, toggle ───────────────────────────────────────────

/** A pill bar: track colour, gold fill (or `color`), height 8 (10 for coverage). `value` is 0–100. */
export function OwlProgressBar({ value, color, height = 8, tone }: { value: number; color?: string; height?: number; tone?: 'primary' | 'success' | 'danger' }) {
  const o = useOwl();
  const plain = usePlainLook();
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const fill = color ?? (tone === 'success' ? o.green : tone === 'danger' ? o.orange : o.gold);
  const w = useFill(pct);
  // Plain mode: the bar is simply at its value (no fill animation).
  const fillStyle = useAnimatedStyle(() => ({ width: `${plain ? pct : w.value}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={[styles.track, { height, backgroundColor: o.track }]}>
      <Animated.View style={[styles.trackFill, { backgroundColor: fill }, fillStyle]} />
    </View>
  );
}

/** Related views of one thing: a pill track (surface2), the current one navy. */
export function OwlSegmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const o = useOwl();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.segmented, { backgroundColor: o.surface2 }]}>
      {options.map((opt) => {
        const on = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={opt.count === undefined ? opt.label : `${opt.label}, ${opt.count}`}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [styles.segment, { backgroundColor: on ? o.primary : 'transparent' }, pressed && !on && styles.pressed]}
          >
            <OwlText variant="bodyStrong" color={on ? o.onPrimary : o.muted} numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.segmentText, styles.shrink]}>
              {opt.count === undefined ? opt.label : `${opt.label} · ${opt.count}`}
            </OwlText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 50×30 switch: on = navy with a white knob; off = track with a surface knob. */
export function OwlToggle({ value, onValueChange, label, disabled = false }: { value: boolean; onValueChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  const o = useOwl();
  const reduce = useReducedMotion();
  const x = useSharedValue(value ? 20 : 0);
  useEffect(() => {
    x.set(reduce ? (value ? 20 : 0) : withTiming(value ? 20 : 0, { duration: 160 }));
  }, [value, reduce, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        hx.select();
        onValueChange(!value);
      }}
      style={[styles.toggle, { backgroundColor: value ? o.primary : o.track, opacity: disabled ? 0.45 : 1 }]}
    >
      <Animated.View style={[styles.knob, { backgroundColor: value ? o.onPrimary : o.surface }, knob]} />
    </Pressable>
  );
}

// ─── States ────────────────────────────────────────────────────────────────

/** Why it's empty (the sleeping owl: pops in, hops on a tap; plain mode: the icon in a tile), and the one action that fills it. */
export function OwlEmptyView({ title, text, action, icon }: { title: string; text: string; action?: ReactNode; icon?: IconName }) {
  const plain = usePlainLook();
  return (
    <View style={styles.empty}>
      {plain ? <OwlIconTile icon={icon ?? { ios: 'tray', android: 'inbox' }} size={56} radius={18} /> : <OwlMascot name="sleep" width={110} tips={owlTips('empty')} bubbleSide="right" />}
      <OwlText variant="sectionTitle" style={styles.center}>
        {title}
      </OwlText>
      <OwlText variant="meta" muted style={[styles.center, styles.emptyText]}>
        {text}
      </OwlText>
      {action}
    </View>
  );
}

/** What went wrong in plain words (the confused owl), and Try again. Calm: no red. */
export function OwlErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const plain = usePlainLook();
  const o = useOwl();
  return (
    <View style={styles.centered}>
      {plain ? <OwlIconTile icon={{ ios: 'exclamationmark.triangle', android: 'warning' }} size={56} radius={18} color={o.orangeInk} fill={o.orangeSoft} /> : <OwlMascot name="confused" width={72} tips={owlTips('error')} bubbleSide="right" />}
      <OwlText variant="bodyStrong" accessibilityLiveRegion="polite" style={styles.center}>
        {message}
      </OwlText>
      {onRetry ? <OwlButton label="Try again" variant="soft" onPress={onRetry} /> : null}
    </View>
  );
}

const NOTICE: Record<'info' | 'success' | 'warning' | 'danger', { bg: keyof OwlColors; ink: keyof OwlColors; icon: IconName }> = {
  info: { bg: 'slateSoft', ink: 'slateInk', icon: { ios: 'info.circle', android: 'info' } },
  success: { bg: 'greenSoft', ink: 'greenInk', icon: { ios: 'checkmark.circle', android: 'check_circle' } },
  warning: { bg: 'goldSoft', ink: 'goldInk', icon: { ios: 'exclamationmark.triangle', android: 'warning' } },
  danger: { bg: 'orangeSoft', ink: 'orangeInk', icon: { ios: 'exclamationmark.octagon', android: 'error' } },
};

/** A short inline message: a soft panel in the tone's colours. */
export function OwlNotice({ tone = 'info', title, text, icon, onDismiss, live = false }: { tone?: keyof typeof NOTICE; title?: string; text?: string; icon?: IconName; onDismiss?: () => void; live?: boolean }) {
  const o = useOwl();
  const look = NOTICE[tone];
  const message = [title, text].filter(Boolean).join('. ');
  // accessibilityLiveRegion is Android-only; VoiceOver needs telling.
  useEffect(() => {
    if (live && Platform.OS === 'ios' && message) AccessibilityInfo.announceForAccessibility(message);
  }, [live, message]);
  return (
    <View accessibilityLiveRegion={live ? 'polite' : undefined} style={[styles.notice, { backgroundColor: o[look.bg] }]}>
      <OwlIcon name={icon ?? look.icon} size={18} color={o[look.ink]} />
      <View style={styles.flex}>
        {title ? <OwlText variant="bodyStrong">{title}</OwlText> : null}
        {text ? <OwlText variant="meta">{text}</OwlText> : null}
      </View>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDismiss} hitSlop={10} style={styles.noticeClose}>
          <OwlIcon name={{ ios: 'xmark', android: 'close' }} size={15} color={o.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ─── Screen header ─────────────────────────────────────────────────────────

function Sparkle({ size, color, style }: { size: number; color: string; style: ViewStyle }) {
  return (
    <View pointerEvents="none" style={[styles.abs, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
      </Svg>
    </View>
  );
}

/** The 44×44 bell: surface, beige border, radius 14, a 9px dot when there's something new. */
export function OwlBell({ onPress, unread = 0 }: { onPress: () => void; unread?: number }) {
  const o = useOwl();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} new` : 'Notifications'}
      onPress={onPress}
      style={({ pressed }) => [styles.bell, { backgroundColor: o.surface, borderColor: o.border }, pressed && styles.pressed]}
    >
      <OwlIcon name={{ ios: 'bell', android: 'notifications' }} size={20} color={o.ink} />
      {unread > 0 ? <View style={[styles.dot, { backgroundColor: o.dot }]} /> : null}
    </Pressable>
  );
}

/**
 * A tab's header: the sky band (rounded bottom 32) with the moon top-right
 * (opacity 0.55 in light), two star sparkles, an overline and a Fredoka
 * title, and the screen's owl bottom-right. `right` sits above the owl (the
 * bell, the workspace switcher). It reaches under the status bar.
 *
 * The owl pops in on open; with `tips` it's tappable (hop + a tip bubble), see owl-motion.tsx.
 */
export function OwlScreenHeader({
  title,
  overline,
  owl,
  owlWidth = 96,
  still = false,
  tips,
  right,
  leading,
  topInset,
}: {
  title: string;
  overline?: string;
  owl?: OwlArtName;
  owlWidth?: number;
  still?: boolean;
  /** What the owl says when tapped, from the screen's real data; cycles. */
  tips?: readonly string[];
  right?: ReactNode;
  /** Above the overline: the Profile avatar, the test's "Secure examination" chip. */
  leading?: ReactNode;
  /** The space above the content for the status bar (default: the safe-area top; 0 inside a screen that already pads it). */
  topInset?: number;
}) {
  const o = useOwl();
  const dark = useIsDark();
  const plain = usePlainLook();
  const insets = useSafeAreaInsets();
  const top = topInset ?? insets.top;
  return (
    <View style={[styles.header, { backgroundColor: o.sky, paddingTop: top + 14 }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {/* The moon and stars: the student look's decor (plain mode: none). */}
      {plain ? null : (
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
        <OwlImage name="moon" width={170} still={still} style={[styles.moon, { opacity: dark ? 1 : 0.55 }]} />
        <Sparkle size={10} color={o.star} style={{ left: '40%', top: Math.max(top - 14, 8) }} />
        <Sparkle size={7} color={o.star} style={{ left: '62%', top: top + 26 }} />
      </View>
      )}
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          {leading ? <View style={styles.headerLeading}>{leading}</View> : null}
          {overline ? (
            <OwlText variant="meta" muted numberOfLines={2} style={styles.overline}>
              {overline}
            </OwlText>
          ) : null}
          <OwlText variant="screenTitle" accessibilityRole="header" numberOfLines={2}>
            {title}
          </OwlText>
        </View>
        {right || owl ? (
          <View style={styles.headerSide}>
            {right}
            {owl ? <OwlMascot name={owl} width={owlWidth} still={still} tips={tips} style={styles.headerOwl} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ─── Pushed pages ──────────────────────────────────────────────────────────

/** A 44×44 header button (back, close): surface, beige border, radius 14. */
export function OwlIconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const o = useOwl();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.bell, { backgroundColor: o.surface, borderColor: o.border }, pressed && styles.pressed]}>
      <OwlIcon name={icon} size={20} color={o.ink} />
    </Pressable>
  );
}

/**
 * A pushed page's or sheet's header: back (or close) button, a Fredoka title
 * with an optional line under it, and optionally a small owl at the right that
 * pops in and hops on a tap (practice pages: the hello owl).
 */
export function OwlSheetHeader({
  title,
  subtitle,
  onBack,
  onClose,
  trailing,
  owl,
  tips,
  paddingTop,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose?: () => void;
  trailing?: ReactNode;
  owl?: OwlArtName;
  tips?: readonly string[];
  paddingTop: number;
}) {
  const dark = useIsDark();
  return (
    <View style={[styles.sheetHeader, { paddingTop }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {onBack ? <OwlIconButton icon={{ ios: 'chevron.left', android: 'arrow_back' }} label="Back" onPress={onBack} /> : null}
      <View style={styles.flex}>
        <OwlText variant="cardTitle" accessibilityRole="header" numberOfLines={2}>
          {title}
        </OwlText>
        {subtitle ? (
          <OwlText variant="meta" muted numberOfLines={2}>
            {subtitle}
          </OwlText>
        ) : null}
      </View>
      {trailing}
      {owl ? <OwlMascot name={owl} width={44} tips={tips} /> : null}
      {onClose ? <OwlIconButton icon={{ ios: 'xmark', android: 'close' }} label="Close" onPress={onClose} /> : null}
    </View>
  );
}

// ─── Tab bar ───────────────────────────────────────────────────────────────

export type OwlTab<K extends string> = { key: K; label: string; icon: IconName };

/** The bar's height without the bottom inset: 1.5 border + 10 top + 34 pill + 4 + 14 label. */
export const OWL_TAB_BAR_HEIGHT = 64;

/**
 * White bar along the bottom (top border, top radius 24). The current tab is
 * a 52×34 gold pill with its icon, label in ink; the others muted. Every tab
 * shows its label. No animation: the pill moves in the same frame as the tap.
 */
export function OwlTabBar<K extends string>({ tabs, value, onChange, bottomInset }: { tabs: readonly OwlTab<K>[]; value: K; onChange: (key: K) => void; bottomInset: number }) {
  const o = useOwl();
  return (
    <View accessibilityRole="tablist" style={[styles.tabBar, { backgroundColor: o.tab, borderColor: o.border, paddingBottom: Math.max(bottomInset, 12) }]}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(t.key)}
            style={({ pressed }) => [styles.tab, pressed && !on && styles.pressed]}
          >
            <View style={[styles.tabPill, on && { backgroundColor: o.gold }]}>
              <OwlIcon name={t.icon} size={on ? 20 : 21} color={on ? o.onGold : o.muted} />
            </View>
            <OwlText variant="tabLabel" color={on ? o.ink : o.muted} numberOfLines={1} maxFontSizeMultiplier={1.2} style={!on && styles.tabLabelOff}>
              {t.label}
            </OwlText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  abs: { position: 'absolute' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, borderRadius: Owl.radius.button, borderWidth: 1.5 },
  ghost: { paddingHorizontal: 4, minHeight: 44 },
  link: { fontSize: 13, lineHeight: 18 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: Owl.radius.chip },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chipWrapWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: Owl.radius.chip, borderWidth: 1.5 },
  selectChipText: { fontSize: 13, lineHeight: 18 },
  field: { gap: 8 },
  card: { borderRadius: Owl.radius.card, padding: Owl.space.cardPad, gap: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: Owl.space.sectionTop - 12, marginBottom: Owl.space.sectionBottom - 12, marginHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowSub: { marginTop: 2 },
  stat: { flexGrow: 1, flexBasis: '28%', minWidth: 92, borderWidth: Owl.border.card, borderRadius: 18, padding: 12, gap: 6 },
  statLabel: { fontFamily: OwlFont.body.bold, lineHeight: 16 },
  track: { borderRadius: 999, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 999 },
  segmented: { flexDirection: 'row', gap: 6, padding: 5, borderRadius: 999 },
  segment: { flex: 1, minHeight: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentText: { fontSize: 14, lineHeight: 19 },
  toggle: { width: 50, height: 30, borderRadius: 999, padding: 3, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 12 },
  emptyText: { maxWidth: 320 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, minHeight: 200 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 18, padding: 12 },
  noticeClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -6 },
  header: { borderBottomLeftRadius: Owl.radius.header, borderBottomRightRadius: Owl.radius.header, paddingHorizontal: 20, paddingBottom: 22, overflow: 'hidden' },
  moon: { position: 'absolute', right: -46, top: -40 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  headerText: { flex: 1, minWidth: 0, paddingBottom: 6 },
  overline: { fontFamily: OwlFont.body.bold, marginBottom: 4 },
  headerSide: { alignItems: 'flex-end', gap: 6 },
  headerLeading: { marginBottom: 10, alignItems: 'flex-start' },
  headerOwl: { marginBottom: -26 },
  bell: { width: Owl.size.touchMin, height: Owl.size.touchMin, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1.5, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  tabPill: { width: Owl.size.tabPill.w, height: Owl.size.tabPill.h, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabLabelOff: { fontFamily: OwlFont.body.bold },
});
