import React, { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Button, Card, Icon, Muted, ProgressBar, usePalette, useTextStyles } from '@/components/kit';
import { useEngagement } from '@/engagement/engagement-provider';
import type { MeSnapshot } from '@/engagement/engagement-store';
import { earnHint, goalFill, goalLabel, levelCaption, levelFill, levelLabel, shouldStack, streakLabel } from '@/engagement/progress-format';
import { useLook } from '@/design/look';
import { CountUp } from '@/design/neo-kit';
import { OwlIconTile } from '@/design/owl-kit';
import { face } from '@/design/type';
import { ProgressSheet } from '@/screens/student/progress-sheet';
import { hardShadow, Neo } from '@/design/tokens';

// The top of student Home: streak · today's goal · level, as the server reports
// them. Hidden when the tuition has engagement switched off. Every number is
// also spoken, so colour and the bars are never the only signal.
// Owl look: white tiles (radius 18, beige border, no shadow), a small tinted
// icon tile on top, a Fredoka number, the bar, a short caption.

export function ProgressHeader() {
  const { enabled, me, status, error, offline, reload } = useEngagement();
  const { width, fontScale } = useWindowDimensions();
  const stack = shouldStack(width, fontScale);
  const look = useLook();
  const [open, setOpen] = useState(false);

  if (enabled === false) return null;
  if (!me) {
    if (status === 'error') return <HeaderError message={error} offline={offline} onRetry={reload} />;
    return <HeaderSkeleton stack={stack} />;
  }
  return (
    <View style={styles.wrap}>
      {status === 'error' ? <StaleNote offline={offline} onRetry={reload} /> : null}
      {/* One button: any tile opens "Your progress" (where to earn next, the level, how XP is counted). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${streakLabel(me.streak)} ${goalLabel(me.today)} ${levelLabel(me.xp)}`}
        accessibilityHint="Opens your progress and how you earn XP"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, look.owl && styles.owlRow, pressed && styles.pressed]}
      >
        <StreakChip streak={me.streak} style={stack ? styles.half : styles.third} />
        <GoalChip today={me.today} style={stack ? styles.half : styles.third} />
        <LevelChip xp={me.xp} style={stack ? styles.full : styles.third} />
      </Pressable>
      <EarnHint today={me.today} onPress={() => setOpen(true)} />
      <ProgressSheet me={me} visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** While today's goal is open (and not at night): what's left, and the way to where XP is earned. */
function EarnHint({ today, onPress }: { today: MeSnapshot['today']; onPress: () => void }) {
  const palette = usePalette();
  const hint = earnHint(today, new Date());
  if (!hint) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${hint}. How to earn XP`} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.hint, pressed && styles.pressed]}>
      <Text style={[styles.hintText, { color: palette.mutedForeground }]}>{hint} · </Text>
      <Text style={[styles.hintLink, { color: palette.primaryInk }]}>How to earn</Text>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={14} color={palette.primaryInk} />
    </Pressable>
  );
}

function Chip({ label, style, children }: { label: string; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const palette = usePalette();
  const look = useLook();
  return (
    // Read as part of the header's one button (its label carries all three), not one by one.
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-label={label}
      style={[styles.chip, { backgroundColor: palette.card, borderColor: palette.border }, look.owl ? [look.frame('lg', 'none'), styles.owlChip] : hardShadow(Neo.shadow.md, palette.ink), style]}
    >
      {children}
    </View>
  );
}

/** The three tiles share one layout: icon, a big number that counts up once, an optional bar, and a caption that wraps (never cut off). */
function Tile({ icon, children, bar, caption, tint, barColor }: { icon: React.ComponentProps<typeof Icon>['name']; children: React.ReactNode; bar?: number; caption: string; /** Owl: the icon's colour in its tile. */ tint: string; /** Owl: the bar's fill (gold by default). */ barColor?: string }) {
  const palette = usePalette();
  const look = useLook();
  if (look.owl) {
    return (
      <>
        <OwlIconTile icon={icon} size={34} radius={11} color={tint} />
        {children}
        {bar !== undefined ? <ProgressBar value={bar} color={barColor} /> : null}
        <Text style={[styles.owlCaption, { color: palette.mutedForeground }]} numberOfLines={2}>
          {caption}
        </Text>
      </>
    );
  }
  return (
    <>
      <View style={styles.valueRow}>
        <Icon name={icon} color={palette.foreground} size={18} />
        {children}
      </View>
      {bar !== undefined ? <ProgressBar value={bar} /> : null}
      <Text style={[styles.caption, { color: palette.mutedForeground }]} numberOfLines={2}>
        {caption}
      </Text>
    </>
  );
}

/** The big number: the look's number style (Fredoka 22 in owl, the neo heavy 28 otherwise). */
function useNumberStyle() {
  const t = useTextStyles();
  const palette = usePalette();
  return [t.number, { color: palette.foreground }];
}

function StreakChip({ streak, style }: { streak: MeSnapshot['streak']; style: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  const number = useNumberStyle();
  const freezes = streak.freezes > 0 ? ` · ${streak.freezes} freeze${streak.freezes === 1 ? '' : 's'}` : '';
  return (
    <Chip label={streakLabel(streak)} style={style}>
      <Tile icon={{ ios: streak.current > 0 ? 'flame.fill' : 'flame', android: 'local_fire_department' }} caption={`${streak.current > 0 ? 'day streak' : 'No streak yet'}${freezes}`} tint={palette.dangerInk}>
        <CountUp to={streak.current} style={number} />
      </Tile>
    </Chip>
  );
}

function GoalChip({ today, style }: { today: MeSnapshot['today']; style: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  const number = useNumberStyle();
  return (
    <Chip label={goalLabel(today)} style={style}>
      <Tile icon={{ ios: today.goalMet ? 'checkmark.circle.fill' : 'target', android: today.goalMet ? 'check_circle' : 'track_changes' }} bar={goalFill(today) * 100} caption={today.goalMet ? 'Goal done today' : 'XP today'} tint={palette.warningInk}>
        <View style={styles.fraction}>
          <CountUp to={Math.max(0, today.xp)} style={number} />
          <Text style={[styles.of, { color: palette.mutedForeground }]}>/{today.goal}</Text>
        </View>
      </Tile>
    </Chip>
  );
}

function LevelChip({ xp, style }: { xp: MeSnapshot['xp']; style: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  const look = useLook();
  const number = useNumberStyle();
  return (
    <Chip label={levelLabel(xp)} style={style}>
      <Tile icon={{ ios: 'star.fill', android: 'star' }} bar={levelFill(xp) * 100} caption={levelCaption(xp)} tint={palette.violet} barColor={palette.violet}>
        <CountUp to={xp.level} prefix={look.owl ? 'Lv ' : 'L'} style={number} />
      </Tile>
    </Chip>
  );
}

function HeaderSkeleton({ stack }: { stack: boolean }) {
  const palette = usePalette();
  const look = useLook();
  const block = [styles.skeleton, { backgroundColor: palette.card, borderColor: palette.secondary }, look.owl && styles.owlSkeleton];
  return (
    <View accessible accessibilityLabel="Loading your progress" style={styles.row}>
      <View style={[block, stack ? styles.half : styles.third]} />
      <View style={[block, stack ? styles.half : styles.third]} />
      <View style={[block, stack ? styles.full : styles.third]} />
    </View>
  );
}

function HeaderError({ message, offline, onRetry }: { message: string | null; offline: boolean; onRetry: () => void }) {
  return (
    <Card style={styles.errorCard}>
      <Muted style={styles.flex}>{offline ? "You're offline. Your streak and XP show here when you're back." : message || "Couldn't load your progress."}</Muted>
      <Button label="Try again" variant="secondary" onPress={onRetry} accessibilityLabel="Try loading your progress again" />
    </Card>
  );
}

/** The numbers are the last known ones: say so, with a retry. */
function StaleNote({ offline, onRetry }: { offline: boolean; onRetry: () => void }) {
  const palette = usePalette();
  return (
    <View style={styles.stale}>
      <Badge label={offline ? 'Offline' : 'Not updated'} tone="neutral" />
      <Text style={[styles.caption, styles.flex, { color: palette.mutedForeground }]}>Showing your last numbers</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Retry loading your progress" onPress={onRetry} hitSlop={8} style={styles.retry}>
        <Text style={[styles.retryText, { color: palette.foreground }]}>Retry</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: 8 },
  // 12 apart (8 clear of each 4-point shadow), like every card.
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 8 },
  pressed: { opacity: 0.85 },
  // Three across; when stacked, streak and goal share a row and level takes the next.
  third: { flexGrow: 1, flexBasis: '28%' },
  half: { flexGrow: 1, flexBasis: '40%' },
  full: { flexBasis: '100%' },
  chip: { borderWidth: Neo.border.width, borderRadius: Neo.radius.lg, paddingHorizontal: 12, paddingVertical: 12, gap: 6, minHeight: 96, justifyContent: 'flex-start', marginRight: Neo.shadow.md, marginBottom: Neo.shadow.md },
  fraction: { flexDirection: 'row', alignItems: 'baseline', flexShrink: 1, minWidth: 0 },
  of: { fontSize: 14, fontFamily: face.semibold, fontVariant: ['tabular-nums'] },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  caption: { fontSize: 13, lineHeight: 17, fontFamily: face.medium },
  // Owl look (Home reference): radius 18, 1.5 border, no shadow, so no shadow space either.
  owlRow: { columnGap: 10, rowGap: 10 },
  owlChip: { borderRadius: 18, marginRight: 0, marginBottom: 0, minHeight: 0 },
  owlCaption: { fontSize: 12, lineHeight: 16, fontFamily: face.bold },
  owlSkeleton: { borderWidth: 1.5, borderRadius: 18, marginRight: 0, marginBottom: 0, height: 118 },
  skeleton: { height: 96, borderRadius: Neo.radius.lg, borderWidth: Neo.border.width, marginRight: Neo.shadow.md, marginBottom: Neo.shadow.md },
  errorCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  stale: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hint: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start', minHeight: 32 },
  hintText: { fontSize: 13.5, fontFamily: face.medium },
  hintLink: { fontSize: 13.5, fontFamily: face.bold },
  retry: { minHeight: 44, justifyContent: 'center' },
  retryText: { fontSize: 14, fontFamily: face.bold, textDecorationLine: 'underline' },
});
