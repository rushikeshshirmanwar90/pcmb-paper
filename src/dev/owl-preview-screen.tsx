import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  OwlBell,
  OwlButton,
  OwlCard,
  OwlChip,
  OwlChipRow,
  OwlEmptyView,
  OwlIconTile,
  OwlLink,
  OwlListRow,
  OwlNotice,
  OwlProgressBar,
  OwlScreenHeader,
  OwlSectionHeader,
  OwlSegmented,
  OwlStatTile,
  OwlStatusChip,
  OwlTabBar,
  OwlText,
  OwlToggle,
  useOwl,
} from '@/design/owl-kit';
import { OwlImage, type OwlArtName } from '@/design/owl-art';
import { PageTurn, type PageTurnSpec } from '@/design/owl-motion';
import { XpCard, XpCelebration } from '@/screens/student/xp-card';
import { DesignProvider } from '@/design/scope';

// Dev-only: the owl look's kit on sample data (names and numbers are samples),
// before any real screen moves to it. Everything renders inside the owl scope.
// Open it with: adb shell am start -a android.intent.action.VIEW -d "pcmb://dev/owl-preview"

export function OwlPreviewScreen() {
  return (
    <DesignProvider design="owl">
      <Preview />
    </DesignProvider>
  );
}

/** Sample awards (made-up numbers) for the three cases in HANDOFF §6. */
const lvl = (total: number, level: number, lo: number, hi: number) => ({ total, level, levelStartXp: lo, nextLevelXp: hi, intoLevel: total - lo, toNext: hi - total, progress: (total - lo) / (hi - lo) });
const XP_CASES = {
  gain: { awarded: 80, before: lvl(680, 5, 600, 1000), after: lvl(760, 5, 600, 1000), reasons: [{ label: 'Test completed', sub: 'Laws of Motion — Unit Test 3', value: 80 }] },
  levelUp: { awarded: 80, before: lvl(975, 5, 600, 1000), after: lvl(1055, 6, 1000, 1500), reasons: [{ label: 'Test completed', sub: 'Laws of Motion — Unit Test 3', value: 80 }] },
  loss: { awarded: -30, before: lvl(680, 5, 600, 1000), after: lvl(650, 5, 600, 1000), reasons: [{ label: 'Test voided', sub: 'Laws of Motion — Unit Test 3', value: -30 }] },
} as const;

const MOODS: OwlArtName[] = ['hello', 'wink', 'heart', 'grad', 'reading', 'cheer', 'sleep', 'sad', 'confused'];
const TABS = [
  { key: 'home', label: 'Home', icon: { ios: 'house', android: 'home' } },
  { key: 'tests', label: 'Tests', icon: { ios: 'list.clipboard', android: 'assignment' } },
  { key: 'syllabus', label: 'Syllabus', icon: { ios: 'map', android: 'map' } },
  { key: 'practice', label: 'Practice', icon: { ios: 'target', android: 'target' } },
  { key: 'profile', label: 'Profile', icon: { ios: 'person', android: 'person' } },
] as const;

