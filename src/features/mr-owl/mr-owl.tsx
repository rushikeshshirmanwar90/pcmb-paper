import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { confirmAction } from '@/components/confirm-action';
import { useKeyboardVisible } from '@/components/keyboard-safe-view';
import { DetailSheet, useLoad, type IconName } from '@/components/kit';
import { SCHOOL_SUBJECTS, type SchoolSubject } from '@/constants/school';
import { useSignedInUser } from '@/context/auth-context';
import { useDataVersion } from '@/context/data-version';
import { FloatingRoomProvider } from '@/context/floating-room';
import { haptic } from '@/design/haptics';
import { OwlImage, type OwlArtName } from '@/design/owl-art';
import { OwlButton, OwlChip, OwlEmptyView, OwlIcon, OwlIconButton, OwlIconTile, OwlLink, OwlSelectChip, OwlSheetHeader, OwlText, useOwl } from '@/design/owl-kit';
import { softShadow, type OwlColors } from '@/design/owl-tokens';
import { useIsDark } from '@/design/scope';
import type { Companion, ExplainMode } from '@/features/ai-learning/api';
import { ExplanationNotice, ExplanationView } from '@/features/ai-learning/explanation-view';
import { openTopic } from '@/features/ai-learning/ui';
import { waitingText } from '@/features/ai-learning/use-explanation';
import { syllabusLabel } from '@/features/syllabus/syllabus-label';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { assessmentHref } from '@/screens/student/practice/practice-links';
import { api } from '@/services/api-client';
import { loadPreference, savePreference } from '@/services/preferences';
import { addTurns, chatToOpen, clockNow, deleteAllChats, deleteChat, explainIn, nextTip, noteClosed, setMode, useChats } from './chat-store';
import { MAX_CHATS, chatSections, chatSummary, chatTime, type ExplainTurn, type NewTurn, type OwlChat, type OwlTurn } from './chats';
import { forgetExplanations, useExplanationEntry } from './explanations';
import {
  OWL_OPTIONS,
  chapterReply,
  greeting,
  optionOf,
  owlReply,
  topicOf,
  type OwlAction,
  type OwlChapter,
  type OwlOption,
  type OwlOptionId,
  type OwlReply,
  type OwlStat,
  type OwlTopic,
  type OwlTopicRow,
} from './insights';

// Mr. Owl, the student's study buddy: an owl in the bottom-right corner over
// every tab (pushed pages and tests cover him). A tap opens his chat: the
// student picks a question (weak topics, weak chapters, what's getting
// better, what to study today…) and Mr. Owl answers from their study plan
// (insights.ts). On any topic, Explain has him teach it: the server's AI
// explanation, simple, through an example, or in depth, with a way on to
// practise it. Every chat is kept on the phone (chats.ts): Your chats lists
// them to open again or delete, New chat starts another, and coming back
// after an hour away starts a new one. Nothing here changes the student's progress.

/** The round button, and its gap above the tab bar. */
const SIZE = 60;
const GAP = 12;
/** Under each tab screen's content, so its last row scrolls clear of him. */
const ROOM = SIZE + GAP;
/** Set once the student has opened Mr. Owl, so the "Tap me" hint stops. */
const SEEN_KEY = 'pcmb.mrOwl.seen';
const HINT_MS = 6000;
/** Rows of a list shown at first, and how many more each "Show more" adds. */
const SHOWN = 5;
const MORE = 10;
/** Earlier chats offered in a new chat, to pick one up again. */
const RECENT = 2;

const ARROW: IconName = { ios: 'arrow.right', android: 'arrow_forward' };
const CHEVRON: IconName = { ios: 'chevron.right', android: 'chevron_right' };
const SPARKLES: IconName = { ios: 'sparkles', android: 'auto_awesome' };
const COMPOSE: IconName = { ios: 'square.and.pencil', android: 'edit_square' };
const CHATS: IconName = { ios: 'bubble.left.and.bubble.right', android: 'forum' };
const TRASH: IconName = { ios: 'trash', android: 'delete' };

const MODES: { mode: ExplainMode; label: string }[] = [
  { mode: 'simpler', label: 'Simple' },
  { mode: 'example', label: 'Example' },
  { mode: 'detailed', label: 'Go deeper' },
];

type Status = 'loading' | 'error' | 'ready';
/** What the sheet shows: a chat, or the list of chats. */
type Pane = 'chat' | 'list';

const NO_TURNS: readonly OwlTurn[] = [];

const asSubject = (s: string | null) => (s && (SCHOOL_SUBJECTS as readonly string[]).includes(s) ? (s as SchoolSubject) : null);

