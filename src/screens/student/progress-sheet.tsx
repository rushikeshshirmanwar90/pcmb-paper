import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Button, DetailSheet, Icon, IconTile, Muted, ProgressBar, SectionTitle, usePalette, type IconName } from '@/components/kit';
import { useTabNavigation } from '@/context/tab-context';
import type { MeSnapshot } from '@/engagement/engagement-store';
import { earnNotes, earnRows, goalFill, isRestTime, levelFill, nextTitleLine, streakLabel, todayLine, waysToEarn, type EarnWay } from '@/engagement/progress-format';
import { Disclosure } from '@/features/ai-learning/explanation-view';
import { useContinueItem } from '@/screens/student/practice/continue-card';
import { face } from '@/design/type';

/**
 * "Your progress", opened from Home's progress header. It answers "where do I earn XP now?" first:
 * today's goal and what's left, one main button (continue what's unfinished, else practise), then
 * the places XP comes from, each one tap away. The level comes after, in one card. How XP is
 * counted (the server's numbers at the student's level) stays folded, for whoever wants it.
 */
export function ProgressSheet({ me, visible, onClose }: { me: MeSnapshot; visible: boolean; onClose: () => void }) {
  // The body (and its "Continue" lookups) mounts on the first open, not with Home.
  const [opened, setOpened] = useState(visible);
  if (visible && !opened) setOpened(true);
  return (
    <DetailSheet visible={visible} title="Your progress" onClose={onClose}>
      {opened ? <SheetBody me={me} onClose={onClose} /> : null}
    </DetailSheet>
  );
}

// The same icons as the tabs they open (role-tabs.tsx), so each row looks like where it goes.
const WAY_ICON: Record<EarnWay, IconName> = {
  practice: { ios: 'book', android: 'menu_book' },
  plan: { ios: 'sparkles', android: 'auto_awesome' },
  syllabus: { ios: 'map', android: 'map' },
  tests: { ios: 'list.clipboard', android: 'assignment' },
};

