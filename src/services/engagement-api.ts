import { api } from '@/services/api-client';
import { engagementStore, type EngagementField, type MeResponse } from '@/engagement/engagement-store';
import type { LeagueBoard, LeagueView, TeacherLeagueView } from '@/engagement/league-format';

// The student's progress from papers (GET /api/engagement/me). Students only;
// the server answers { enabled: false } when the tuition has it switched off.

export type { EngagementField, MeResponse, MeSnapshot } from '@/engagement/engagement-store';

export const engagementApi = {
  me: () => api<MeResponse>('/engagement/me'),
  /** GET /api/league: this week's (or last week's) board. */
  league: (board: LeagueBoard = 'batch', week: 'this' | 'last' = 'this') => api<LeagueView>(`/league?board=${board}${week === 'last' ? '&week=last' : ''}`),
  /** GET /api/teacher/league: a batch's board for its teachers and the tuition (everyone, hidden ones marked). */
  teacherLeague: (batchId: string, board: LeagueBoard = 'batch', week: 'this' | 'last' = 'this') =>
    api<TeacherLeagueView>(`/teacher/league?batchId=${encodeURIComponent(batchId)}&board=${board}${week === 'last' ? '&week=last' : ''}`),
  /** PATCH /api/engagement/me: hide from (or show on) the leaderboards. */
  setLeagueHidden: (leagueHidden: boolean) => api<{ leagueHidden: boolean }>('/engagement/me', { method: 'PATCH', body: { leagueHidden } }),
};

/**
 * Passes a learning response's `engagement` field to the store, then returns the
 * response unchanged. Never throws: progress must never break answering or submitting.
 * `source` tags the award (e.g. "test:<id>") for the screen that shows it.
 */
export function withEngagement<T extends { engagement?: EngagementField | null }>(request: Promise<T>, source: string | null = null): Promise<T> {
  const owner = engagementStore.get().owner;
  return request.then((res) => {
    try {
      engagementStore.publish(res?.engagement, owner, source);
    } catch {
      // Progress is a bonus; the response still goes through.
    }
    return res;
  });
}
