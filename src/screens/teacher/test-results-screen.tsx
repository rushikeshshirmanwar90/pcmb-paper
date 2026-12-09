import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Badge, Button, ErrorView, LoadingView, Muted, Notice, useLoad, usePalette } from '@/components/kit';
import { StackScreen } from '@/components/stack-screen';
import { useSignedInUser } from '@/context/auth-context';
import { useDataVersion } from '@/context/data-version';
import { TestCompletedResults } from '@/screens/teacher/test-completed-results';
import { STATUS_WORDS } from '@/screens/teacher/test-schedule';
import { dateTimeLabel, schoolApi } from '@/services/school-api';

/** A test's results on their own page, opened from the Test Room card's "View result". */
export function TestResultsScreen({ testId }: { testId: string }) {
  const user = useSignedInUser();
  if (user.role !== 'teacher' && user.role !== 'tuition') {
    return <StackScreen title="Test result"><Notice title="Teacher access required" text="Only teachers and tuition administrators can see a test's results." /></StackScreen>;
  }
  return <ResultsPage testId={testId} />;
}

function ResultsPage({ testId }: { testId: string }) {
  const palette = usePalette();
  const router = useRouter();
  const version = useDataVersion();
  const { data, error, loading, refreshing, refresh, reload } = useLoad(() => schoolApi.test(testId), [testId, version]);
  const test = data?.test;

  return (
    <StackScreen title="Test result" subtitle="Scores, rankings and analysis" onRefresh={refresh} refreshing={refreshing}>
      {loading ? (
        <LoadingView label="Loading results…" />
      ) : error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : test && data ? (
        <>
          <View style={styles.heading}>
            <Badge label={STATUS_WORDS[test.status].label} tone={STATUS_WORDS[test.status].tone} />
            <Text accessibilityRole="header" style={[styles.title, { color: palette.foreground }]}>{test.title}</Text>
            <Text style={[styles.subtitle, { color: palette.mutedForeground }]}>
              {test.subject} · {(test.batches ?? [test.batch]).map((b) => b.name).join(', ')}
            </Text>
            <Muted>{test.status === 'closed' ? 'Closed' : test.status === 'open' ? 'Closes' : 'Opens'} {dateTimeLabel(test.status === 'scheduled' ? test.opensAt : test.closesAt)}</Muted>
          </View>
          {test.status === 'closed' ? (
            <TestCompletedResults test={test} questions={data.questions} />
          ) : (
            <>
              <Notice
                title="Results aren't ready yet"
                text={test.status === 'open'
                  ? `The test is still running (${test.submitted}/${test.batchStudents} submitted). Results appear here once it closes at ${dateTimeLabel(test.closesAt)}.`
                  : `The test opens ${dateTimeLabel(test.opensAt)}. Results appear here once it has closed.`}
              />
              <Button label="Manage test" variant="secondary" onPress={() => router.replace({ pathname: '/test/[testId]', params: { testId } } as Href)} />
            </>
          )}
        </>
      ) : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 4, alignItems: 'flex-start' },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  subtitle: { fontSize: 14, lineHeight: 21 },
});
