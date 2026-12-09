import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeIn, SlideInDown, useReducedMotion } from 'react-native-reanimated';
import type { IconName } from '@/components/kit';
import { useLook } from '@/design/look';
import { OwlImage } from '@/design/owl-art';
import { OwlButton, OwlChip, OwlIcon, OwlText, useOwl } from '@/design/owl-kit';
import { OwlMascot, PAGE_TURN_MS, PageTurn, type PageTurnSpec } from '@/design/owl-motion';
import { owlTips } from '@/design/owl-tips';
import { OwlFont, OwlMood } from '@/design/owl-tokens';

// The question screen of the owl look (design/owl-handoff/reference/Exam.dc.html:
// the "question", "palette" and "submit" views), shared by the test runner,
// self-tests and topic practice. Look only: every screen keeps its own logic
// (saving, checking, scoring, timers, exam security) and passes in what to show
// and what each button does. Owls here are stills (the test module); the tap
// hop still plays.

// ─── Top bar ───────────────────────────────────────────────────────────────

export type SaveLineState = 'saved' | 'saving' | 'error';
export type SectionTab = { key: string; label: string; done: number; total: number; active: boolean; onPress: () => void };

/**
 * Surface bar with a 1.5 bottom border: an overline (subject · set), the title
 * (Fredoka 19) and the gold timer pill (when timed); under them the save line
 * (where answers are saved) and the "N / total answered" pill that opens the
 * palette (where there is one); section pills; the thin gold progress along
 * the bottom edge.
 */
