import { useMemo } from 'react';
import { useLoad } from '@/components/kit';
import { useSignedInUser } from '@/context/auth-context';
import { useDataVersion } from '@/context/data-version';
import { useCacheKeys } from '@/hooks/use-cache-keys';
import { schoolApi, type TeacherOverview } from '@/services/school-api';
import { tuitionApi } from '@/services/tuition-api';

/** A batch as the Test Room uses it: its details and the subjects the user may set tests in. */
export type TestRoomBatch = TeacherOverview['batches'][number];

/**
 * The batches the Test Room lists and edits tests for. A teacher's come from
 * their overview (shared with Home and Batches, one request); a tuition
 * account's are all its batches, with every subject of each, since the tuition
 * may set and change any test (the server allows the same).
 */
export function useTestRoomBatches({ enabled = true }: { enabled?: boolean } = {}) {
  const { role } = useSignedInUser();
  const keys = useCacheKeys();
  const version = useDataVersion();
  const tuition = role === 'tuition';
  const overview = useLoad(() => schoolApi.teacherOverview(), [version, keys.teacherOverview], { enabled: enabled && !tuition, cacheKey: keys.teacherOverview });
  const own = useLoad(() => tuitionApi.batches(), [version], { enabled: enabled && tuition, cacheKey: 'batches' });
  const source = tuition ? own : overview;
  const data = useMemo<TestRoomBatch[] | null>(
    () => (tuition
      ? own.data?.map((b) => ({ ...b, mySubjects: b.subjects, coverage: (b as Partial<TestRoomBatch>).coverage })) as TestRoomBatch[] | undefined
      : overview.data?.batches) ?? null,
    [tuition, own.data, overview.data]
  );
  return { data, loading: source.loading, error: source.error, reload: source.reload };
}
