import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, EmptyView, ErrorText, ErrorView, LoadingView, Muted, Notice, useLoad, usePalette } from '@/components/kit';
import { confirmAction } from '@/components/account-section';
import { StackScreen } from '@/components/stack-screen';
import { useSignedInUser } from '@/context/auth-context';
import { BriefBlock } from '@/screens/shared/topic-performance';
import { schoolApi, type TestBriefs } from '@/services/school-api';

type Topic = TestBriefs['topics'][number];

/**
 * A test's AI topic notes for its teachers to check, from the moment the test is set: each topic's brief
 * (or why it has none), with hide, show and rewrite. Students see a brief only with their released result.
 */
export function TestBriefsScreen({ testId }: { testId: string }) {
  const user = useSignedInUser();
  if (user.role !== 'teacher' && user.role !== 'tuition') {
    return <StackScreen title="Topic notes"><Notice title="Teacher access required" text="Only teachers and tuition administrators can review a test's topic notes." /></StackScreen>;
  }
  return <BriefsPage testId={testId} />;
}

function BriefsPage({ testId }: { testId: string }) {
  const { data, error, loading, refreshing, refresh, reload } = useLoad(() => schoolApi.testBriefs(testId), [testId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (briefId: string, action: 'hide' | 'show' | 'regenerate') => {
    setBusy(briefId);
    setActionError(null);
    try {
      await schoolApi.changeBrief(testId, briefId, action);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <StackScreen title="Topic notes (AI)" subtitle="Check them before students see them" onRefresh={refresh} refreshing={refreshing}>
      {loading ? (
        <LoadingView label="Loading topic notes…" />
      ) : error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : !data ? null : !data.available ? (
        <Notice title="Topic notes are off" text="No AI model is set up on the server, so no topic notes are written." />
      ) : !data.topics.length ? (
        <Card>
          <EmptyView icon={{ ios: 'doc.text', android: 'description' }} title="No topics" text="This test's questions have no chapter or topic, so there is nothing to write notes for." />
        </Card>
      ) : (
        <>
          <Muted>
            Written by AI from this test’s own solutions, one note per topic. Students see a note only with their result, on topics they did badly in. Hide any note that is wrong.
          </Muted>
          <ErrorText message={actionError} />
          {data.topics.map((t) => (
            <TopicCard key={t.key} t={t} canEdit={data.canEdit} busy={busy} onAct={act} />
          ))}
        </>
      )}
    </StackScreen>
  );
}

const STATUS: Record<Topic['brief']['status'], { label: string; tone: 'success' | 'neutral' | 'danger' | 'warning' }> = {
  ready: { label: 'READY', tone: 'success' },
  pending: { label: 'BEING WRITTEN', tone: 'neutral' },
  failed: { label: 'COULD NOT WRITE', tone: 'danger' },
  none: { label: 'NO NOTE', tone: 'neutral' },
};

function TopicCard({ t, canEdit, busy, onAct }: { t: Topic; canEdit: boolean; busy: string | null; onAct: (briefId: string, action: 'hide' | 'show' | 'regenerate') => Promise<void> }) {
  const palette = usePalette();
  const b = t.brief;
  const id = b.status === 'ready' || b.status === 'failed' ? b.id : null;
  const rewrite = () =>
    id &&
    confirmAction('Write this note again?', 'The AI writes a new note for this topic from the same solutions. It can take a few minutes.', 'Write again', () => void onAct(id, 'regenerate'));
  return (
    <Card>
      <View style={styles.top}>
        <Text style={[styles.label, { color: palette.foreground }]}>{t.topic || t.chapter}</Text>
        <Badge label={STATUS[b.status].label} tone={STATUS[b.status].tone} />
      </View>
      <Text style={[styles.detail, { color: palette.mutedForeground }]}>
        {t.subject}
        {t.topic && t.chapter ? ` · ${t.chapter}` : ''} · {t.usable} of {t.questions} question{t.questions === 1 ? '' : 's'} usable
      </Text>
      {b.status === 'ready' || b.status === 'pending' ? <BriefBlock brief={b} /> : null}
      {b.status === 'failed' ? <Muted>The AI’s reply could not be used. You can ask it to write the note again.</Muted> : null}
      {b.status === 'none' ? <Muted>No question here can be read by the AI: each has a figure, no answer key, or a solution that only states the answer.</Muted> : null}
      {canEdit && id ? (
        <View style={styles.actions}>
          {b.status === 'ready' ? (
            <Button size="sm" variant="secondary" label={b.hidden ? 'Show to students' : 'Hide from students'} disabled={busy === id} onPress={() => void onAct(id, b.hidden ? 'show' : 'hide')} />
          ) : null}
          <Button size="sm" variant="ghost" label="Write again" disabled={busy === id} onPress={rewrite} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  label: { flex: 1, fontSize: 15, fontWeight: '700' },
  detail: { fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