export function QuestionTopBar({
  overline,
  title,
  leading,
  timer,
  saved,
  onRetrySave,
  answered,
  onOpenPalette,
  sections,
  progress,
  paddingTop,
}: {
  overline?: string;
  title: string;
  /** A back or close button before the title (practice; the exam has none). */
  leading?: ReactNode;
  timer?: { text: string; label: string; urgent: boolean } | null;
  saved?: SaveLineState | null;
  onRetrySave?: () => void;
  answered?: { count: number; total: number } | null;
  onOpenPalette?: () => void;
  sections?: SectionTab[];
  /** 0–1 */
  progress: number;
  paddingTop: number;
}) {
  const o = useOwl();
  const pct = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` as const;
  return (
    <View style={[styles.topBar, { backgroundColor: o.surface, borderBottomColor: o.border, paddingTop }]}>
      <View style={styles.topRow}>
        {leading}
        <View style={styles.flex}>
          {overline ? (
            <OwlText variant="overline" muted numberOfLines={1}>
              {overline}
            </OwlText>
          ) : null}
          <OwlText variant="sectionTitle" accessibilityRole="header" numberOfLines={1}>
            {title}
          </OwlText>
        </View>
        {timer ? (
          <View accessible accessibilityRole="timer" accessibilityLabel={timer.label} style={[styles.timer, { backgroundColor: timer.urgent ? o.orangeSoft : o.goldSoft }]}>
            <OwlIcon name={{ ios: 'clock', android: 'schedule' }} size={16} color={timer.urgent ? o.orangeInk : o.goldInk} />
            <OwlText variant="bodyStrong" color={timer.urgent ? o.orangeInk : o.goldInk} style={styles.timerText}>
              {timer.text}
            </OwlText>
          </View>
        ) : null}
      </View>
      {saved || answered ? (
        <View style={styles.statusRow}>
          {saved ? <SaveLine state={saved} onRetry={onRetrySave} /> : <View />}
          {answered ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`All questions, ${answered.count} of ${answered.total} answered`}
              onPress={onOpenPalette}
              disabled={!onOpenPalette}
              style={({ pressed }) => [styles.answeredPill, { borderColor: o.border, backgroundColor: o.surface2 }, pressed && styles.pressed]}
            >
              <OwlIcon name={{ ios: 'square.grid.2x2', android: 'grid_view' }} size={14} color={o.ink} />
              <OwlText variant="chip" style={styles.answeredText}>
                {answered.count} / {answered.total} answered
              </OwlText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {sections && sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Sections" contentContainerStyle={styles.sections}>
          {sections.map((s) => (
            <Pressable
              key={s.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: s.active }}
              accessibilityLabel={`${s.label}, ${s.done} of ${s.total} answered`}
              onPress={s.onPress}
              style={({ pressed }) => [styles.section, s.active ? { backgroundColor: o.primary } : { backgroundColor: o.surface, borderColor: o.border, borderWidth: 1.5 }, pressed && styles.pressed]}
            >
              <OwlText variant="chip" color={s.active ? o.onPrimary : o.ink} style={styles.sectionText} numberOfLines={1}>
                {s.label} · {s.done}/{s.total}
              </OwlText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={[styles.edge, { backgroundColor: o.track }]}>
        <View style={[styles.edgeFill, { width: pct, backgroundColor: o.gold }]} />
      </View>
    </View>
  );
}

/** "All answers saved" (green), "Saving…", or "Not saved yet · Retry". */
function SaveLine({ state, onRetry }: { state: SaveLineState; onRetry?: () => void }) {
  const o = useOwl();
  if (state === 'error') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Some answers aren't saved yet. Retry now" accessibilityLiveRegion="polite" onPress={onRetry} hitSlop={10} style={styles.saveLine}>
        <OwlIcon name={{ ios: 'exclamationmark.icloud', android: 'cloud_off' }} size={14} color={o.orangeInk} />
        <OwlText variant="chip" color={o.orangeInk}>
          Not saved yet · Retry
        </OwlText>
      </Pressable>
    );
  }
  const saving = state === 'saving';
  return (
    <View accessible accessibilityLabel={saving ? 'Saving your answers' : 'All answers saved'} style={styles.saveLine}>
      <OwlIcon name={saving ? { ios: 'arrow.triangle.2.circlepath', android: 'sync' } : { ios: 'checkmark', android: 'check' }} size={14} color={saving ? o.muted : o.greenInk} />
      <OwlText variant="chip" color={saving ? o.muted : o.greenInk}>
        {saving ? 'Saving…' : 'All answers saved'}
      </OwlText>
    </View>
  );
}

// ─── The question ──────────────────────────────────────────────────────────

/** The chips at the top of the question card: "Question N of total" (slate), the marks (gold), "Marked" (orange), any extras. */
export function QuestionChips({ number, total, marks, marked = false, children }: { number: number; total: number; marks?: string | null; marked?: boolean; children?: ReactNode }) {
  return (
    <View style={styles.chips}>
      <OwlChip label={`Question ${number} of ${total}`} tone="slate" />
      {marks ? <OwlChip label={marks} tone="gold" /> : null}
      {marked ? <OwlChip label="Marked" tone="orange" icon={{ ios: 'bookmark.fill', android: 'bookmark' }} /> : null}
      {children}
    </View>
  );
}

/** The question card's owl: a still reading owl, 66 wide, peeking over the card's top-right corner. */
const QUESTION_OWL_WIDTH = 66;
/** Room above the card for the owl's head (it sits 30 above the card, as in the reference). */
const OWL_HEADROOM = 30;

/**
 * One question's page: the small still reading owl over the card's top-right
 * corner (tap: hop + an exam tip), the question (a QuestionView with
 * QuestionChips as its `cardTop`), then `tools` (Mark for review, Clear).
 * `owl`: 'live' shows it; 'hidden' keeps it mounted but invisible (while it
 * rides the turning page, so it doesn't reload afterwards); 'slot' leaves its
 * place empty (the page-turn copies).
 */
export function QuestionPage({ owl = 'live', tips, children, tools }: { owl?: 'live' | 'hidden' | 'slot'; tips?: readonly string[]; children: ReactNode; tools?: ReactNode }) {
  return (
    <View style={styles.page}>
      {children}
      {tools}
      <View style={[styles.owlSpot, owl !== 'live' && styles.hidden]} pointerEvents={owl === 'live' ? 'auto' : 'none'}>
        {owl !== 'slot' ? <OwlMascot name={OwlMood.testQuestion} width={QUESTION_OWL_WIDTH} still tips={tips ?? owlTips('exam')} /> : null}
      </View>
    </View>
  );
}

/** Under the options: the "Mark for review" pill (orange when on) and "Clear answer", each only where it exists. */
export function QuestionTools({ marked, onToggleMark, onClear }: { marked?: boolean; onToggleMark?: () => void; onClear?: (() => void) | null }) {
  const o = useOwl();
  if (!onToggleMark && !onClear) return null;
  return (
    <View style={styles.tools}>
      {onToggleMark ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!marked }}
          accessibilityLabel="Mark for review"
          onPress={onToggleMark}
          style={({ pressed }) => [styles.markPill, { borderColor: marked ? o.orange : o.border, backgroundColor: marked ? o.orangeSoft : o.surface }, pressed && styles.pressed]}
        >
          <OwlIcon name={marked ? { ios: 'bookmark.fill', android: 'bookmark' } : { ios: 'bookmark', android: 'bookmark_border' }} size={15} color={marked ? o.orangeInk : o.ink} />
          <OwlText variant="chip" color={marked ? o.orangeInk : o.ink} style={styles.toolText}>
            {marked ? 'Marked for review' : 'Mark for review'}
          </OwlText>
        </Pressable>
      ) : (
        <View />
      )}
      {onClear ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear answer" onPress={onClear} hitSlop={6} style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
          <OwlIcon name={{ ios: 'xmark.circle', android: 'backspace' }} size={15} color={o.muted} />
          <OwlText variant="chip" muted style={styles.toolText}>
            Clear answer
          </OwlText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ─── Bottom bar ────────────────────────────────────────────────────────────

export type BarAction = { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; icon?: IconName; accessibilityLabel?: string };

/**
 * Tab-coloured bar with a 1.5 top border: Previous (soft pill) and the main
 * action (navy pill, wider), then quiet text buttons (Submit, Finish, Skip…).
 * `top` sits above the buttons (an error line).
 */
export function QuestionBottomBar({ prev, next, quiet = [], top, paddingBottom }: { prev?: BarAction | null; next: BarAction; quiet?: (BarAction | null | false)[]; top?: ReactNode; paddingBottom: number }) {
  const o = useOwl();
  const quietOnes = quiet.filter(Boolean) as BarAction[];
  return (
    <View style={[styles.bottomBar, { backgroundColor: o.tab, borderTopColor: o.border, paddingBottom }]}>
      {top}
      <View style={styles.bottomRow}>
        {prev ? (
          <OwlButton
            label={prev.label}
            variant="soft"
            icon={prev.icon ?? { ios: 'chevron.left', android: 'chevron_left' }}
            onPress={prev.onPress}
            disabled={prev.disabled}
            loading={prev.loading}
            accessibilityLabel={prev.accessibilityLabel}
            style={[styles.barButton, styles.prev]}
          />
        ) : null}
        <OwlButton label={next.label} icon={next.icon} onPress={next.onPress} disabled={next.disabled} loading={next.loading} accessibilityLabel={next.accessibilityLabel} style={[styles.barButton, styles.next]} />
      </View>
      {quietOnes.length ? (
        <View style={styles.quietRow}>
          {quietOnes.map((q) => (
            <Pressable
              key={q.label}
              accessibilityRole="button"
              accessibilityLabel={q.accessibilityLabel ?? q.label}
              accessibilityState={{ disabled: !!q.disabled }}
              disabled={q.disabled}
              onPress={q.onPress}
              hitSlop={8}
              style={({ pressed }) => [styles.quiet, { opacity: q.disabled ? 0.45 : pressed ? 0.6 : 1 }]}
            >
              <OwlText variant="bodyStrong" color={o.slateInk} style={styles.quietText}>
                {q.label}
              </OwlText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ─── Palette sheet ─────────────────────────────────────────────────────────

export type PaletteCell = {
  key: string | number;
  number: number;
  state: 'answered' | 'unanswered' | 'unvisited';
  marked: boolean;
  current: boolean;
  accessibilityLabel: string;
  onPress: () => void;
};

/**
 * Every question at a glance, as a bottom sheet over the screen (drawn inside
 * it, not a separate window): answered gold, not answered outlined, not
 * visited dashed, marked with an orange dot, the current one ringed in navy.
 * "Back to question", and the submit action when there is one.
 */
export function QuestionPaletteSheet({
  groups,
  onClose,
  submit,
  showUnvisited = true,
}: {
  groups: { title?: string; cells: PaletteCell[] }[];
  onClose: () => void;
  submit?: BarAction | null;
  /** The legend's "Not visited" (screens that track visits). */
  showUnvisited?: boolean;
}) {
  const o = useOwl();
  const reduce = useReducedMotion();
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={reduce ? undefined : FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: o.ink }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close the question palette" onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View entering={reduce ? undefined : SlideInDown.duration(260)} accessibilityLabel="Question palette" style={[styles.sheet, { backgroundColor: o.surface }]}>
        <View style={[styles.grabber, { backgroundColor: o.border }]} />
        <View style={styles.sheetHead}>
          <OwlText variant="cardTitle" accessibilityRole="header">
            Questions
          </OwlText>
          <Pressable accessibilityRole="button" accessibilityLabel="Close palette" onPress={onClose} style={({ pressed }) => [styles.sheetClose, { borderColor: o.border, backgroundColor: o.surface }, pressed && styles.pressed]}>
            <OwlIcon name={{ ios: 'xmark', android: 'close' }} size={18} color={o.ink} />
          </Pressable>
        </View>
        <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Legend label="Answered" dot={{ backgroundColor: o.gold }} />
          <Legend label="Not answered" dot={{ backgroundColor: o.surface, borderWidth: 2, borderColor: o.muted }} />
          {showUnvisited ? <Legend label="Not visited" dot={{ backgroundColor: o.surface2, borderWidth: 1.5, borderColor: o.border, borderStyle: 'dashed' }} /> : null}
          <Legend label="Marked" dot={{ backgroundColor: o.orange }} />
        </View>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody}>
          {groups.map((g, gi) => (
            <View key={g.title ?? gi}>
              {g.title ? (
                <OwlText variant="bodyStrong" accessibilityRole="header" style={styles.groupTitle}>
                  {g.title}
                </OwlText>
              ) : null}
              {chunk(g.cells, 5).map((row, ri) => (
                <View key={ri} style={styles.cellRow}>
                  {row.map((c) => (
                    <PaletteButton key={c.key} cell={c} />
                  ))}
                  {Array.from({ length: 5 - row.length }, (_, i) => (
                    <View key={`gap${i}`} style={styles.cellSlot} />
                  ))}
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
        <View style={styles.sheetActions}>
          <OwlButton label="Back to question" variant="soft" onPress={onClose} style={styles.flex} />
          {submit ? <OwlButton label={submit.label} icon={submit.icon} onPress={submit.onPress} disabled={submit.disabled} loading={submit.loading} style={styles.flex} /> : null}
        </View>
      </Animated.View>
    </View>
  );
}

function PaletteButton({ cell: c }: { cell: PaletteCell }) {
  const o = useOwl();
  const look =
    c.state === 'answered'
      ? { backgroundColor: o.gold, borderColor: o.gold, borderWidth: 1.5, color: o.onGold, borderStyle: 'solid' as const }
      : c.state === 'unanswered'
      ? { backgroundColor: o.surface, borderColor: o.muted, borderWidth: 2, color: o.ink, borderStyle: 'solid' as const }
      : { backgroundColor: o.surface2, borderColor: o.border, borderWidth: 1.5, color: o.muted, borderStyle: 'dashed' as const };
  return (
    <View style={[styles.cellSlot, c.current && [styles.ring, { borderColor: o.primary }]]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={c.accessibilityLabel}
        onPress={c.onPress}
        style={({ pressed }) => [styles.cell, { backgroundColor: look.backgroundColor, borderColor: look.borderColor, borderWidth: look.borderWidth, borderStyle: look.borderStyle }, pressed && styles.pressed]}
      >
        <OwlText variant="bodyStrong" color={look.color} style={styles.tabular}>
          {c.number}
        </OwlText>
      </Pressable>
      {c.marked ? <View style={[styles.cellMark, { backgroundColor: o.orange, borderColor: o.surface }]} /> : null}
    </View>
  );
}

function Legend({ label, dot }: { label: string; dot: object }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, dot]} />
      <OwlText variant="chip" muted>
        {label}
      </OwlText>
    </View>
  );
}

const chunk = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// ─── Finish / submit dialog ────────────────────────────────────────────────

/**
 * "Ready to submit?" as a dialog over the screen (drawn inside it), the still
 * confused owl sitting on top: a line of what it means, the counts as soft
 * tiles, the confirm (navy) and the way back (soft). The confirm runs the
 * screen's own submit, unchanged.
 */
export function FinishDialog({
  title,
  text,
  counts,
  confirm,
  cancelLabel,
  onCancel,
}: {
  title: string;
  text: string;
  counts: { label: string; value: number; tone: 'green' | 'slate' | 'orange' }[];
  confirm: BarAction;
  cancelLabel: string;
  onCancel: () => void;
}) {
  const o = useOwl();
  const reduce = useReducedMotion();
  const tone = (t: 'green' | 'slate' | 'orange') => (t === 'green' ? [o.greenSoft, o.greenInk] : t === 'slate' ? [o.slateSoft, o.slateInk] : [o.orangeSoft, o.orangeInk]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.dialogLayer]} accessibilityViewIsModal>
      <Animated.View entering={reduce ? undefined : FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: o.ink }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={cancelLabel} onPress={onCancel} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View style={styles.dialog}>
        <OwlMascot name={OwlMood.testSubmit} width={120} still tips={owlTips('submit')} bubbleSide="right" style={styles.dialogOwl} />
        <View accessibilityRole="alert" style={[styles.dialogCard, { backgroundColor: o.surface, borderColor: o.border }]}>
          <OwlText variant="cardTitle" accessibilityRole="header" style={[styles.center, styles.dialogTitle]}>
            {title}
          </OwlText>
          <OwlText variant="meta" muted style={styles.center}>
            {text}
          </OwlText>
          <View style={styles.countRow} accessible accessibilityLabel={counts.map((c) => `${c.label} ${c.value}`).join(', ')}>
            {counts.map((c) => {
              const [bg, fg] = tone(c.tone);
              return (
                <View key={c.label} style={[styles.countTile, { backgroundColor: bg }]}>
                  <OwlText variant="bigNumber" color={fg} style={[styles.center, styles.countValue]}>
                    {c.value}
                  </OwlText>
                  <OwlText variant="chip" color={fg} style={styles.center}>
                    {c.label}
                  </OwlText>
                </View>
              );
            })}
          </View>
          <OwlButton label={confirm.label} icon={confirm.icon} onPress={confirm.onPress} loading={confirm.loading} disabled={confirm.disabled} />
          <OwlButton label={cancelLabel} variant="soft" onPress={onCancel} />
        </View>
      </View>
    </View>
  );
}

// ─── Page turn between questions ───────────────────────────────────────────

/**
 * The page turn's state for one question screen (HANDOFF §5): `begin` starts a
 * turn (owl look, without Reduce Motion) and answers false while one is under
 * way, so the screen ignores that tap; a 1.3 s safety timer always ends it.
 * Give the screen's scroll view `onScroll={turn.onScroll}` (with
 * `scrollEventThrottle`), so the turning sheet starts from what was on screen.
 */
export function useQuestionTurn() {
  const owl = useLook().owl;
  const reduce = useReducedMotion();
  const [turn, setTurn] = useState<PageTurnSpec | null>(null);
  const turning = useRef(false);
  const seq = useRef(0);
  const scrollY = useRef(0);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  }, []);
  const end = useCallback(() => {
    turning.current = false;
    setTurn(null);
  }, []);
  useEffect(() => {
    if (!turn) return;
    const timer = setTimeout(end, PAGE_TURN_MS + 400);
    return () => clearTimeout(timer);
  }, [turn, end]);
  /** Starts the turn from one page to another; false while one is already turning (ignore the tap). */
  const begin = useCallback(
    (dir: 1 | -1, from: ReactNode, to: ReactNode) => {
      if (turning.current) return false;
      if (owl && !reduce) {
        turning.current = true;
        seq.current += 1;
        setTurn({ id: seq.current, dir, from, to, fromOffset: Math.max(0, scrollY.current) });
      }
      return true;
    },
    [owl, reduce]
  );
  return { turn, turning, begin, end, onScroll, animates: owl && !reduce };
}

export type QuestionTurn = ReturnType<typeof useQuestionTurn>;

/**
 * Wraps the question's page (inside the scrolling content). While a turn runs,
 * a still copy of the old page turns over the new one (or the earlier page
 * swings back on Previous), and the small reading owl rides the page edge.
 */
export function QuestionPageTurn({ state, children }: { state: QuestionTurn; children: ReactNode }) {
  return (
    <PageTurn
      fill={false}
      turn={state.turn}
      onEnd={state.end}
      rider={{ node: <OwlImage name={OwlMood.testQuestion} width={QUESTION_OWL_WIDTH} still />, at: { top: 0, right: 8 } }}
    >
      {children}
    </PageTurn>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  hidden: { opacity: 0 },
  topBar: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1.5, position: 'relative' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999 },
  timerText: { fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  saveLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 },
  answeredPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5 },
  answeredText: { fontSize: 13, lineHeight: 17 },
  sections: { gap: 8, marginTop: 12 },
  section: { height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center' },
  sectionText: { fontSize: 13, lineHeight: 17 },
  edge: { position: 'absolute', left: 0, right: 0, bottom: -1.5, height: 4 },
  edgeFill: { height: '100%', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingRight: QUESTION_OWL_WIDTH - 2 },
  page: { position: 'relative', paddingTop: OWL_HEADROOM, gap: 12 },
  owlSpot: { position: 'absolute', top: 0, right: 8, zIndex: 5 },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 },
  markPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5 },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12 },
  toolText: { fontSize: 13, lineHeight: 17 },
  bottomBar: { paddingTop: 12, paddingHorizontal: 16, borderTopWidth: 1.5, gap: 10 },
  bottomRow: { flexDirection: 'row', gap: 10 },
  barButton: { minHeight: 50 },
  prev: { flex: 1 },
  next: { flex: 1.4 },
  quietRow: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  quiet: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 },
  quietText: { fontSize: 14, lineHeight: 19 },
  scrim: { opacity: 0.55 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '86%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 18, paddingBottom: 24, boxShadow: '0px -10px 30px 0px rgba(0,0,0,0.25)' },
  grabber: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetClose: { width: 40, height: 40, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12, marginBottom: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 14, height: 14, borderRadius: 7 },
  sheetScroll: { flexGrow: 0 },
  sheetBody: { paddingBottom: 8 },
  groupTitle: { marginTop: 16, marginBottom: 8, fontSize: 13, lineHeight: 18 },
  cellRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cellSlot: { flex: 1, minWidth: 0, borderRadius: 19, borderWidth: 2, borderColor: 'transparent', padding: 1 },
  ring: { borderWidth: 2 },
  cell: { height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cellMark: { position: 'absolute', top: -2, right: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  dialogLayer: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 400, alignItems: 'center' },
  dialogOwl: { marginBottom: -46, zIndex: 2 },
  dialogCard: { width: '100%', borderWidth: 1.5, borderRadius: 28, paddingTop: 56, paddingHorizontal: 20, paddingBottom: 20, gap: 10, boxShadow: '0px 20px 50px 0px rgba(0,0,0,0.35)' },
  dialogTitle: { fontSize: 24, lineHeight: 29, fontFamily: OwlFont.heading.semibold },
  countRow: { flexDirection: 'row', gap: 8, marginTop: 6, marginBottom: 4 },
  countTile: { flex: 1, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16 },
  countValue: { fontSize: 24, lineHeight: 28 },
});