function Preview() {
  const o = useOwl();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [seg, setSeg] = useState<'todo' | 'upcoming' | 'past'>('todo');
  const [topics, setTopics] = useState<string[]>(['Physics']);
  const [pyq, setPyq] = useState(true);
  const [still, setStill] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('home');
  const [xpCase, setXpCase] = useState<keyof typeof XP_CASES>('gain');
  const [xpRun, setXpRun] = useState(0);
  const [xpPopup, setXpPopup] = useState(false);
  const [page, setPage] = useState(1);
  const [turn, setTurn] = useState<PageTurnSpec | null>(null);
  const samplePage = (n: number) => (
    <View style={styles.samplePage}>
      <OwlChip label={`Question ${n} of 3`} tone="slate" />
      <OwlText variant="question">Sample question {n}. A ball is thrown straight up at 20 m/s. How long until it returns?</OwlText>
    </View>
  );
  const turnTo = (n: number) => {
    if (turn || n < 1 || n > 3 || n === page) return;
    setTurn({ id: n * 10 + page, dir: n > page ? 1 : -1, from: samplePage(page), to: samplePage(n) });
    setPage(n);
  };
  return (
    <View style={[styles.root, { backgroundColor: o.bg }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <OwlScreenHeader
          title="Hello, Aarav"
          overline="Wednesday, 18 November · NEET 2027 Morning"
          owl="wink"
          still={still}
          tips={['Hoot! 40 XP to today’s goal.', 'Your test closes in 3 h.', 'Small steps, big marks.']}
          right={<OwlBell onPress={() => {}} unread={2} />}
        />
        <View style={styles.body}>
          <View style={styles.row}>
            <OwlStatTile label="Streak · keep it going" value="6 days" icon={{ ios: 'flame', android: 'local_fire_department' }} tone="danger" />
            <OwlStatTile label="Today’s goal" value="2 / 3" icon={{ ios: 'bolt', android: 'bolt' }} tone="primary">
              <OwlProgressBar value={66} />
            </OwlStatTile>
            <OwlStatTile label="320 XP to Lv 5" value="Lv 4" icon={{ ios: 'star', android: 'star' }} tone="violet">
              <OwlProgressBar value={58} color={o.slateInk} />
            </OwlStatTile>
          </View>

          <OwlSectionHeader title="Next up" />
          <OwlCard>
            <View style={styles.chips}>
              <OwlChip label="Closes soon" tone="orange" icon={{ ios: 'clock', android: 'schedule' }} />
              <OwlChip label="Physics" tone="slate" />
            </View>
            <OwlText variant="cardTitle">Laws of Motion — Unit Test 3</OwlText>
            <OwlText variant="meta" muted>
              R. Sharma · 30 questions · 45 min · 120 marks
            </OwlText>
            <OwlButton label="Start test" icon={{ ios: 'play.fill', android: 'play_arrow' }} onPress={() => {}} />
          </OwlCard>

          <OwlSectionHeader title="Buttons" action={<OwlLink label="Week" onPress={() => {}} />} />
          <OwlCard>
            <OwlButton label="Primary" onPress={() => {}} />
            <OwlButton label="Gold" variant="gold" onPress={() => {}} />
            <OwlButton label="Soft" variant="soft" onPress={() => {}} />
            <OwlButton label="Log out" variant="outline" color={o.orangeInk} icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }} onPress={() => {}} />
            <View style={styles.chips}>
              <OwlButton label="Practise" variant="gold" size="compact" onPress={() => {}} />
              <OwlButton label="Loading" size="compact" loading onPress={() => {}} />
              <OwlButton label="Ghost link" variant="ghost" onPress={() => {}} />
            </View>
          </OwlCard>

          <OwlSectionHeader title="Chips and status" />
          <OwlCard>
            <View style={styles.chips}>
              <OwlChip label="Gold" tone="gold" />
              <OwlChip label="Orange" tone="orange" />
              <OwlChip label="Green" tone="green" />
              <OwlChip label="Slate" tone="slate" />
              <OwlChip label="Neutral" tone="neutral" />
            </View>
            <View style={styles.chips}>
              {(['live', 'due', 'new', 'upcoming', 'done', 'missed', 'locked'] as const).map((k) => (
                <OwlStatusChip key={k} kind={k} />
              ))}
            </View>
            <OwlChipRow label="Topics" role="checkbox" choices={['Physics', 'Chemistry', 'Biology'] as const} selected={topics as ('Physics' | 'Chemistry' | 'Biology')[]} onPress={(c) => setTopics((t) => (t.includes(c) ? t.filter((x) => x !== c) : [...t, c]))} />
          </OwlCard>

          <OwlSectionHeader title="Segmented, toggle, progress" />
          <OwlSegmented label="Tests" value={seg} onChange={setSeg} options={[{ value: 'todo', label: 'To do', count: 2 }, { value: 'upcoming', label: 'Upcoming', count: 1 }, { value: 'past', label: 'Past' }]} />
          <OwlCard>
            <View style={styles.between}>
              <OwlText variant="bodyStrong">Include PYQs</OwlText>
              <OwlToggle label="Include PYQs" value={pyq} onValueChange={setPyq} />
            </View>
            <View style={styles.between}>
              <OwlText variant="bodyStrong">Still owls (test module)</OwlText>
              <OwlToggle label="Still owls" value={still} onValueChange={setStill} />
            </View>
            <OwlProgressBar value={60} height={10} />
            <OwlProgressBar value={35} tone="success" />
          </OwlCard>

          <OwlSectionHeader title="Needs work" />
          <OwlCard>
            <View style={styles.inline}>
              <OwlIconTile icon={{ ios: 'target', android: 'target' }} />
              <OwlText variant="sectionTitle">3 topics to fix</OwlText>
            </View>
            <OwlListRow title="Rotational Motion" subtitle="Physics · 52% in last test" icon={{ ios: 'target', android: 'target' }} onPress={() => {}} />
            <OwlListRow title="Genetics" subtitle="Biology · 61% in last test" icon={{ ios: 'target', android: 'target' }} onPress={() => {}} last />
          </OwlCard>
          <OwlNotice tone="warning" title="Heads up" text="A soft notice in the gold tone." />

          <OwlSectionHeader title="XP card (sample numbers)" action={<OwlLink label="Replay" onPress={() => setXpRun((n) => n + 1)} />} />
          <OwlSegmented label="XP case" value={xpCase} onChange={(c) => { setXpCase(c); setXpRun((n) => n + 1); }} options={[{ value: 'gain', label: 'Gain' }, { value: 'levelUp', label: 'Level up' }, { value: 'loss', label: 'Loss' }]} />
          <XpCard key={`${xpCase}-${xpRun}`} {...XP_CASES[xpCase]} reasons={[...XP_CASES[xpCase].reasons]} />
          <OwlButton label="Show as popup" variant="gold" icon={{ ios: 'sparkles', android: 'auto_awesome' }} onPress={() => setXpPopup(true)} />
          {xpPopup ? <XpCelebration {...XP_CASES[xpCase]} reasons={[...XP_CASES[xpCase].reasons]} heading="XP this test" onClose={() => setXpPopup(false)} /> : null}

          <OwlSectionHeader title="Page turn" />
          <View style={[styles.turnBox, { borderColor: o.border }]}>
            <PageTurn turn={turn} onEnd={() => setTurn(null)}>
              {samplePage(page)}
            </PageTurn>
          </View>
          <View style={styles.chips}>
            <OwlButton label="Previous" variant="soft" size="compact" disabled={page === 1} onPress={() => turnTo(page - 1)} />
            <OwlButton label="Next" size="compact" disabled={page === 3} onPress={() => turnTo(page + 1)} />
          </View>

          <OwlSectionHeader title="Owls" />
          <OwlCard>
            <View style={styles.owls}>
              {MOODS.map((m) => (
                <View key={m} style={styles.owlCell}>
                  <OwlImage name={m} width={72} still={still} />
                  <OwlText variant="meta" muted>
                    {m}
                  </OwlText>
                </View>
              ))}
            </View>
          </OwlCard>
          <OwlEmptyView title="Nothing due" text="New tests from your teacher show up here." />
          <OwlButton label="Back" variant="soft" onPress={() => router.back()} />
        </View>
      </ScrollView>
      <View style={styles.bar}>
        <OwlTabBar tabs={TABS} value={tab} onChange={setTab} bottomInset={insets.bottom} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { paddingHorizontal: 18, paddingTop: 32, gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  owls: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' },
  owlCell: { alignItems: 'center', width: '30%', gap: 4 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  samplePage: { padding: 16, gap: 12 },
  turnBox: { height: 180, borderWidth: 1.5, borderRadius: 22, overflow: 'hidden' },
});
