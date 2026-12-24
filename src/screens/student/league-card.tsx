import { useRouter } from 'expo-router';
import React from 'react';
import { ListRow, Card, useLoad } from '@/components/kit';
import { useEngagement } from '@/engagement/engagement-provider';
import { leagueLine } from '@/engagement/league-format';
import { engagementApi } from '@/services/engagement-api';

/**
 * Home's one-line view of the batch leaderboard ("#4 this week · 80 XP to #3"); opens the League
 * screen. Loads on its own, so it never holds Home up, and shows nothing when the tuition has XP or
 * leaderboards off, when it fails to load, or when the student isn't on a board.
 */
export function LeagueCard({ version }: { version: number }) {
  const router = useRouter();
  const { enabled } = useEngagement();
  const { data } = useLoad(() => engagementApi.league('batch'), [version], { enabled: enabled === true });
  if (enabled !== true || !data) return null;
  if (!data.available && data.reason === 'off') return null;
  if (!data.available && !data.boards?.length) return null;
  return (
    <Card style={{ paddingVertical: 0, paddingHorizontal: 0 }}>
      <ListRow
        icon={{ ios: 'trophy', android: 'emoji_events' }}
        title="League"
        subtitle={data.available ? leagueLine(data) : 'See this week’s boards'}
        onPress={() => router.push('/league' as never)}
        last
        accessibilityLabel={`League. ${data.available ? leagueLine(data) : ''} Opens this week's leaderboards.`}
      />
    </Card>
  );
}
