import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { useRouter } from 'expo-router';
import { Button, Card, DetailSheet, EmptyView, ErrorView, Icon, Muted, Notice, Screen, SectionTitle, StatusChip, Tag, useLoad, usePalette, useTextStyles, type IconName } from '@/components/kit';
import { SubjectChips } from '@/components/subject-chips';
import { PatternBackdrop, SubjectMark } from '@/design/illustrations';
import { useLook } from '@/design/look';
import { OwlImage } from '@/design/owl-art';
import { OwlIconTile, OwlLink } from '@/design/owl-kit';
import { OwlMood } from '@/design/owl-tokens';
import type { StatusKind } from '@/design/status';
import { SkeletonCard, StaleNotice } from '@/components/states';
import { programOf, questionBankOf, SCHOOL_SUBJECTS, WEEKDAY_NAMES, type SchoolSubject } from '@/constants/school';
import { useSignedInUser } from '@/context/auth-context';
import { useTabDataVersion } from '@/context/data-version';
import { useTabNavigation } from '@/context/tab-context';
import { useEngagement } from '@/engagement/engagement-provider';
import { syncClassReminders } from '@/services/notifications';
import { AnnouncementsSection } from '@/screens/shared/announcements';
import { WeekTimetable } from '@/screens/shared/timetable';
import { Bubble } from '@/screens/auth-ui';
import { nextClass, todayStates, type ClassState, type NextClass } from '@/screens/student/home-next-up';
import { ContinueCard } from '@/screens/student/practice/continue-card';
import { practiceChapterHref } from '@/screens/student/practice/practice-links';
import { LeagueCard } from '@/screens/student/league-card';
import { ProgressHeader } from '@/screens/student/progress-header';
import { byUrgency, closesSoon, kindOf, subjectIcon, untilLabel, whenLabel, type ListedTest, type TestKind } from '@/screens/student/test-format';
import { TestRunner } from '@/screens/student/test-runner';
import { dayLabel, type TimetableEntry } from '@/services/school-api';
import { studentApi, type StudentOverview, type TopicStat } from '@/services/student-api';
import { formatTime } from '@/services/tuition-api';
import { face } from '@/design/type';
import { Neo } from '@/design/tokens';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';

const WEAK_ON_HOME = 3;

const asSubject = (s: string): SchoolSubject | null => ((SCHOOL_SUBJECTS as readonly string[]).includes(s) ? (s as SchoolSubject) : null);

/** The time now, refreshed every minute, so today's classes move from next to on now to done. */
function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/**
 * A student's day, most useful first (Home answers "what should I do now?"):
 * the progress header, what to do next (a test, or the next class), today's
 * classes, the topics to fix, then announcements. The week is a tap away; the
 * syllabus gauge and what was covered lately live on the Syllabus tab, with a
 * one-line link here.
 */