function SheetBody({ me, onClose }: { me: MeSnapshot; onClose: () => void }) {
  const palette = usePalette();
  const router = useRouter();
  const { goToTab } = useTabNavigation();
  const resume = useContinueItem();
  const rest = isRestTime(new Date());
  const next = nextTitleLine(me.xp, me.earn);
  // Close first, so the sheet isn't left open over the place it opened.
  const go = (to: () => void) => {
    onClose();
    to();
  };
  const open: Record<EarnWay, () => void> = {
    practice: () => goToTab('practice'),
    plan: () => router.push('/ai-learning' as never),
    syllabus: () => goToTab('syllabus'),
    tests: () => goToTab('tests'),
  };

  return (
    <>
      <View style={[styles.today, { backgroundColor: palette.muted, borderColor: palette.border }]}>
        <View style={styles.todayTop} accessible accessibilityLabel={`Today: ${me.today.xp} of ${me.today.goal} XP. ${todayLine(me.today, me.earn)}`}>
          <Text style={[styles.todayNumber, { color: palette.foreground }]}>
            {Math.max(0, me.today.xp)}
            <Text style={[styles.todayOf, { color: palette.mutedForeground }]}> / {me.today.goal} XP today</Text>
          </Text>
          {me.today.goalMet ? <Icon name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }} size={22} color={palette.success} /> : null}
        </View>
        <ProgressBar value={goalFill(me.today) * 100} />
        <Text style={[styles.todayLine, { color: palette.foreground }]}>{todayLine(me.today, me.earn)}</Text>
        <Muted>{streakLabel(me.streak)}</Muted>
      </View>

      {/* One main step. At night: rest, not more work (the streak is decided by the goal, not by staying up). */}
      {rest ? (
        <Muted style={styles.rest}>{"It's late. Sleep locks in today's learning. See you tomorrow 🌙"}</Muted>
      ) : resume ? (
        <Button
          label={`Continue: ${resume.name}`}
          icon={resume.icon}
          variant={me.today.goalMet ? 'secondary' : 'primary'}
          accessibilityLabel={`Continue ${resume.name}. ${resume.meta}`}
          onPress={() => go(() => router.push(resume.href))}
        />
      ) : (
        <Button
          label={me.today.goalMet ? 'Keep practising' : 'Practise PYQs'}
          icon={WAY_ICON.practice}
          variant={me.today.goalMet ? 'secondary' : 'primary'}
          onPress={() => go(open.practice)}
        />
      )}

      <SectionTitle title="Ways to earn XP" />
      <View style={[styles.ways, { borderColor: palette.border }]}>
        {waysToEarn(me.earn).map((w, i, all) => (
          <Pressable
            key={w.way}
            accessibilityRole="button"
            accessibilityLabel={`${w.label}. ${w.detail}`}
            onPress={() => go(open[w.way])}
            style={({ pressed }) => [styles.way, i < all.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }, pressed && { backgroundColor: palette.muted }]}
          >
            <IconTile icon={WAY_ICON[w.way]} tone={w.way === 'practice' ? 'accent' : 'neutral'} size={36} />
            <View style={styles.flex}>
              <Text style={[styles.wayLabel, { color: palette.foreground }]}>{w.label}</Text>
              <Text style={[styles.wayDetail, { color: palette.mutedForeground }]}>{w.detail}</Text>
            </View>
            <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={16} color={palette.mutedForeground} />
          </Pressable>
        ))}
      </View>

      <View style={[styles.level, { backgroundColor: palette.violetSoft }]} accessible accessibilityLabel={`Level ${me.xp.level}${me.xp.title ? `, ${me.xp.title}` : ''}. ${me.xp.toNext} XP to level ${me.xp.level + 1}.${next ? ` Next title: ${next}.` : ''}`}>
        <View style={styles.levelTop}>
          <Text style={[styles.levelName, { color: palette.foreground }]}>
            Lv {me.xp.level}
            {me.xp.title ? <Text style={{ color: palette.violet }}> · {me.xp.title}</Text> : null}
          </Text>
          <Text style={[styles.levelLeft, { color: palette.foreground }]}>{me.xp.toNext} XP to Lv {me.xp.level + 1}</Text>
        </View>
        <ProgressBar value={levelFill(me.xp) * 100} color={palette.violet} />
        <Muted>
          {next ? `Next title: ${next} · ` : ''}
          {me.xp.total} XP in all
        </Muted>
      </View>

      <Button
        label="See this week's league"
        variant="secondary"
        icon={{ ios: 'trophy', android: 'emoji_events' }}
        onPress={() => go(() => router.push('/league' as never))}
      />

      {/* The full rules, folded like the Learn page's notes: there when wanted, not every time. */}
      {me.earn ? (
        <Disclosure icon={{ ios: 'info.circle', android: 'info' }} title="How XP is counted">
          <View style={[styles.table, { borderColor: palette.border }]}>
            {earnRows(me.earn).map((row, i, all) => (
              <View
                key={row.label}
                style={[styles.tableRow, i < all.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }]}
                accessible
                accessibilityLabel={`${row.label}: ${row.value}${row.note ? `. ${row.note}` : ''}`}
              >
                <View style={styles.flex}>
                  <Text style={[styles.rowLabel, { color: palette.foreground }]}>{row.label}</Text>
                  {row.note ? <Text style={[styles.rowNote, { color: palette.mutedForeground }]}>{row.note}</Text> : null}
                </View>
                <Text style={[styles.rowValue, { color: palette.foreground }]}>{row.value}</Text>
              </View>
            ))}
          </View>
          {earnNotes(me.earn).map((note) => (
            <Muted key={note}>{note}</Muted>
          ))}
        </Disclosure>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  today: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8, marginBottom: 12 },
  todayTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  todayNumber: { fontSize: 28, fontFamily: face.bold, fontVariant: ['tabular-nums'], flexShrink: 1 },
  todayOf: { fontSize: 15, fontFamily: face.semibold },
  todayLine: { fontSize: 15, lineHeight: 21, fontFamily: face.semibold },
  rest: { marginBottom: 4 },
  ways: { borderWidth: 1, borderRadius: 14, marginBottom: 14, overflow: 'hidden' },
  way: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 12, minHeight: 56 },
  wayLabel: { fontSize: 15, fontFamily: face.bold },
  wayDetail: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  level: { borderRadius: 18, padding: 14, gap: 8, marginBottom: 12 },
  levelTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 10, rowGap: 2 },
  levelName: { fontSize: 18, fontFamily: face.bold },
  levelLeft: { fontSize: 13.5, fontFamily: face.semibold },
  table: { borderWidth: 1, borderRadius: 14, marginBottom: 10 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
  rowLabel: { fontSize: 14.5, fontWeight: '600' },
  rowNote: { fontSize: 12.5, marginTop: 2 },
  rowValue: { fontSize: 15, fontWeight: '800' },
});