/** The self assessment page: making one in the subject, or the list. */
function assessmentFor(subject: string | null): Href {
  const s = asSubject(subject);
  return s ? assessmentHref({ kind: 'build', subject: s, preset: null }) : assessmentHref({ kind: 'home' });
}

const optionFor = (chat: OwlChat) => OWL_OPTIONS.find((o) => o.id === chat.topic);
/** A chat's name: the question it began with. */
const chatTitle = (chat: OwlChat) => optionFor(chat)?.label ?? 'Chat with Mr. Owl';
const chatIcon = (chat: OwlChat) => optionFor(chat)?.icon ?? CHATS;

/** A student's tabs with Mr. Owl over them, and room under each tab screen for him. */
export function WithMrOwl({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.fill}>
      <FloatingRoomProvider value={ROOM}>{children}</FloatingRoomProvider>
      <MrOwl />
    </View>
  );
}

/** Mr. Owl for the signed-in student: the corner button, and the chats it opens. */
function MrOwl() {
  const user = useSignedInUser();
  const owner = user.id;
  const version = useDataVersion();
  const insets = useSafeAreaInsets();
  // Their chats on this phone (by student: a new student gets a new Mr. Owl, the signed-in
  // screens being keyed by the user in app/_layout).
  const store = useChats(owner);
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState<Pane>('chat');
  // The chat in view; null: a new chat, made when the student first asks something.
  const [current, setCurrent] = useState<string | null>(null);
  // The turns just added, which slide in (a chat opened again shows as it is).
  const [fresh, setFresh] = useState<readonly string[]>([]);
  // When the sheet or the list opened: what "4:30 PM" and "Yesterday" count from.
  const [now, setNow] = useState(0);
  const [hint, setHint] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // The turn to bring into view once it's laid out (a new one, or a chat's newest when it opens).
  const scrollTarget = useRef<{ id: string; animated: boolean } | null>(null);
  // The study plan loads when the chat opens, never on app start, and again after new answers.
  const plan = useLoad(() => api<Companion>('/ai-learning/me/companion'), [version], { enabled: open });

  // The first time only: "Tap me" beside the owl for a few seconds.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void loadPreference(SEEN_KEY).then((seen) => {
      if (!alive || seen) return;
      setHint(true);
      timer = setTimeout(() => setHint(false), HINT_MS);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  // Signing out, or another student: stop waiting for this one's explanations.
  useEffect(() => () => forgetExplanations(owner), [owner]);

  const chat = current === null ? null : (store.chats.find((c) => c.id === current) ?? null);
  const turns = chat?.turns ?? NO_TURNS;

  /** Brings a chat's newest turn into view once it's laid out; for no chat (new, or the list), the top. */
  const toEnd = (c: OwlChat | null) => {
    const last = c?.turns[c.turns.length - 1];
    scrollTarget.current = last ? { id: last.id, animated: false } : null;
    if (!last) scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const show = () => {
    haptic.select();
    setHint(false);
    void savePreference(SEEN_KEY, '1');
    // The plan as it is now (a teacher may have released a test since), or another try after a
    // failed one: the last plan shows meanwhile, and answers already given stay as they were.
    // (The first open loads it by enabling the load.)
    if (plan.data || plan.error) plan.reload();
    // Back soon: as they left it. After an hour away: a new chat (the earlier ones are listed).
    const { chatId, asLeft } = chatToOpen(owner, current);
    if (chatId !== current) setCurrent(chatId);
    if (!asLeft) setPane('chat');
    setFresh([]);
    toEnd(asLeft && pane === 'list' ? null : (store.chats.find((c) => c.id === chatId) ?? null));
    setNow(clockNow());
    setOpen(true);
  };
  const hide = () => {
    noteClosed(owner);
    setOpen(false);
  };

  /** Adds what was said to the chat in view; in a new chat, this makes it. */
  const say = (next: NewTurn[]) => {
    const made = addTurns(owner, chat?.id ?? null, next);
    scrollTarget.current = { id: made.ids[0], animated: true };
    setFresh(made.ids);
    if (made.chatId !== current) setCurrent(made.chatId);
    return made;
  };
  const ask = (id: OwlOptionId) => {
    const tip = id === 'tip' ? nextTip(owner) : 0;
    say([
      { kind: 'me', text: optionOf(id).ask, option: id },
      { kind: 'reply', reply: owlReply(id, plan.data, { label: syllabusLabel, tip }) },
    ]);
  };
  const explain = (area: OwlTopic) => {
    const made = say([
      { kind: 'me', text: `Explain ${area.title}` },
      { kind: 'explain', area: topicOf(area), mode: 'simpler' },
    ]);
    // Asked for at once: it may take a while, and it carries on if the chat is closed.
    explainIn(owner, made.chatId, made.ids[1], area.key, 'simpler');
  };
  /** Another mode of an explanation: asked for, unless the chat already has it. */
  const explainAs = (turn: ExplainTurn, mode: ExplainMode) => {
    if (!chat) return;
    if (!turn.saved?.[mode]) explainIn(owner, chat.id, turn.id, turn.area.key, mode);
    setMode(owner, chat.id, turn.id, mode);
  };
  const explainAgain = (turn: ExplainTurn) => {
    if (chat) explainIn(owner, chat.id, turn.id, turn.area.key, turn.mode);
  };
  const openChapter = (g: OwlChapter) =>
    say([
      { kind: 'me', text: `Show me ${syllabusLabel(g.chapter)}` },
      { kind: 'reply', reply: chapterReply(g, { label: syllabusLabel }) },
    ]);
  // Pages open under the chat, so it closes first.
  const go = (href: Href) => {
    hide();
    router.push(href);
  };
  const act = (a: OwlAction) => {
    if (a.kind === 'ask') ask(a.option);
    else if (a.kind === 'assessment') go(assessmentFor(a.subject));
    else if (a.kind === 'roadmap') go('/ai-learning/recommendations' as Href);
    else if (a.kind === 'mistakes') go('/ai-learning/mistakes' as Href);
    else go('/ai-learning' as Href);
  };
  const practise = (area: OwlTopic) => {
    hide();
    openTopic(area);
  };

  // The chats: a new one, one from the list, the list, and back.
  const newChat = () => {
    setCurrent(null);
    setPane('chat');
    setFresh([]);
    toEnd(null);
  };
  const openChat = (c: OwlChat) => {
    setCurrent(c.id);
    setPane('chat');
    setFresh([]);
    toEnd(c);
  };
  const showList = () => {
    setNow(clockNow());
    setPane('list');
    toEnd(null);
  };
  const backToChat = () => {
    setPane('chat');
    toEnd(chat);
  };
  const askDelete = (c: OwlChat) =>
    confirmAction('Delete this chat?', `"${chatTitle(c)}" will be removed from this phone.`, 'Delete', () => {
      deleteChat(owner, c.id);
      if (c.id === current) setCurrent(null);
    });
  const askDeleteAll = () =>
    confirmAction('Delete all chats?', "Every chat with Mr. Owl will be removed from this phone. This can't be undone.", 'Delete all', () => {
      deleteAllChats(owner);
      setCurrent(null);
    });

  const onTurnLayout = (id: string, e: LayoutChangeEvent) => {
    const target = scrollTarget.current;
    if (target?.id !== id) return;
    scrollTarget.current = null;
    scrollRef.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 12), animated: target.animated });
  };

  const status: Status = plan.data ? 'ready' : plan.error ? 'error' : 'loading';
  const firstName = user.name.trim().split(/\s+/)[0] || 'there';
  const inList = pane === 'list';
  const count = store.chats.length;

  const header = (
    <OwlSheetHeader
      title={inList ? 'Your chats' : 'Mr. Owl'}
      subtitle={inList ? (count ? `${count} chat${count === 1 ? '' : 's'}` : undefined) : chat ? `${chatTitle(chat)} · ${chatTime(chat.createdAt, now)}` : 'New chat'}
      paddingTop={Platform.OS === 'ios' ? 14 : insets.top + 10}
      onBack={inList ? backToChat : undefined}
      onClose={hide}
      trailing={
        inList ? null : (
          <>
            <OwlIconButton icon={CHATS} label={count ? `Your chats, ${count}` : 'Your chats'} onPress={showList} />
            {turns.length ? <OwlIconButton icon={COMPOSE} label="New chat" onPress={newChat} /> : null}
          </>
        )
      }
    />
  );

  return (
    <>
      <OwlFab hint={hint} onPress={show} />
      <DetailSheet
        visible={open}
        title="Mr. Owl"
        header={header}
        // Android's back button leaves the list for the chat; anything else closes Mr. Owl.
        onClose={Platform.OS === 'android' && inList ? backToChat : hide}
        scrollRef={scrollRef}
        footer={!inList && turns.length ? <QuickReplies ready={status === 'ready'} onAsk={ask} onNewChat={newChat} /> : undefined}
      >
        {inList ? (
          <ChatList ready={store.ready} chats={store.chats} current={chat?.id ?? null} now={now} onOpen={openChat} onNew={newChat} onDelete={askDelete} onDeleteAll={askDeleteAll} />
        ) : (
          <>
            <Greeting name={firstName} status={status} animate={!turns.length} onAsk={ask} onRetry={plan.reload} />
            {turns.map((turn, i) => (
              <TurnView
                key={turn.id}
                turn={turn}
                fresh={fresh.includes(turn.id)}
                latest={i === turns.length - 1}
                owner={owner}
                ready={status === 'ready'}
                onLayout={(e) => onTurnLayout(turn.id, e)}
                onExplain={explain}
                onMode={explainAs}
                onAgain={explainAgain}
                onChapter={openChapter}
                onAction={act}
                onPractise={practise}
              />
            ))}
            {!turns.length && count ? <Recent chats={store.chats.slice(0, RECENT)} total={count} now={now} onOpen={openChat} onAll={showList} /> : null}
          </>
        )}
      </DetailSheet>
    </>
  );
}