export function StudentHomeScreen() {
  const user = useSignedInUser();
  const version = useTabDataVersion('home');
  const { goToTab } = useTabNavigation();
  const router = useRouter();
  const clock = useNow();
  const owl = useLook().owl;
  // The overview's open tests don't say whether one is under way, so the
  // student's test list (which does) loads alongside it. If that list fails,
  // the tests still show, with a neutral "Open test" instead of a guess.
  const { data: loaded, error, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [overview, tests] = await Promise.all([studentApi.overview(), studentApi.tests().catch(() => null)]);
    return { overview, tests, at: Date.now() };
  }, [version]);
  const data = loaded?.overview ?? null;
  // Pull to refresh also reloads the progress header.
  const engagement = useEngagement();
  const refreshAll = () => {
    refresh();
    engagement.reload();
  };
  // Reminders 15 minutes before each weekly class.
  const week = data?.week;
  useEffect(() => {
    if (week) void syncClassReminders(week);
  }, [week]);
  const [openTest, setOpenTest] = useState<string | null>(null);
  const [showWeek, setShowWeek] = useState(false);
  // A weak topic's Practise opens that chapter (or topic) in topic practice,
  // for programs with a question bank only.
  const practise = questionBankOf(programOf(user))
    ? (subject: SchoolSubject, chapter: string, topic: string) => router.push(practiceChapterHref({ subject, chapter, topic: topic || null }))
    : null;

  // "Now" is when the data loaded, so Next up matches what was fetched.
  const now = loaded?.at ?? 0;
  const mineOf = (id: string) => (loaded?.tests ? loaded.tests.find((t) => t.id === id)?.mine ?? null : undefined);
  const toTake: ListedTest[] = (data?.openTests ?? [])
    .map((t) => ({ ...t, mine: mineOf(t.id) }))
    .filter((t) => ['start', 'continue', 'open'].includes(kindOf(t, now)))
    .sort(byUrgency);
  const upNextClass = data?.batch ? nextClass(data.week, new Date(now)) : null;

  // What the owl says when tapped: only true things from this screen's data, never guilt or fake urgency.
  const tips = homeTips({ test: toTake[0] ?? null, now, me: engagement.me, weak: data?.insight.weak[0] ?? null });

  // "Wednesday, 4 November · NEET 2027 Morning": today's date sets the scene for Today below.
  const date = new Date(clock).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen
      title={`Hello, ${user.name.split(' ')[0]}`}
      subtitle={`${date} · ${data?.batch ? data.batch.name : user.tuition.name}`}
      headerArt={<PatternBackdrop />}
      owl={OwlMood.home}
      owlTips={tips}
      onRefresh={refreshAll}
      refreshing={refreshing}
    >
      {/* Streak · today's goal · level: loads on its own, hidden when the tuition has it off. */}
      <ProgressHeader />
      <Button label="AI Learning" onPress={() => router.push('/ai-learning' as any)} />
      {loading ? (
        <HomeSkeleton />
      ) : error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : data ? (
        <>
          {error ? <StaleNotice message={error} onRetry={reload} /> : null}
          {!data.batch ? (
            data.enrollmentStatus === 'approval_pending' ? (
              <Notice
                title="Enrollment Pending"
                text={`Your account is ready. Your enrollment in ${data.pendingBatchName ?? 'your batch'} is awaiting approval from ${user.tuition.name}.`}
              />
            ) : data.enrollmentStatus === 'batch_pending' ? (
              <Notice
                title="Batch Assignment Pending"
                text={`Your account is ready. The administration of ${user.tuition.name} will assign your batch shortly.`}
              />
            ) : (
              <Notice title="You're not in a batch yet" text="Your tuition will add you to one; then your classes, tests and syllabus show here." />
            )
          ) : null}

          {/* Next up: the most urgent test, else the class on now or next. */}
          <SectionTitle title="Next up" />
          {toTake.length ? (
            <NextTestCard test={toTake[0]} now={now} more={toTake.slice(1)} onOpen={setOpenTest} onMore={() => goToTab('tests')} />
          ) : upNextClass ? (
            <NextClassCard next={upNextClass} />
          ) : (
            <Card>
              <EmptyView
                icon={{ ios: 'checkmark.circle', android: 'task_alt' }}
                art="allCaughtUp"
                title="You're all caught up"
                text={data.batch ? 'No tests to take and no classes in your timetable yet.' : 'Tests and classes show here once you join a batch.'}
              />
            </Card>
          )}

          {/* Unfinished practice comes back here, unless a test is waiting (the test always wins). */}
          {!toTake.length ? <ContinueCard /> : null}

          {/* The league snapshot: progress, after today's work (Home answers "what now?" first). */}
          <LeagueCard version={version} />

          {/* Today: where the day stands, class by class; the week is a tap away. */}
          {data.batch ? (
            <>
              <SectionTitle title="Today" action={owl ? <OwlLink label="Week" accessibilityLabel={`Weekly timetable, ${weekSummary(data.week)}`} onPress={() => setShowWeek(true)} /> : undefined} />
              <TodayCard today={data.today} week={data.week} now={clock} onShowWeek={() => setShowWeek(true)} />
            </>
          ) : null}

          {/* Needs work: the next step first; the last test is a calm line, never the loudest thing here. */}
          <SectionTitle title="Needs work" />
          <NeedsWorkCard insight={data.insight} onPractise={practise} />
          {data.batch ? <SyllabusLink batch={data.batch} onOpen={() => goToTab('syllabus')} /> : null}

          <AnnouncementsSection batches={[]} canPost={false} allowAllBatches={false} limit={2} tabKey="home" />

          <DetailSheet visible={showWeek} title="Weekly timetable" onClose={() => setShowWeek(false)}>
            <WeekTimetable entries={data.week} showBatch={false} emptyText="Your teachers haven't added classes yet." />
          </DetailSheet>
        </>
      ) : null}
      {openTest ? <TestRunner testId={openTest} onClose={() => setOpenTest(null)} /> : null}
    </Screen>
  );
}

