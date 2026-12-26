import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Card, Chips, EmptyView, ErrorView, ListRow, Muted, Screen, SectionTitle, useLoad } from '@/components/kit';
import { SkeletonCard, StaleNotice } from '@/components/states';
import { useDataVersion } from '@/context/data-version';
import { useActiveTabKey } from '@/context/tab-context';
import { useCacheKeys } from '@/hooks/use-cache-keys';
import { SyllabusProgressView } from '@/screens/shared/syllabus-progress';
import { dayLabel, schoolApi } from '@/services/school-api';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

/** The teacher's Syllabus tab key. */
export const TEACHER_SYLLABUS_TAB = 'syllabus';

const RECENT_SHOWN = 8;

/**
 * The teacher's Syllabus tab: mark what each batch has been taught. Pick a
 * batch, then a subject you teach in it, open a chapter and tick the topics
 * covered (dated today); the batch's students see them at once. It is the
 * same marking as a batch page's Syllabus view and Home's Mark covered, one
 * tap from anywhere. The batch's latest covered topics are listed below.
 */
export function TeacherSyllabusScreen() {
  const version = useDataVersion();
  const keys = useCacheKeys();
  // The batch list is the overview's, shared with Home, Batches, Tests and Profile: one request between them.
  const overview = useLoad(() => schoolApi.teacherOverview(), [version, keys.teacherOverview], { cacheKey: keys.teacherOverview });
  const allBatches = overview.data?.batches ?? [];
  // Only batches where the teacher has a subject to mark.
  const batches = allBatches.filter((b) => b.mySubjects.length > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const batch = batches.find((b) => b.id === picked) ?? batches[0] ?? null;

  // Tabs stay mounted, so ticks made elsewhere (Home's Mark covered, a batch's
  // page) load once the teacher comes back here. Ticks made on this tab show at
  // once, so they don't reload the list while it's on screen.
  const active = useActiveTabKey() === TEACHER_SYLLABUS_TAB;
  const [wasActive, setWasActive] = useState(active);
  const [seenVersion, setSeenVersion] = useState(version);
  const [round, setRound] = useState(0);
  if (active !== wasActive) {
    setWasActive(active);
    if (active && version !== seenVersion) setSeenVersion(version);
  }

  // Tagged with its batch, so switching batches never shows the last one's list.
  const recent = useLoad(
    () => (batch ? schoolApi.progress(batch.id).then((p) => ({ batchId: batch.id, entries: p.recent })) : Promise.resolve(null)),
    [batch?.id, version, round]
  );
  const recentEntries = recent.data && recent.data.batchId === batch?.id ? recent.data.entries : null;

  const refresh = () => {
    overview.refresh();
    setRound((n) => n + 1);
  };

  return (
    <Screen title="Syllabus" subtitle="Mark the topics each batch has covered" onRefresh={refresh} refreshing={overview.refreshing}>
      {overview.loading ? (
        <SkeletonCard rows={4} label="your batches' syllabus" />
      ) : overview.error && !overview.data ? (
        <ErrorView message={overview.error} onRetry={overview.reload} />
      ) : !batch ? (
        <Card>
          <EmptyView
            icon={{ ios: 'checklist', android: 'checklist' }}
            title="Nothing to mark yet"
            text={
              allBatches.length
                ? "You don't teach a subject in your batches yet. Your tuition sets your subjects."
                : 'Your tuition assigns you to batches and subjects. Their syllabus shows here once it does.'
            }
          />
        </Card>
      ) : (
        <>
          {overview.error ? <StaleNotice message={overview.error} onRetry={overview.reload} /> : null}

          {batches.length > 1 ? (
            <Chips
              label="Batch"
              choices={batches.map((b) => b.id)}
              selected={batch.id}
              onChange={setPicked}
              labels={Object.fromEntries(batches.map((b) => [b.id, b.name]))}
            />
          ) : (
            <SectionTitle title={batch.name} />
          )}

          {/* Keyed by batch: a new batch starts on its own first subject. */}
          <SyllabusProgressView key={batch.id} batchId={batch.id} subjects={batch.mySubjects} editable refreshKey={`${seenVersion}:${round}`} />

          <SectionTitle title="Recently covered" />
          {recentEntries === null ? (
            recent.error ? (
              <StaleNotice message={recent.error} onRetry={recent.reload} />
            ) : (
              <SkeletonCard rows={2} label="recently covered topics" />
            )
          ) : recentEntries.length ? (
            <Card style={styles.listCard}>
              {recentEntries.slice(0, RECENT_SHOWN).map((p, i, list) => (
                <ListRow
                  key={p.id}
                  title={syllabusLabel(p.topic || p.chapter)}
                  subtitle={`${p.subject} · ${p.topic ? `${syllabusLabel(p.chapter)} · ` : ''}${dayLabel(p.coveredOn)}${p.teacher ? ` · ${p.teacher}` : ''}`}
                  last={i === list.length - 1}
                />
              ))}
            </Card>
          ) : (
            <Muted>No topics marked in {batch.name} yet.</Muted>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  listCard: { paddingVertical: 0 },
});