// ─── The corner button ─────────────────────────────────────────────────────

/**
 * The owl in a round white button with a gold ring, above the tab bar. Waves while the
 * first-time hint shows; still otherwise. Away while the keyboard is up, so he never
 * covers what's being typed (on Android the screen shrinks above the keyboard).
 */
function OwlFab({ hint, onPress }: { hint: boolean; onPress: () => void }) {
  const o = useOwl();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const bottom = useTabBarHeight() + GAP;
  const typing = useKeyboardVisible();
  if (typing) return null;
  return (
    <View pointerEvents="box-none" style={[styles.fabWrap, { bottom }]}>
      {hint ? (
        <Animated.View entering={reduce ? undefined : FadeIn.duration(300)} pointerEvents="none" style={[styles.hint, { backgroundColor: o.surface, borderColor: o.border }, softShadow(dark)]}>
          <OwlText variant="chip">Hoot! Tap me for your weak topics.</OwlText>
        </Animated.View>
      ) : null}
      <Animated.View entering={reduce ? undefined : ZoomIn.duration(350)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mr. Owl"
          accessibilityHint="Opens your study buddy: weak topics, explanations, tips and your chats"
          onPress={onPress}
          hitSlop={6}
          style={({ pressed }) => [styles.fab, { backgroundColor: o.surface, borderColor: o.gold }, softShadow(dark), pressed && styles.fabPressed]}
        >
          <OwlImage name="hello" width={40} still={!hint} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

// ─── A chat ────────────────────────────────────────────────────────────────

type Handlers = {
  onExplain: (area: OwlTopic) => void;
  /** An explain turn switched to another mode. */
  onMode: (turn: ExplainTurn, mode: ExplainMode) => void;
  /** An explain turn's explanation asked for again (it failed, or never came). */
  onAgain: (turn: ExplainTurn) => void;
  onChapter: (g: OwlChapter) => void;
  onAction: (a: OwlAction) => void;
  onPractise: (area: OwlTopic) => void;
};

/** One turn: the ones just said slide in; the newest has a moving owl. */
function TurnView({
  turn,
  fresh,
  latest,
  owner,
  ready,
  onLayout,
  ...h
}: { turn: OwlTurn; fresh: boolean; latest: boolean; owner: string; ready: boolean; onLayout: (e: LayoutChangeEvent) => void } & Handlers) {
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={fresh && !reduce ? FadeInDown.duration(240) : undefined} onLayout={onLayout}>
      {turn.kind === 'me' ? (
        <MeSays text={turn.text} />
      ) : turn.kind === 'reply' ? (
        <ReplyView reply={turn.reply} animate={latest} ready={ready} onExplain={h.onExplain} onChapter={h.onChapter} onAction={h.onAction} />
      ) : (
        <ExplainView turn={turn} owner={owner} animate={latest} onMode={(m) => h.onMode(turn, m)} onAgain={() => h.onAgain(turn)} onPractise={h.onPractise} />
      )}
    </Animated.View>
  );
}

/** Mr. Owl's bubble: his picture at the left, the words in a white card whose corner nearest him is tucked in. */
function OwlSays({ mood, animate, children }: { mood: OwlArtName; animate: boolean; children: React.ReactNode }) {
  const o = useOwl();
  const dark = useIsDark();
  return (
    <View style={styles.owlTurn}>
      <View style={styles.avatar}>
        <OwlImage name={mood} width={34} still={!animate} />
      </View>
      <View style={[styles.owlBubble, { backgroundColor: o.surface, borderColor: o.border }, softShadow(dark)]}>{children}</View>
    </View>
  );
}

/** What the student asked, on the right in navy. */
function MeSays({ text }: { text: string }) {
  const o = useOwl();
  return (
    <View style={styles.meTurn}>
      <View style={[styles.meBubble, { backgroundColor: o.primary }]}>
        <OwlText color={o.onPrimary}>{text}</OwlText>
      </View>
    </View>
  );
}

/** The hello at the top of every chat, and every question as a card (the menu); data questions wait for the study plan. */
function Greeting({ name, status, animate, onAsk, onRetry }: { name: string; status: Status; animate: boolean; onAsk: (id: OwlOptionId) => void; onRetry: () => void }) {
  const o = useOwl();
  const [hello, intro] = greeting(name);
  return (
    <View style={styles.greeting}>
      <OwlSays mood="hello" animate={animate}>
        <OwlText variant="bodyStrong">{hello}</OwlText>
        <OwlText>{intro}</OwlText>
        {status === 'loading' ? (
          <View style={styles.thinking} accessibilityLiveRegion="polite">
            <ActivityIndicator color={o.ink} />
            <OwlText variant="meta" muted style={styles.flex}>
              Looking at your answers…
            </OwlText>
          </View>
        ) : status === 'error' ? (
          <>
            <OwlText variant="meta" muted>
              I couldn&apos;t open your study plan just now. Check your internet, then try again.
            </OwlText>
            <OwlButton label="Try again" variant="soft" size="compact" onPress={onRetry} style={styles.start} />
          </>
        ) : null}
      </OwlSays>
      <View style={styles.menu}>
        {OWL_OPTIONS.map((option) => (
          <MenuCard key={option.id} option={option} disabled={status !== 'ready' && option.id !== 'tip'} onPress={() => onAsk(option.id)} />
        ))}
      </View>
    </View>
  );
}

function MenuCard({ option, disabled, onPress }: { option: OwlOption; disabled: boolean; onPress: () => void }) {
  const o = useOwl();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityHint={option.hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.menuCard, { backgroundColor: o.surface, borderColor: o.border }, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <OwlIconTile icon={option.icon} size={34} />
      <View style={styles.flex}>
        <OwlText variant="bodyStrong" numberOfLines={2}>
          {option.label}
        </OwlText>
        <OwlText variant="meta" muted numberOfLines={2}>
          {option.hint}
        </OwlText>
      </View>
    </Pressable>
  );
}

/**
 * An answer: what Mr. Owl says, then its numbers, topics or chapters, then what to do next.
 * A button asking him something else waits for the study plan (an old chat opens before it's in).
 */
function ReplyView({
  reply,
  animate,
  ready,
  onExplain,
  onChapter,
  onAction,
}: {
  reply: OwlReply;
  animate: boolean;
  ready: boolean;
  onExplain: (area: OwlTopic) => void;
  onChapter: (g: OwlChapter) => void;
  onAction: (a: OwlAction) => void;
}) {
  return (
    <OwlSays mood={reply.mood} animate={animate}>
      {reply.lines.map((line, i) => (
        <OwlText key={i} variant={i === 0 ? 'bodyStrong' : 'body'}>
          {line}
        </OwlText>
      ))}
      {reply.stats?.length ? <Stats stats={reply.stats} /> : null}
      {reply.topics?.length ? <TopicRows rows={reply.topics} onExplain={onExplain} /> : null}
      {reply.chapters?.length ? <ChapterRows chapters={reply.chapters} onOpen={onChapter} /> : null}
      {reply.actions?.length ? (
        <View style={styles.actions}>
          {reply.actions.map((a, i) => (
            <OwlButton
              key={`${a.kind}-${i}`}
              label={a.label}
              size="compact"
              variant={a.kind === 'ask' ? 'outline' : 'soft'}
              icon={a.kind === 'ask' ? undefined : ARROW}
              disabled={a.kind === 'ask' && a.option !== 'tip' && !ready}
              onPress={() => onAction(a)}
            />
          ))}
        </View>
      ) : null}
    </OwlSays>
  );
}

const statColors = (o: OwlColors, tone: OwlStat['tone']): [string, string] =>
  tone === 'orange' ? [o.orangeSoft, o.orangeInk] : tone === 'green' ? [o.greenSoft, o.greenInk] : tone === 'gold' ? [o.goldSoft, o.goldInk] : tone === 'slate' ? [o.slateSoft, o.slateInk] : [o.surface2, o.muted];

function Stats({ stats }: { stats: OwlStat[] }) {
  const o = useOwl();
  return (
    <View style={styles.stats}>
      {stats.map((s) => {
        const [fill, ink] = statColors(o, s.tone);
        return (
          <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={[styles.stat, { backgroundColor: fill }]}>
            <OwlText variant="bigNumber" color={ink}>
              {s.value}
            </OwlText>
            <OwlText variant="meta" color={ink} numberOfLines={2}>
              {s.label}
            </OwlText>
          </View>
        );
      })}
    </View>
  );
}

/** Where a topic is: its subject and chapter (unless the topic is the chapter), and Class 11 revision. */
function whereOf(area: OwlTopic) {
  const chapter = syllabusLabel(area.chapter);
  return [area.subject, chapter && chapter !== area.title ? chapter : null, area.foundation ? 'Class 11 revision' : null].filter(Boolean).join(' · ');
}

function TopicRows({ rows, onExplain }: { rows: OwlTopicRow[]; onExplain: (area: OwlTopic) => void }) {
  const o = useOwl();
  const [count, setCount] = useState(SHOWN);
  const shown = rows.slice(0, count);
  return (
    <View style={[styles.list, { borderColor: o.border }]}>
      {shown.map(({ area, badge, note }, i) => (
        <View key={area.key} style={[styles.topicRow, i > 0 && { borderTopWidth: 1, borderTopColor: o.border }]}>
          <View style={styles.flex}>
            <OwlText variant="bodyStrong">{area.title}</OwlText>
            <OwlText variant="meta" muted>
              {whereOf(area)}
            </OwlText>
            {badge || note ? (
              <View style={styles.badges}>
                {badge ? <OwlChip label={badge.label} tone={badge.tone} /> : null}
                {note ? (
                  <OwlText variant="meta" muted>
                    {note}
                  </OwlText>
                ) : null}
              </View>
            ) : null}
          </View>
          <OwlButton label="Explain" variant="soft" size="compact" icon={SPARKLES} onPress={() => onExplain(area)} accessibilityLabel={`Explain ${area.title}`} />
        </View>
      ))}
      <ShowMore left={rows.length - shown.length} onMore={() => setCount((n) => n + MORE)} />
    </View>
  );
}

function ChapterRows({ chapters, onOpen }: { chapters: OwlChapter[]; onOpen: (g: OwlChapter) => void }) {
  const o = useOwl();
  const [count, setCount] = useState(SHOWN);
  const shown = chapters.slice(0, count);
  return (
    <View style={[styles.list, { borderColor: o.border }]}>
      {shown.map((g, i) => {
        const name = syllabusLabel(g.chapter);
        const need = `${g.weak.length} of ${g.judged} topic${g.judged === 1 ? '' : 's'} need${g.weak.length === 1 ? 's' : ''} work`;
        return (
          <Pressable
            key={g.key}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${g.subject}. ${need}. Shows its topics`}
            onPress={() => onOpen(g)}
            style={({ pressed }) => [styles.chapterRow, i > 0 && { borderTopWidth: 1, borderTopColor: o.border }, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <OwlText variant="bodyStrong">{name}</OwlText>
              <OwlText variant="meta" muted>
                {`${g.subject} · Class ${g.standard} · ${need}`}
              </OwlText>
              <View style={styles.badges}>
                {g.fixFirst ? <OwlChip label={`${g.fixFirst} to fix first`} tone="orange" /> : <OwlChip label="Getting there" tone="gold" />}
              </View>
            </View>
            <OwlIcon name={CHEVRON} size={16} color={o.muted} />
          </Pressable>
        );
      })}
      <ShowMore left={chapters.length - shown.length} onMore={() => setCount((n) => n + MORE)} />
    </View>
  );
}

/** "Show 10 more" under a list, while some are hidden. */
function ShowMore({ left, onMore }: { left: number; onMore: () => void }) {
  const o = useOwl();
  if (left <= 0) return null;
  return (
    <View style={[styles.more, { borderTopColor: o.border }]}>
      <OwlLink label={`Show ${Math.min(left, MORE)} more`} accessibilityLabel={`Show ${Math.min(left, MORE)} more of ${left}`} onPress={onMore} />
    </View>
  );
}

/**
 * Mr. Owl teaching a topic: the AI explanation (Simple first; Example and Go
 * deeper on a tap, each asked for once), how it was made, and a way on to
 * practise. The chat keeps each one once it comes, so it shows again later
 * without the internet. While one is prepared he says where it is in line,
 * and the other modes wait (one at a time, like the topic page).
 */
function ExplainView({
  turn,
  owner,
  animate,
  onMode,
  onAgain,
  onPractise,
}: {
  turn: ExplainTurn;
  owner: string;
  animate: boolean;
  onMode: (mode: ExplainMode) => void;
  onAgain: () => void;
  onPractise: (area: OwlTopic) => void;
}) {
  const o = useOwl();
  const { area, mode } = turn;
  const entry = useExplanationEntry(owner, area.key, mode);
  const result = turn.saved?.[mode] ?? (entry?.status === 'ready' ? entry.result : undefined);
  const busy = !result && entry?.status === 'busy';
  const failed = !result && entry?.status === 'error';
  const pick = (next: ExplainMode) => {
    if (busy || next === mode) return;
    onMode(next);
  };
  const mood: OwlArtName = result ? 'grad' : busy ? 'reading' : failed ? 'confused' : 'hello';
  return (
    <OwlSays mood={mood} animate={animate}>
      <View>
        <OwlText variant="bodyStrong">{area.title}</OwlText>
        <OwlText variant="meta" muted>
          {whereOf(area)}
        </OwlText>
      </View>
      <View
        style={[styles.modes, busy && styles.disabled]}
        pointerEvents={busy ? 'none' : 'auto'}
        accessibilityRole="radiogroup"
        accessibilityLabel="How to explain it"
        accessibilityState={{ disabled: busy }}
      >
        {MODES.map((m) => (
          <OwlSelectChip key={m.mode} label={m.label} selected={m.mode === mode} role="radio" onPress={() => pick(m.mode)} />
        ))}
      </View>
      {result ? (
        <>
          <ExplanationView explanation={result} />
          <ExplanationNotice explanation={result} />
        </>
      ) : busy ? (
        <View style={styles.thinking} accessibilityLiveRegion="polite">
          <ActivityIndicator color={o.ink} />
          <OwlText variant="meta" muted style={styles.flex}>
            {entry?.waiting ? waitingText(entry.waiting) : 'Let me think… A new explanation can take a minute or two.'}
          </OwlText>
        </View>
      ) : failed ? (
        <>
          <OwlText accessibilityLiveRegion="polite">{entry?.error}</OwlText>
          <OwlButton label="Try again" variant="soft" size="compact" onPress={onAgain} style={styles.start} />
        </>
      ) : (
        // Never came (the app closed while it was prepared), or this mode isn't asked for yet.
        <OwlButton label="Explain it" variant="soft" size="compact" icon={SPARKLES} onPress={onAgain} style={styles.start} />
      )}
      <OwlButton label="Practise this topic" variant="outline" size="compact" icon={ARROW} onPress={() => onPractise(area)} style={styles.start} />
    </OwlSays>
  );
}

/** Every question, always one tap away under the chat, and New chat. */
function QuickReplies({ ready, onAsk, onNewChat }: { ready: boolean; onAsk: (id: OwlOptionId) => void; onNewChat: () => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickScroll} contentContainerStyle={styles.quick} accessibilityLabel="Ask Mr. Owl">
      {OWL_OPTIONS.map((option) => (
        <QuickChip key={option.id} label={option.label} icon={option.icon} disabled={!ready && option.id !== 'tip'} onPress={() => onAsk(option.id)} />
      ))}
      <QuickChip label="New chat" icon={COMPOSE} onPress={onNewChat} />
    </ScrollView>
  );
}

function QuickChip({ label, icon, disabled = false, onPress }: { label: string; icon: IconName; disabled?: boolean; onPress: () => void }) {
  const o = useOwl();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.quickChip, { backgroundColor: o.surface, borderColor: o.border }, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <OwlIcon name={icon} size={14} color={o.ink} />
      <OwlText variant="chip" numberOfLines={1}>
        {label}
      </OwlText>
    </Pressable>
  );
}

// ─── The chats ─────────────────────────────────────────────────────────────

/** Under a new chat's menu: the latest earlier chats, to pick one up again, and the way to all of them. */
function Recent({ chats, total, now, onOpen, onAll }: { chats: readonly OwlChat[]; total: number; now: number; onOpen: (c: OwlChat) => void; onAll: () => void }) {
  const o = useOwl();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <OwlText variant="overline" muted accessibilityRole="header" style={styles.flex}>
          Pick up where you left off
        </OwlText>
        <OwlLink label={total > chats.length ? `All ${total} chats` : 'All chats'} accessibilityLabel="Your chats" onPress={onAll} />
      </View>
      <View style={[styles.list, { borderColor: o.border }]}>
        {chats.map((c, i) => (
          <ChatRow key={c.id} chat={c} now={now} first={i === 0} onOpen={() => onOpen(c)} />
        ))}
      </View>
    </View>
  );
}

/** Every chat on the phone, by when it was last used, to open again or delete; and a new one. */
function ChatList({
  ready,
  chats,
  current,
  now,
  onOpen,
  onNew,
  onDelete,
  onDeleteAll,
}: {
  ready: boolean;
  chats: readonly OwlChat[];
  current: string | null;
  now: number;
  onOpen: (c: OwlChat) => void;
  onNew: () => void;
  onDelete: (c: OwlChat) => void;
  onDeleteAll: () => void;
}) {
  const o = useOwl();
  if (!chats.length) {
    if (!ready) {
      return (
        <View style={styles.thinking} accessibilityLiveRegion="polite">
          <ActivityIndicator color={o.ink} />
          <OwlText variant="meta" muted style={styles.flex}>
            Opening your chats…
          </OwlText>
        </View>
      );
    }
    return <OwlEmptyView title="No chats yet" text="Ask Mr. Owl a question, and your chat is kept here to read again." action={<OwlButton label="Start a chat" icon={COMPOSE} onPress={onNew} />} />;
  }
  return (
    <>
      <OwlButton label="New chat" icon={COMPOSE} onPress={onNew} />
      {chatSections(chats, now).map((s) => (
        <View key={s.title} style={styles.section}>
          <OwlText variant="overline" muted accessibilityRole="header">
            {s.title}
          </OwlText>
          <View style={[styles.list, { borderColor: o.border }]}>
            {s.chats.map((c, i) => (
              <ChatRow key={c.id} chat={c} now={now} first={i === 0} current={c.id === current} onOpen={() => onOpen(c)} onDelete={() => onDelete(c)} />
            ))}
          </View>
        </View>
      ))}
      <View style={styles.listFoot}>
        <OwlText variant="meta" muted style={styles.center}>
          {`Your latest ${MAX_CHATS} chats are kept on this phone.`}
        </OwlText>
        <OwlLink label="Delete all chats" onPress={onDeleteAll} />
      </View>
    </>
  );
}

/** A chat in a list: the question it began with, when, and what was in it; tap to open it. */
function ChatRow({ chat, now, first, current = false, onOpen, onDelete }: { chat: OwlChat; now: number; first: boolean; current?: boolean; onOpen: () => void; onDelete?: () => void }) {
  const o = useOwl();
  const title = chatTitle(chat);
  const when = chatTime(chat.updatedAt, now);
  const summary = chatSummary(chat);
  return (
    <View style={[styles.chatRow, !first && { borderTopWidth: 1, borderTopColor: o.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${when}${current ? ', the chat you were in' : ''}. ${summary}`}
        accessibilityHint="Opens this chat"
        onPress={onOpen}
        style={({ pressed }) => [styles.chatOpen, pressed && styles.pressed]}
      >
        <OwlIconTile icon={chatIcon(chat)} size={34} />
        <View style={styles.flex}>
          <View style={styles.chatTop}>
            <OwlText variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {title}
            </OwlText>
            <OwlText variant="meta" muted>
              {when}
            </OwlText>
          </View>
          {summary ? (
            <OwlText variant="meta" muted numberOfLines={2}>
              {summary}
            </OwlText>
          ) : null}
          {current ? (
            <View style={styles.badges}>
              <OwlChip label="Current chat" tone="gold" />
            </View>
          ) : null}
        </View>
      </Pressable>
      {onDelete ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete chat: ${title}, ${when}`} onPress={onDelete} hitSlop={8} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
          <OwlIcon name={TRASH} size={18} color={o.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  start: { alignSelf: 'flex-start' },
  center: { textAlign: 'center' },

  fabWrap: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fab: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  fabPressed: { transform: [{ scale: 0.94 }] },
  hint: { maxWidth: 210, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5, borderRadius: 16, borderBottomRightRadius: 4 },

  greeting: { gap: 12 },
  owlTurn: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  avatar: { width: 38, alignItems: 'center', paddingTop: 2 },
  owlBubble: { flex: 1, minWidth: 0, gap: 10, padding: 14, borderWidth: 1.5, borderRadius: 18, borderTopLeftRadius: 6 },
  meTurn: { flexDirection: 'row', justifyContent: 'flex-end', paddingLeft: 48 },
  meBubble: { flexShrink: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderTopRightRadius: 6 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  menuCard: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, minHeight: 64, borderWidth: 1.5, borderRadius: 16 },

  list: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 12 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  chapterRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 56 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  more: { paddingVertical: 10, borderTopWidth: 1 },

  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  // Edge to edge across the sheet's footer (its padding is 16), scrolling sideways.
  quickScroll: { marginHorizontal: -16 },
  quick: { gap: 8, paddingHorizontal: 16 },
  quickChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderWidth: 1.5, borderRadius: 999 },

  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  chatTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trash: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  listFoot: { alignItems: 'center', gap: 10, paddingTop: 4 },
});