/** The Home owl's tips, most useful first; the last one always applies. */
function homeTips({ test, now, me, weak }: { test: ListedTest | null; now: number; me: ReturnType<typeof useEngagement>['me']; weak: TopicStat | null }): string[] {
  const tips: string[] = [];
  if (test?.closesAt && closesSoon(test, now)) tips.push(`Your test closes ${untilLabel(test.closesAt, now)}.`);
  if (me) {
    const left = Math.max(0, me.today.goal - me.today.xp);
    tips.push(me.today.goalMet ? "Today's goal is done. Hoot hoot!" : `Hoot! ${left} XP to today's goal.`);
    if (me.streak.current > 1) tips.push(`${me.streak.current}-day streak. Keep it up!`);
  }
  if (weak) tips.push(`Try a few PYQs on ${syllabusLabel(weak.topic || weak.chapter)}.`);
  tips.push('Small steps, big marks.');
  return tips;
}

// ─── Next up ───────────────────────────────────────────────────────────────

const ACTIONS: Partial<Record<TestKind, { label: string; icon: IconName }>> = {
  start: { label: 'Start test', icon: { ios: 'play.fill', android: 'play_arrow' } },
  continue: { label: 'Continue test', icon: { ios: 'arrow.right', android: 'arrow_forward' } },
  open: { label: 'Open test', icon: { ios: 'arrow.right', android: 'arrow_forward' } },
};

/** The test's state on the card: colour + word + icon. */
function testStatus(kind: TestKind, soon: boolean): { kind: StatusKind; word: string } | null {
  if (kind === 'continue') return { kind: 'live', word: 'In progress' };
  if (kind === 'open') return { kind: 'live', word: 'Open now' };
  if (kind === 'start') return soon ? { kind: 'due', word: 'Closes soon' } : { kind: 'new', word: 'Not started' };
  return null;
}

/**
 * The one thing to do next, with the screen's only filled button. The status
 * sits in the line above the title, so the title gets the card's full width.
 * Other tests to take are summed up at the foot, the next to close named.
 */
