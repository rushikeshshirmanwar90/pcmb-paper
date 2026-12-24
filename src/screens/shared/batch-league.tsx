import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/app-text';
import { Card, EmptyView, ErrorView, Muted, SectionTitle, Segmented, SkeletonRows, StatGrid, StatTile, useLoad, usePalette } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { useDataVersion } from '@/context/data-version';
import { endsText, quietLine, teacherSummary, type LeagueBoard } from '@/engagement/league-format';
import { BoardRow } from '@/screens/student/league-screen';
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
 * A batch's weekly leaderboards for its teachers and the tuition (papers GET /api/teacher/league).
 * The batch board leads with what a teacher acts on: how many practised, and who went quiet (no XP
 * this week), then the board. The class & exam board covers every batch of the same program and
 * class. Students who hid from batchmates are listed and marked. XP is effort, never marks: for
 * shout-outs and reaching out early, not for ranking ability.
 */
export function BatchLeagueSection({ batchId }: { batchId: string }) {
  const palette = usePalette();
  const version = useDataVersion();
  const [board, setBoard] = useState<LeagueBoard>('batch');
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const { data, error, loading, reload } = useLoad(() => engagementApi.teacherLeague(batchId, board, week), [batchId, board, week, version]);
  const activity = data?.available ? data.activity : null;
  const when = week === 'last' ? 'last week' : 'this week';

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
          {activity ? (
            <>
              <StatGrid>
                <StatTile label={`Practised ${when}`} value={`${activity.active}/${activity.students}`} icon={{ ios: 'person.3', android: 'groups' }} tone="primary" />
                <StatTile label="Batch XP" value={activity.totalXp.toLocaleString('en-IN')} icon={{ ios: 'bolt', android: 'bolt' }} tone="success" />
                <StatTile label="Hidden" value={activity.hidden} icon={{ ios: 'eye.slash', android: 'visibility_off' }} tone="neutral" />
              </StatGrid>
              {activity.quiet.length ? (
                <Card style={{ backgroundColor: palette.warningSoft, borderColor: palette.warningBorder }}>
                  <Text style={[styles.quietTitle, { color: palette.warningInk }]}>Quiet {when}: {activity.quiet.length}</Text>
                  <Text style={[styles.quietNames, { color: palette.foreground }]} accessibilityLabel={`No XP ${when}: ${activity.quiet.join(', ')}`}>
                    {quietLine(activity.quiet, 6)}
                  </Text>
                  <Muted>No practice, tests or self-assessments {when}. A word from you brings most students back.</Muted>
                </Card>
              ) : (
                <Muted>Everyone in this batch practised {when}.</Muted>
              )}
            </>
          ) : null}

          <SectionTitle title={data.boardName} action={week === 'this' ? <Muted>{endsText(data.endsAt)}</Muted> : undefined} />
          {data.top.length ? (
            <Card style={styles.list}>
              {data.top.map((row, i) => (
                <BoardRow key={`${i}-${row.name}`} row={{ ...row, you: false }} hidden={row.hidden} />
              ))}
            </Card>
          ) : (
            <Card>
              <EmptyView icon={{ ios: 'person.3', android: 'groups' }} title="No XP yet" text="Students earn XP by practising, fixing mistakes, self-assessments and tests." />
            </Card>
          )}
          <Muted>XP counts effort, not marks. Students see only the top 10 and themselves; those who hid see only their own rank.</Muted>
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
  list: { paddingVertical: 6, paddingHorizontal: 6, gap: 2 },
  quietTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  quietNames: { fontSize: 15, fontWeight: '600', marginBottom: 6 },
});
