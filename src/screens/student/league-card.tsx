import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Card, Icon, ProgressBar, useLoad, usePalette } from '@/components/kit';
import { useEngagement } from '@/engagement/engagement-provider';
import { homeLeagueLine, istWeekday, rankProgress } from '@/engagement/league-format';
import { engagementApi } from '@/services/engagement-api';

/**
 * Home's league snapshot, below today's work: a rank chip, one line ("#4 · 54 XP to #3", or last
 * week's result on Mondays) and a thin bar to the next rank; opens the League screen. Loads on its
 * own so it never holds Home up, and shows nothing when the tuition has XP or leaderboards off,
 * when it fails to load, or when the student isn't on a board.
 */
export function LeagueCard({ version }: { version: number }) {
  const router = useRouter();
  const palette = usePalette();
  const { enabled } = useEngagement();
  const { data } = useLoad(() => engagementApi.league('batch'), [version], { enabled: enabled === true });
  if (enabled !== true || !data || !data.available) return null;
  const rank = data.me?.rank ?? null;
  const line = homeLeagueLine(data);
  const monday = istWeekday() === 1 && !!data.lastWeek;
  const showBar = !monday && rank !== null && rank > 1 && data.shown;
  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`League, ${data.boardName}. ${line}. Opens this week's leaderboards.`}
        onPress={() => router.push('/league' as never)}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={[styles.chip, { backgroundColor: rank === 1 && !monday ? palette.warningSoft : palette.primarySoft }]}>
          {rank === null || monday ? (
            <Icon name={{ ios: 'trophy', android: 'emoji_events' }} color={palette.primaryInk} size={18} />
          ) : (
            <Text style={[styles.chipText, { color: rank === 1 ? palette.warningInk : palette.primaryInk }]}>#{rank}</Text>
          )}
        </View>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: palette.foreground }]}>{monday ? 'Last week’s league' : `League · ${data.boardName}`}</Text>
          <Text style={[styles.line, { color: palette.mutedForeground }]} numberOfLines={1}>
            {line}
          </Text>
          {showBar ? (
            <View style={styles.bar}>
              <ProgressBar value={rankProgress(data) * 100} />
            </View>
          ) : null}
        </View>
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={18} />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 4 },
  body: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  chip: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 16, fontWeight: '900' },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700' },
  line: { fontSize: 13.5, marginTop: 2 },
  bar: { marginTop: 8 },
  pressed: { opacity: 0.7 },
});