function NextTestCard({ test, now, more, onOpen, onMore }: { test: ListedTest; now: number; more: ListedTest[]; onOpen: (id: string) => void; onMore: () => void }) {
  const palette = usePalette();
  const t = useTextStyles();
  const owl = useLook().owl;
  // Closing soon: owl says it in orange ink (calm, never red); neo in ink with a warning icon.
  const soonColor = owl ? palette.dangerInk : palette.warningInk;
  const kind = kindOf(test, now);
  const action = ACTIONS[kind];
  const soon = closesSoon(test, now);
  const timing = test.closesAt ? `Closes ${soon ? untilLabel(test.closesAt, now) : whenLabel(test.closesAt, now)}` : 'No closing time';
  const following = more[0];
  const status = testStatus(kind, soon);
  return (
    <Card style={styles.flush}>
      <View style={styles.hero}>
        <View style={styles.eyebrowRow}>
          {status ? <StatusChip kind={status.kind} word={status.word} /> : null}
          <SubjectChips subjects={test.subject || 'Mixed'} />
        </View>
        <Text style={[owl ? t.title : t.heading, { color: palette.foreground }]}>{test.title}</Text>
        <Text style={[styles.meta, { color: palette.mutedForeground }]}>
          {[test.teacher.name, `${test.questionCount} questions`, `${test.durationMinutes} min`, `${test.maxScore} marks`].join(' · ')}
        </Text>
        <View style={styles.timing}>
          <Icon
            name={{ ios: soon ? 'clock.badge.exclamationmark' : 'clock', android: soon ? 'hourglass_top' : 'schedule' }}
            color={soon ? soonColor : palette.mutedForeground}
            size={15}
          />
          <Text style={[styles.meta, { color: soon ? (owl ? soonColor : palette.foreground) : palette.mutedForeground }, soon && (owl ? styles.heavy : styles.strong)]}>{timing}</Text>
        </View>
        {action ? (
          <Button label={action.label} icon={action.icon} onPress={() => onOpen(test.id)} accessibilityLabel={`${action.label}: ${test.title}`} style={styles.heroButton} />
        ) : null}
      </View>
      {following ? (
        <FooterRow
          title={`${more.length} more test${more.length === 1 ? '' : 's'} to take`}
          subtitle={following.closesAt ? `${following.title} · closes ${untilLabel(following.closesAt, now)}` : following.title}
          onPress={onMore}
          accessibilityLabel={`${more.length} more test${more.length === 1 ? '' : 's'} to take. Next to close: ${following.title}. Opens Tests`}
        />
      ) : null}
    </Card>
  );
}

function NextClassCard({ next }: { next: NextClass }) {
  const palette = usePalette();
  const t = useTextStyles();
  const owl = useLook().owl;
  const { entry, inDays, ongoing } = next;
  const when = ongoing
    ? `On now · until ${formatTime(entry.end)}`
    : `${inDays === 0 ? 'Today' : inDays === 1 ? 'Tomorrow' : WEEKDAY_NAMES[entry.day]}, ${formatTime(entry.start)}`;
  const details = [entry.batch.venue, entry.teacher.name, entry.note || null].filter(Boolean).join(' · ');
  return (
    <Card style={styles.flush}>
      <View accessible accessibilityLabel={`${ongoing ? 'Class on now' : 'Next class'}: ${entry.subject}, ${when}${details ? `, ${details}` : ''}`} style={styles.hero}>
        <StatusChip kind={ongoing ? 'live' : 'upcoming'} word={ongoing ? 'Class on now' : 'Next class'} />
        <View style={styles.classTitle}>
          {owl ? <OwlIconTile icon={subjectIcon(entry.subject)} /> : <SubjectMark subject={entry.subject} size={40} icon={subjectIcon(entry.subject)} ink={palette.ink} fill={palette.primarySoft} />}
          <Text style={[owl ? t.title : t.heading, styles.flex, { color: palette.foreground }]}>{entry.subject}</Text>
        </View>
        <Text style={[styles.meta, { color: palette.foreground }]}>{when}</Text>
        {details ? <Text style={[styles.meta, { color: palette.mutedForeground }]}>{details}</Text> : null}
      </View>
    </Card>
  );
}

/** A tappable row across the foot of a card, under a hairline. */
function FooterRow({ icon, title, subtitle, onPress, accessibilityLabel, bare = false }: { icon?: IconName; title: string; subtitle?: string; onPress: () => void; accessibilityLabel?: string; /** The card's only row: no hairline above. */ bare?: boolean }) {
  const palette = usePalette();
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.footerRow, { borderTopColor: palette.border }, look.owl && styles.owlFooterRow, bare && styles.bare, pressed && { backgroundColor: palette.muted }]}
    >
      {icon ? <Icon name={icon} color={palette.inkSoft} size={18} /> : null}
      <View style={styles.flex}>
        <Text style={[styles.footerTitle, look.owl && styles.owlFooterTitle, { color: palette.foreground }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.meta, { color: palette.mutedForeground }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={16} />
    </Pressable>
  );
}

