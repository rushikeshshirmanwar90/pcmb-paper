import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Button, Card, DetailSheet, EmptyView, ErrorText, ErrorView, Icon, Muted, ProgressBar, Screen, Segmented, SectionTitle, SkeletonRows, useLoad, usePalette } from '@/components/kit';
import { useSignedInUser } from '@/context/auth-context';
import { useTabNavigation } from '@/context/tab-context';
import { medalTone } from '@/design/medals';
import { useIsDark } from '@/design/scope';
import { useEngagement } from '@/engagement/engagement-provider';
import {
  boardItems,
  endsText,
  initialsOf,
  lastWeekLine,
  medalOf,
  rankProgress,
  rowLabel,
  type LeagueBoard,
  type LeagueRow,
  type LeagueView,
} from '@/engagement/league-format';
import { engagementApi } from '@/services/engagement-api';

/**
 * The weekly leaderboards (papers GET /api/league): "My batch" and "My class & exam" (e.g. 11th NEET,
 * every batch). Your spot first, with one thing to do (practise to climb), then the top 10 and you.
 * Name, level and weekly XP only, never marks. A student can hide from batchmates and still see their
 * own rank. Effort, not ability: the board resets every Monday.
 */
export function LeagueScreen() {
  const palette = usePalette();
  const router = useRouter();
  const user = useSignedInUser();
  const { enabled, me: progress } = useEngagement();
  const { goToTab } = useTabNavigation();
  const [board, setBoard] = useState<LeagueBoard>('batch');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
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
  // The one next step: practice earns XP. Back on the tabs, on Practice.
  const practise = () => {
    goToTab('practice');
    if (router.canGoBack()) router.back();
  };

  const boards = data?.boards ?? [];
  const labelOf = (b: LeagueBoard) => (b === 'batch' ? 'My batch' : boards.find((x) => x.board === 'cohort')?.name ?? 'Class & exam');
  const you = { name: user.name, level: progress?.xp.level ?? 1, title: progress?.xp.title ?? '' };

  return (
    <Screen title="League" subtitle={data?.available ? `This week · ${endsText(data.endsAt)}` : 'This week'} onRefresh={refresh} refreshing={refreshing}>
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
              <EmptyView
                icon={{ ios: 'trophy', android: 'emoji_events' }}
                title={data.reason === 'off' ? 'Leaderboards are off' : 'Not on this board'}
                text={data.reason === 'off' ? 'Your tuition has leaderboards switched off.' : 'You’ll be on it once your tuition puts you in a batch.'}
              />
            </Card>
          ) : data && data.available ? (
            <>
              <YourSpot view={data} name={you.name} onPractise={practise} />

              <SectionTitle title={data.boardName} />
              {data.shown ? (
                <Card style={styles.list}>
                  {boardItems(data, you).map((item, i) =>
                    item.kind === 'gap' ? (
                      <Text key={`gap-${i}`} style={[styles.gap, { color: palette.mutedForeground }]} accessibilityLabel="More students between">
                        ···
                      </Text>
                    ) : (
                      <BoardRow key={`${item.rank}-${item.name}-${i}`} row={item} />
                    )
                  )}
                </Card>
              ) : (
                <Card>
                  <EmptyView icon={{ ios: 'person.3', android: 'groups' }} title="The board isn’t up yet" text="It shows once 4 batchmates have earned XP this week. Practice counts, and so do tests." />
                </Card>
              )}
              {lastWeekLine(data) ? <Muted>{lastWeekLine(data)}</Muted> : null}

              <Card>
                <View style={styles.setting}>
                  <View style={styles.flex}>
                    <Text style={[styles.settingTitle, { color: palette.foreground }]}>Hide me from batchmates</Text>
                    <Muted>You still see your own rank.</Muted>
                  </View>
                  <Switch
                    accessibilityLabel="Hide me from batchmates"
                    value={!!data.me?.hidden}
                    disabled={saving}
                    onValueChange={setHidden}
                    trackColor={{ false: palette.borderStrong, true: palette.primary }}
                    thumbColor={palette.card}
                    ios_backgroundColor={palette.secondary}
                  />
                </View>
                <ErrorText message={saveError} />
                <Pressable accessibilityRole="button" onPress={() => setRules(true)} style={({ pressed }) => [styles.link, pressed && styles.pressed]} hitSlop={8}>
                  <Icon name={{ ios: 'info.circle', android: 'info' }} color={palette.mutedForeground} size={16} />
                  <Text style={[styles.linkText, { color: palette.mutedForeground }]}>How the league works</Text>
                </Pressable>
              </Card>

              <DetailSheet visible={rules} title="How the league works" onClose={() => setRules(false)}>
                {RULES.map((line) => (
                  <View key={line} style={styles.rule}>
                    <Text style={[styles.bullet, { color: palette.primary }]}>•</Text>
                    <Text style={[styles.ruleText, { color: palette.foreground }]}>{line}</Text>
                  </View>
                ))}
              </DetailSheet>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const RULES = [
  'Your score is the XP you earn Monday to Sunday: practice, fixing mistakes, self-assessments and tests.',
  'Everyone starts at 0 every Monday, so a fresh start is always a week away.',
  'Marks and accuracy are never shown. Batchmates see your name, level and weekly XP.',
  'XP earned between midnight and 5 am counts for your level but not here: sleep is part of studying.',
  'Equal XP? Whoever got there first ranks higher.',
  'Hide yourself any time: you keep seeing your own rank, and your teachers still see your effort.',
];

/** Where the student stands: rank, weekly XP, the bar to the next rank and the one thing to do. */
function YourSpot({ view, name, onPractise }: { view: Extract<LeagueView, { available: true }>; name: string; onPractise: () => void }) {
  const palette = usePalette();
  const me = view.me;
  const rank = me && me.rank !== null ? me.rank : null;
  const caption =
    rank === null
      ? 'Earn XP this week to get on the board.'
      : !view.shown
        ? 'The board starts when 4 batchmates are on it.'
        : rank === 1
          ? `Top of ${view.boardName}. Keep it up.`
          : `${me?.toNext ?? 0} XP to #${rank - 1}`;
  const said = rank === null ? caption : `You are number ${rank}${me?.hidden ? ', only you see this' : ''}, ${me?.xp ?? 0} XP this week. ${caption}`;
  return (
    <Card style={{ backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder }}>
      <View style={styles.spotTop} accessible accessibilityLabel={said}>
        <Text style={[styles.spotRank, { color: palette.primaryInk }]}>{rank === null ? '–' : `#${rank}`}</Text>
        <View style={styles.flex}>
          <Text style={[styles.spotName, { color: palette.foreground }]} numberOfLines={1}>
            {name}
            {me?.hidden ? ' · only you see this' : ''}
          </Text>
          <Text style={[styles.spotXp, { color: palette.mutedForeground }]}>{me?.xp ?? 0} XP this week</Text>
        </View>
      </View>
      {rank !== null && rank > 1 && view.shown ? <ProgressBar value={rankProgress(view) * 100} /> : null}
      <Text style={[styles.spotCaption, { color: palette.foreground }]}>{caption}</Text>
      <Button label={rank === null ? 'Start practising' : 'Practise to climb'} icon={{ ios: 'arrow.up.right', android: 'trending_up' }} onPress={onPractise} />
    </Card>
  );
}

/** A board row: rank (medal colours for the top 3), initials, name, level and weekly XP. "You" is highlighted. */
export function BoardRow({ row, hidden }: { row: LeagueRow; hidden?: boolean }) {
  const palette = usePalette();
  const medal = medalTone(hidden ? null : medalOf(row.rank), useIsDark());
  const rankBg = medal ? medal.fill : 'transparent';
  const rankInk = medal ? medal.ink : palette.foreground;
  return (
    <View
      style={[styles.row, row.you && { backgroundColor: palette.primarySoft }]}
      accessible
      accessibilityLabel={hidden ? `Hidden from batchmates, ${row.name}, level ${row.level} ${row.title}, ${row.xp} XP` : rowLabel(row)}
    >
      <View style={[styles.rank, { backgroundColor: rankBg, borderColor: medal ? medal.ring : 'transparent' }]}>
        <Text style={[styles.rankText, { color: rankInk }]}>{hidden ? '–' : row.rank}</Text>
      </View>
      <View style={[styles.avatar, { backgroundColor: row.you ? palette.primary : palette.violetSoft }]}>
        <Text style={[styles.avatarText, { color: row.you ? palette.onPrimary : palette.violet }]}>{initialsOf(row.name)}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={[styles.name, { color: palette.foreground }]} numberOfLines={1}>
          {row.you ? 'You' : row.name}
        </Text>
        <Text style={[styles.level, { color: palette.mutedForeground }]} numberOfLines={1}>
          Lv {row.level}
          {row.title ? ` · ${row.title}` : ''}
          {hidden ? ' · hidden' : ''}
        </Text>
      </View>
      <Text style={[styles.xp, { color: row.you ? palette.primaryInk : palette.foreground }]}>{row.xp} XP</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingVertical: 6, paddingHorizontal: 6, gap: 2 },
  gap: { textAlign: 'center', fontSize: 18, letterSpacing: 4, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14 },
  rank: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  rankText: { fontSize: 14, fontWeight: '800' },
  avatar: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 13, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '700' },
  level: { fontSize: 12.5, marginTop: 1 },
  xp: { fontSize: 15, fontWeight: '800' },
  spotTop: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  spotRank: { fontSize: 34, fontWeight: '900', minWidth: 64 },
  spotName: { fontSize: 17, fontWeight: '800' },
  spotXp: { fontSize: 14, marginTop: 2 },
  spotCaption: { fontSize: 14, fontWeight: '600', marginTop: 8, marginBottom: 12 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, alignSelf: 'flex-start' },
  linkText: { fontSize: 13.5, fontWeight: '600', textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
  rule: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  bullet: { fontSize: 16, lineHeight: 21 },
  ruleText: { flex: 1, fontSize: 15, lineHeight: 21 },
});
