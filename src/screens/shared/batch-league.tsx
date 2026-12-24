import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Badge, Card, EmptyView, ErrorView, ListRow, Muted, Segmented, SkeletonRows, useLoad, usePalette } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { useDataVersion } from '@/context/data-version';
import { endsText, teacherRank, teacherSummary, type LeagueBoard } from '@/engagement/league-format';
import { engagementApi } from '@/services/engagement-api';

const BOARDS: { value: LeagueBoard; label: string }[] = [
  { value: 'batch', label: 'This batch' },
  { value: 'cohort', label: 'Class & exam' },
];
const WEEKS: { value: 'this' | 'last'; label: string }[] = [
  { value: 'this', label: 'This week' },
  { value: 'last', label: 'Last week' },
];

/**
 * A batch's weekly leaderboards for its teachers and the tuition (papers GET /api/teacher/league):
 * the batch, or every batch of the same program and class. Everyone who earned XP is listed, students
 * who hid from batchmates included and marked. XP is effort (practice, fixed mistakes, tests), never
 * marks: it is for shout-outs and spotting who has gone quiet, not for ranking ability.
 */
export function BatchLeagueSection({ batchId }: { batchId: string }) {
  const palette = usePalette();
  const version = useDataVersion();
  const [board, setBoard] = useState<LeagueBoard>('batch');
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const { data, error, loading, reload } = useLoad(() => engagementApi.teacherLeague(batchId, board, week), [batchId, board, week, version]);

  return (
    <>
      <Segmented label="Which board" value={board} onChange={setBoard} options={BOARDS} />
      <Segmented label="Which week" value={week} onChange={setWeek} options={WEEKS} />
      {loading && !data ? (
        <SkeletonRows rows={6} label="Loading the board" />
      ) : error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : data && !data.available ? (
        <Card>
          <EmptyView icon={{ ios: 'trophy', android: 'emoji_events' }} title={data.reason === 'off' ? 'Leaderboards are off' : 'No class & exam board'} text={teacherSummary(data, week)} />
        </Card>
      ) : data && data.available ? (
        <>
          <Card>
            <Text style={[styles.headline, { color: palette.foreground }]} accessibilityRole="header">
              {data.boardName}
            </Text>
            <Muted>
              {teacherSummary(data, week)}
              {week === 'this' ? ` · ${endsText(data.endsAt)}` : ''}
            </Muted>
          </Card>
          {data.top.length ? (
            <Card style={styles.flush}>
              {data.top.map((row, i) => (
                <ListRow
                  key={`${i}-${row.name}`}
                  title={row.hidden ? row.name : `${teacherRank(row)}  ${row.name}`}
                  subtitle={`Level ${row.level} · ${row.title}`}
                  right={
                    <View style={styles.right}>
                      {row.hidden ? <Badge label="Hidden" /> : null}
                      <Text style={[styles.xp, { color: palette.foreground }]}>{row.xp} XP</Text>
                    </View>
                  }
                  last={i === data.top.length - 1}
                  accessibilityLabel={`${row.hidden ? 'Hidden from batchmates' : `Rank ${row.rank}`}, ${row.name}, level ${row.level} ${row.title}, ${row.xp} XP`}
                />
              ))}
            </Card>
          ) : (
            <Card>
              <EmptyView icon={{ ios: 'person.3', android: 'groups' }} title="No XP yet" text="Students earn XP by practising, fixing mistakes, self-assessments and tests." />
            </Card>
          )}
          <Muted>XP counts effort, not marks. Students see only the top 10 and themselves; those who hid see their own rank only. XP earned between midnight and 5 am isn’t counted.</Muted>
        </>
      ) : null}
    </>
  );
}

/** The leaderboards as a page of their own (the tuition's Batch details links here). */
export function BatchLeagueScreen({ batchId }: { batchId: string }) {
  return (
    <StackScreen title="League" subtitle="Weekly leaderboards">
      <BatchLeagueSection batchId={batchId} />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  headline: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  xp: { fontSize: 15, fontWeight: '700' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flush: { paddingVertical: 4 },
});