// ─── Today ─────────────────────────────────────────────────────────────────

const STATE_LABEL: Record<ClassState, { label: string; kind: StatusKind } | null> = {
  done: { label: 'Done', kind: 'done' },
  now: { label: 'On now', kind: 'live' },
  next: { label: 'Next', kind: 'upcoming' },
  later: null,
};

/**
 * Today's classes on a rail of answer bubbles, the app's mark: filled when a
 * class is over, a ring for the one on now or next. A label says the same in
 * words, so colour isn't the only signal.
 */
function TodayCard({ today, week, now, onShowWeek }: { today: TimetableEntry[]; week: TimetableEntry[]; now: number; onShowWeek: () => void }) {
  const rows = todayStates(today, new Date(now));
  const owl = useLook().owl;
  return (
    <Card style={styles.flush}>
      {rows.length ? (
        <View style={styles.today}>
          {rows.map(({ entry, state }, i) => (
            <TodayRow key={entry.id} entry={entry} state={state} last={i === rows.length - 1} />
          ))}
        </View>
      ) : (
        <View style={styles.today}>
          <Muted>No classes today.</Muted>
        </View>
      )}
      {owl ? null : <FooterRow icon={{ ios: 'calendar', android: 'calendar_month' }} title="Weekly timetable" subtitle={weekSummary(week)} onPress={onShowWeek} />}
    </Card>
  );
}

const weekSummary = (week: TimetableEntry[]) => (week.length ? `${week.length} class${week.length === 1 ? '' : 'es'} a week` : 'No classes added yet');

/**
 * Owl look's rail mark (Home reference): done → green disc with a white
 * check; on now → a thick gold ring; next and later → a thin beige ring.
 */
function OwlRailDot({ state }: { state: ClassState }) {
  const palette = usePalette();
  if (state === 'done') {
    return (
      <View style={[styles.owlDot, { backgroundColor: palette.success }]}>
        <Icon name={{ ios: 'checkmark', android: 'check' }} color={palette.onPrimary} size={13} />
      </View>
    );
  }
  return <View style={[styles.owlDot, { backgroundColor: palette.card, borderColor: state === 'now' ? palette.warning : palette.border, borderWidth: state === 'now' ? 6 : 2 }]} />;
}

