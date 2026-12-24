import React, { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Card, EmptyView, ErrorText, ErrorView, ListRow, Muted, Screen, Segmented, SectionTitle, SkeletonRows, useLoad, usePalette } from '@/components/kit';
import { useEngagement } from '@/engagement/engagement-provider';
import { endsText, lastWeekLine, leagueLine, rowLabel, type LeagueBoard, type LeagueView } from '@/engagement/league-format';
import { engagementApi } from '@/services/engagement-api';

/**
 * The weekly leaderboards (papers GET /api/league): "My batch" and "My class & exam" (e.g. 11th NEET,
 * every batch). Top 10 and you; name, level and weekly XP only, never marks. A student can hide
 * from batchmates and still see their own rank. Effort, not ability: the board resets every Monday.
 */
export function LeagueScreen() {
  const palette = usePalette();
  const { enabled } = useEngagement();
  const [board, setBoard] = useState<LeagueBoard>('batch');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { data, error, loading, refreshing, refresh, reload, setData } = useLoad(() => engagementApi.league(board), [board]);

  const setHidden = async (hidden: boolean) => {
    setSaving(true);
    setSaveError(null);
    try {
      await engagementApi.setLeagueHidden(hidden);
      setData((v: LeagueView | null) => (v && v.available && v.me ? { ...v, me: { ...v.me, hidden } } : v));
      reload();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const boards = data?.boards ?? [];
  const labelOf = (b: LeagueBoard) => (b === 'batch' ? 'My batch' : boards.find((x) => x.board === 'cohort')?.name ?? 'Class & exam');

  return (
    <Screen title="League" subtitle="This week" onRefresh={refresh} refreshing={refreshing}>
      {enabled === false ? (
        <Card>
          <EmptyView icon={{ ios: 'trophy', android: 'emoji_events' }} title="Leaderboards are off" text="Your tuition has XP and leaderboards switched off." />
        </Card>
      ) : (
        <>
          {boards.length > 1 ? (
            <Segmented label="Which board" value={board} onChange={setBoard} options={boards.map((b) => ({ value: b.board, label: labelOf(b.board) }))} />
          ) : null}
          {loading && !data ? (
            <SkeletonRows rows={6} label="Loading the board" />
          ) : error && !data ? (
            <ErrorView message={error} onRetry={reload} />
          ) : data && !data.available ? (
            <Card>
              <EmptyView icon={{ ios: 'trophy', android: 'emoji_events' }} title={data.reason === 'off' ? 'Leaderboards are off' : 'Not on this board'} text={leagueLine(data)} />
            </Card>
          ) : data && data.available ? (
            <>
              <Card>
                <Text style={[styles.headline, { color: palette.foreground }]} accessibilityRole="header">
                  {leagueLine(data)}
                </Text>
                <Muted>
                  {data.boardName} · {endsText(data.endsAt)}
                  {lastWeekLine(data) ? ` · ${lastWeekLine(data)}` : ''}
                </Muted>
              </Card>

              <SectionTitle title="Top this week" />
              {data.shown && data.top.length ? (
                <Card style={styles.flush}>
                  {data.top.map((row, i) => (
                    <ListRow
                      key={`${row.rank}-${row.name}`}
                      title={`#${row.rank}  ${row.you ? 'You' : row.name}`}
                      subtitle={`Level ${row.level} · ${row.title}`}
                      right={<Text style={[styles.xp, { color: row.you ? palette.primary : palette.foreground }]}>{row.xp} XP</Text>}
                      last={i === data.top.length - 1}
                      accessibilityLabel={rowLabel(row)}
                    />
                  ))}
                </Card>
              ) : (
                <Card>
                  <EmptyView icon={{ ios: 'person.3', android: 'groups' }} title="The board isn't up yet" text="It shows once 4 batchmates have earned XP this week. Practice counts, and so do tests." />
                </Card>
              )}

              <SectionTitle title="Privacy" />
              <Card>
                <View style={styles.setting}>
                  <View style={styles.flex}>
                    <Text style={[styles.settingTitle, { color: palette.foreground }]}>Hide me from leaderboards</Text>
                    <Muted>Batchmates won’t see you. You still see your own rank, and your teachers still see your effort.</Muted>
                  </View>
                  <Switch
                    accessibilityLabel="Hide me from leaderboards"
                    value={!!data.me?.hidden}
                    disabled={saving}
                    onValueChange={setHidden}
                    trackColor={{ false: palette.borderStrong, true: palette.primary }}
                    thumbColor={palette.card}
                    ios_backgroundColor={palette.secondary}
                  />
                </View>
                <ErrorText message={saveError} />
              </Card>
              <Muted>Boards show XP from practice, fixing mistakes, self-assessments and tests, Monday to Sunday. Marks are never shown. XP earned between midnight and 5 am doesn’t count here: sleep is part of studying.</Muted>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headline: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  xp: { fontSize: 15, fontWeight: '700' },
  flush: { paddingVertical: 0, paddingHorizontal: 0 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  flex: { flex: 1 },
});
