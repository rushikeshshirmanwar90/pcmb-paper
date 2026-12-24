import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Button, DetailSheet, Muted, ProgressBar, SectionTitle, usePalette } from '@/components/kit';
import type { MeSnapshot } from '@/engagement/engagement-store';
import { earnNotes, earnRows, goalLabel, levelFill, nextTitleLine, streakLabel } from '@/engagement/progress-format';

/**
 * "Your progress", opened from Home's progress header: the level and the next title, today's goal
 * and the streak, and how XP is earned at the student's level, in the server's own numbers (so a
 * smaller award for an Easy question is explained, not a surprise). Then the way to the league.
 */
export function ProgressSheet({ me, visible, onClose }: { me: MeSnapshot; visible: boolean; onClose: () => void }) {
  const palette = usePalette();
  const router = useRouter();
  const next = nextTitleLine(me.xp, me.earn);
  return (
    <DetailSheet visible={visible} title="Your progress" onClose={onClose}>
      <View style={[styles.level, { backgroundColor: palette.violetSoft }]}>
        <Text style={[styles.levelNumber, { color: palette.violet }]}>Level {me.xp.level}</Text>
        {me.xp.title ? <Text style={[styles.levelTitle, { color: palette.foreground }]}>{me.xp.title}</Text> : null}
        <View style={styles.bar}>
          <ProgressBar value={levelFill(me.xp) * 100} color={palette.violet} />
        </View>
        <Text style={[styles.caption, { color: palette.foreground }]}>
          {me.xp.toNext} XP to level {me.xp.level + 1} · {me.xp.total} XP in all
        </Text>
        {next ? <Muted>Next title: {next}</Muted> : null}
      </View>

      <View style={styles.facts}>
        <Text style={[styles.fact, { color: palette.foreground }]}>{goalLabel(me.today)}</Text>
        <Text style={[styles.fact, { color: palette.foreground }]}>{streakLabel(me.streak)}</Text>
      </View>

      {me.earn ? (
        <>
          <SectionTitle title="How you earn XP" />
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
        </>
      ) : null}

      <Button
        label="See this week's league"
        variant="secondary"
        icon={{ ios: 'trophy', android: 'emoji_events' }}
        onPress={() => {
          onClose();
          router.push('/league' as never);
        }}
      />
    </DetailSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  level: { borderRadius: 18, padding: 16, gap: 4, marginBottom: 12 },
  levelNumber: { fontSize: 15, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  levelTitle: { fontSize: 26, fontWeight: '900' },
  bar: { marginTop: 8, marginBottom: 6 },
  caption: { fontSize: 14, fontWeight: '600' },
  facts: { gap: 6, marginBottom: 8 },
  fact: { fontSize: 15 },
  table: { borderWidth: 1, borderRadius: 14, marginBottom: 10 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
  rowLabel: { fontSize: 14.5, fontWeight: '600' },
  rowNote: { fontSize: 12.5, marginTop: 2 },
  rowValue: { fontSize: 15, fontWeight: '800' },
});