function TodayRow({ entry, state, last }: { entry: TimetableEntry; state: ClassState; last: boolean }) {
  const palette = usePalette();
  const owl = useLook().owl;
  const status = STATE_LABEL[state];
  const done = state === 'done';
  const details = [entry.batch.venue, entry.teacher.name, entry.note || null].filter(Boolean).join(' · ');
  const bubble = owl ? (
    <OwlRailDot state={state} />
  ) : state === 'done' ? (
      <Bubble size={20} variant="filled" color={palette.borderStrong}>
        <Icon name={{ ios: 'checkmark', android: 'check' }} color={palette.foreground} size={11} />
      </Bubble>
    ) : state === 'now' ? (
      <Bubble size={20} color={palette.success} />
    ) : state === 'next' ? (
      <Bubble size={20} />
    ) : (
      <Bubble size={20} variant="quiet" />
    );
  return (
    <View
      accessible
      accessibilityLabel={`${entry.subject}, ${formatTime(entry.start)} to ${formatTime(entry.end)}${details ? `, ${details}` : ''}${status ? `. ${status.label}` : ''}`}
      style={[styles.todayRow, owl && styles.owlTodayRow, owl && done && styles.owlDone]}
    >
      <View style={[styles.timeCol, owl && styles.owlTimeCol]}>
        <Text style={[styles.time, owl && styles.heavy, { color: done && !owl ? palette.mutedForeground : palette.foreground }]}>{formatTime(entry.start)}</Text>
        <Text style={[styles.timeEnd, { color: palette.mutedForeground }]}>{formatTime(entry.end)}</Text>
      </View>
      <View style={styles.rail}>
        {bubble}
        {!last ? <View style={[styles.railLine, { backgroundColor: palette.border }]} /> : null}
      </View>
      <View style={[styles.flex, !last && styles.todayGap]}>
        <View style={styles.subjectRow}>
          <Text style={[styles.subject, owl && styles.heavy, { color: done && !owl ? palette.mutedForeground : palette.foreground }]} numberOfLines={1}>
            {entry.subject}
          </Text>
          {status ? <StatusChip kind={status.kind} word={status.label} /> : null}
        </View>
        {details ? (
          <Text style={[styles.meta, { color: palette.mutedForeground }]} numberOfLines={2}>
            {details}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// ─── Loading ───────────────────────────────────────────────────────────────

/** First load: the shape of Next up and Today, titles included, so nothing jumps when they land. */
function HomeSkeleton() {
  return (
    <>
      <SectionTitle title="Next up" />
      <SkeletonCard rows={2} label="what's next" />
      <SectionTitle title="Today" />
      <SkeletonCard rows={3} label="today's classes" />
    </>
  );
}

// ─── Needs work ────────────────────────────────────────────────────────────

type Practise = ((subject: SchoolSubject, chapter: string, topic: string) => void) | null;

/**
 * What to work on, next step first: "3 topics to fix" with one Practise button,
 * the topics (each opens its practice), then the last test as a small neutral
 * line. Scores are never red or big here (student-psychology: no alarm states).
 */
function NeedsWorkCard({ insight, onPractise }: { insight: StudentOverview['insight']; onPractise: Practise }) {
  const palette = usePalette();
  const t = useTextStyles();
  const owl = useLook().owl;
  const last = insight.lastResult;
  const weak = insight.weak.slice(0, WEAK_ON_HOME);
  const total = insight.weak.length;
  const first = weak[0];
  const firstSubject = first ? asSubject(first.subject) : null;
  const practiseFirst = first && firstSubject && onPractise ? () => onPractise(firstSubject, first.chapter, first.topic) : null;
  return (
    <Card style={styles.progressCard}>
      {first && owl ? (
        // Owl: the reading owl, "N topics to fix" and a compact gold Practise on one row.
        <View style={styles.owlFixHead}>
          <OwlImage name="reading" width={62} />
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[t.heading, styles.owlFixTitle, { color: palette.foreground }]}>
              {total} topic{total === 1 ? '' : 's'} to fix
            </Text>
            <Text style={[styles.meta, { color: palette.mutedForeground }]}>Start with {syllabusLabel(first.topic || first.chapter)}. A few PYQs a day moves it.</Text>
          </View>
          {practiseFirst ? <Button label="Practise" variant="tonal" size="sm" onPress={practiseFirst} accessibilityLabel={`Practise ${syllabusLabel(first.topic || first.chapter)}`} /> : null}
        </View>
      ) : first ? (
        <View style={styles.fixHead}>
          <Text accessibilityRole="header" style={[t.subheading, { color: palette.foreground }]}>
            {total} topic{total === 1 ? '' : 's'} to fix
          </Text>
          <Text style={[styles.meta, { color: palette.mutedForeground }]}>Start with {syllabusLabel(first.topic || first.chapter)}. A few PYQs a day moves it.</Text>
          {practiseFirst ? (
            <Button
              label="Practise"
              variant="tonal"
              icon={{ ios: 'play.fill', android: 'play_arrow' }}
              onPress={practiseFirst}
              accessibilityLabel={`Practise ${syllabusLabel(first.topic || first.chapter)}`}
              style={styles.fixButton}
            />
          ) : null}
        </View>
      ) : (
        <EmptyView
          icon={{ ios: 'scope', android: 'my_location' }}
          art="noMistakes"
          title={last ? 'Nothing to fix right now' : 'No topics to fix yet'}
          text={last ? 'Keep practising to stay sharp.' : 'Practise PYQs and take tests; the topics worth fixing show here.'}
        />
      )}

      {weak.length ? (
        <View>
          {weak.map((topic) => (
            <WeakTopicRow key={`${topic.subject}|${topic.chapter}|${topic.topic}`} stat={topic} onPractise={onPractise} first={topic === weak[0]} />
          ))}
        </View>
      ) : null}

      {last ? (
        <View
          accessible
          accessibilityLabel={`Last test, ${last.title}, ${dayLabel(last.submittedAt)}: ${last.score} of ${last.maxScore}`}
          style={[styles.lastLine, { borderTopColor: palette.border }, owl && styles.owlRule]}
        >
          <Text style={[styles.lastText, { color: palette.mutedForeground }]} numberOfLines={1}>
            {owl ? `Last test: ${last.title} · ${last.score} / ${last.maxScore}` : `Last test · ${last.title}`}
          </Text>
          {owl ? null : <Tag label={`${last.score}/${last.maxScore}`} tone={scoreTone(last.score, last.maxScore)} />}
        </View>
      ) : null}
    </Card>
  );
}

function WeakTopicRow({ stat, onPractise, first }: { stat: TopicStat; onPractise: Practise; first: boolean }) {
  const palette = usePalette();
  const owl = useLook().owl;
  const subject = asSubject(stat.subject);
  const name = syllabusLabel(stat.topic || stat.chapter);
  // The chapter says the subject well enough on screen; the spoken label names both.
  const where = stat.topic ? stat.chapter : stat.subject;
  const practise = subject && onPractise ? () => onPractise(subject, stat.chapter, stat.topic) : null;
  // Owl: a target tile and the score in the details line ("Physics · 52% right so far"), as in the reference.
  const body = (
    <>
      {owl ? <OwlIconTile icon={{ ios: 'scope', android: 'my_location' }} /> : null}
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, owl && styles.owlRowTitle, { color: palette.foreground }]} numberOfLines={2}>
          {name}
        </Text>
        <Text style={[styles.meta, { color: palette.mutedForeground }]} numberOfLines={1}>
          {owl ? `${where} · ${stat.accuracy}% right so far` : where}
        </Text>
      </View>
      {owl ? null : <Tag label={`${stat.accuracy}%`} tone={scoreTone(stat.accuracy, 100)} accessibilityLabel={`${stat.accuracy} percent right so far`} />}
      {practise ? <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={16} /> : null}
    </>
  );
  const label = `${name}, ${stat.subject}${stat.topic ? `, ${syllabusLabel(stat.chapter)}` : ''}, ${stat.accuracy} percent right so far`;
  return practise ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Practise in Practice`}
      onPress={practise}
      style={({ pressed }) => [styles.weakRow, { borderTopColor: palette.border }, owl && styles.owlRule, owl && first && styles.bare, pressed && { backgroundColor: palette.muted }]}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label} style={[styles.weakRow, { borderTopColor: palette.border }, owl && styles.owlRule, owl && first && styles.bare]}>
      {body}
    </View>
  );
}

/** Score chips stay calm: soft pink when low (never alarm red), yellow in the middle, mint when strong. */
function scoreTone(score: number, max: number) {
  const pct = max > 0 ? score / max : 0;
  return pct >= 0.7 ? ('success' as const) : pct >= 0.4 ? ('primarySoft' as const) : ('dangerSoft' as const);
}

/** The syllabus in one line; the gauge per subject and what was covered lately are on the Syllabus tab. */
function SyllabusLink({ batch, onOpen }: { batch: NonNullable<StudentOverview['batch']>; onOpen: () => void }) {
  const totals = batch.subjects.reduce(
    (acc, s) => {
      const c = batch.coverage[s];
      return c?.total ? { covered: acc.covered + c.covered, total: acc.total + c.total } : acc;
    },
    { covered: 0, total: 0 }
  );
  const pct = totals.total ? Math.round((totals.covered / totals.total) * 100) : null;
  const palette = usePalette();
  const owl = useLook().owl;
  const title = pct === null ? 'Syllabus' : `Syllabus covered ${pct}%`;
  const label = `${pct === null ? 'Syllabus' : `Syllabus covered ${pct} percent`}. Opens the Syllabus tab`;
  if (owl) {
    // Owl: a flat goldSoft strip (no border, no shadow), map icon, one line, chevron.
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onOpen} style={({ pressed }) => [styles.owlStrip, { backgroundColor: palette.warningSoft }, pressed && styles.pressed]}>
        <Icon name={{ ios: 'map', android: 'map' }} color={palette.foreground} size={18} />
        <View style={styles.flex}>
          <Text style={[styles.owlFooterTitle, { color: palette.foreground }]}>{title}</Text>
          <Text style={[styles.metaSmall, { color: palette.mutedForeground }]} numberOfLines={1}>
            By subject, and what was covered in class lately
          </Text>
        </View>
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color={palette.mutedForeground} size={18} />
      </Pressable>
    );
  }
  return (
    <Card style={styles.flush}>
      <FooterRow
        icon={{ ios: 'map', android: 'map' }}
        title={title}
        subtitle="By subject, and what was covered in class lately"
        onPress={onOpen}
        accessibilityLabel={label}
        bare
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  // Cards whose rows run edge to edge, e.g. a footer row under a hairline.
  flush: { padding: 0, gap: 0 },
  strong: { fontFamily: face.bold },
  heavy: { fontFamily: face.heavy },
  metaSmall: { fontSize: 12, lineHeight: 16 },

  // Owl look (design/owl-handoff/reference/Home.dc.html)
  owlFooterRow: { borderTopWidth: 1, minHeight: 0, paddingVertical: 12, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  owlFooterTitle: { fontSize: 14, lineHeight: 19, fontFamily: face.heavy },
  owlTodayRow: { gap: 12 },
  owlDone: { opacity: 0.7 },
  owlTimeCol: { width: 64, alignItems: 'flex-end', paddingTop: 1 },
  owlDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  owlFixHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  owlFixTitle: { fontSize: 18, lineHeight: 23 },
  owlRowTitle: { fontFamily: face.heavy, marginTop: 0 },
  owlRule: { borderTopWidth: 1, paddingVertical: 12 },
  owlStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18 },

  hero: { padding: 16, gap: 8 },
  eyebrowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  classTitle: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  eyebrow: { fontSize: 13, fontFamily: face.semibold, flexShrink: 1 },
  heroTitle: { fontSize: 20, lineHeight: 25, fontFamily: face.heavy },
  meta: { fontSize: 13, lineHeight: 18 },
  timing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroButton: { marginTop: 8 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: Neo.border.width, borderBottomLeftRadius: Neo.radius.lg - 2, borderBottomRightRadius: Neo.radius.lg - 2 },
  footerTitle: { fontSize: 15, fontFamily: face.semibold },

  today: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 },
  todayRow: { flexDirection: 'row', gap: 10 },
  // Wide enough for '12:45 PM' on one line at the default text size.
  timeCol: { width: 76 },
  time: { fontSize: 14, fontFamily: face.bold, fontVariant: ['tabular-nums'] },
  timeEnd: { fontSize: 12, marginTop: 1, fontVariant: ['tabular-nums'] },
  rail: { alignItems: 'center' },
  railLine: { width: 2, flex: 1, borderRadius: 1, marginVertical: 4 },
  todayGap: { paddingBottom: 16 },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subject: { fontSize: 15, fontFamily: face.bold, flexShrink: 1 },

  bare: { borderTopWidth: 0 },
  progressCard: { gap: 12, padding: 16 },
  fixHead: { gap: 4 },
  fixTitle: { fontSize: 17, lineHeight: 22, fontFamily: face.bold },
  fixButton: { marginTop: 8 },
  rowTitle: { fontSize: 15, lineHeight: 20, fontFamily: face.semibold, marginTop: 2 },
  weakRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 56, borderTopWidth: Neo.border.width },
  lastLine: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, borderTopWidth: Neo.border.width },
  lastText: { flex: 1, fontSize: 13, lineHeight: 18 },
  lastScore: { fontSize: 13, fontFamily: face.semibold, fontVariant: ['tabular-nums'] },
});
