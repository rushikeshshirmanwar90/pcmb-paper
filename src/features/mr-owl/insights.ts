// Mr. Owl's answers, worked out from the student's study companion
// (GET /ai-learning/me/companion), which is built from their tests, self
// assessments and practice: which topics are weak, which chapters they sit
// in, what's getting better, what's strong, what to study today, what to
// revise, and how each subject is going.
//
// Mr. Owl only says what the companion supports: a topic with too few answers
// is "not tried yet", never "weak", and "getting better" needs the server to
// have seen recent answers beat earlier ones. The explanations themselves are
// the server's AI explanations (features/ai-learning/api.ts labExplain).
//
// Plain TypeScript with type-only imports, so it's tested on its own
// (tests/mr-owl.test.mjs). Chapter names are formatted by the `label` the
// caller passes in (syllabusLabel in the app).

import type { IconName } from '@/components/kit';
import type { OwlArtName } from '@/design/owl-art';
import type { OwlChipTone } from '@/design/owl-kit';
import type { Companion, StudyArea } from '@/features/ai-learning/api';

export type OwlOptionId = 'weak' | 'chapters' | 'improving' | 'today' | 'mistakes' | 'strong' | 'revise' | 'untried' | 'progress' | 'tip';

export interface OwlOption {
  id: OwlOptionId;
  /** On the chip or card. */
  label: string;
  /** Under the label on the first menu. */
  hint: string;
  /** What the student's bubble says when they ask it. */
  ask: string;
  icon: IconName;
}

/** What a student can ask Mr. Owl, most useful first. */
export const OWL_OPTIONS: readonly OwlOption[] = [
  { id: 'weak', label: 'My weak topics', hint: 'What to fix first', ask: 'What are my weak topics?', icon: { ios: 'scope', android: 'my_location' } },
  { id: 'chapters', label: 'Weak chapters', hint: 'Where weak topics sit', ask: 'Which chapters are weak?', icon: { ios: 'books.vertical', android: 'menu_book' } },
  { id: 'improving', label: 'Getting better', hint: 'Topics on the way up', ask: 'What am I getting better at?', icon: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' } },
  { id: 'today', label: 'What to study today', hint: 'One clear next step', ask: 'What should I study today?', icon: { ios: 'sparkles', android: 'auto_awesome' } },
  { id: 'mistakes', label: 'My mistakes', hint: 'Where I lose marks', ask: 'Where do I make mistakes?', icon: { ios: 'arrow.uturn.backward', android: 'history' } },
  { id: 'strong', label: "What I'm good at", hint: 'My strong topics', ask: 'What am I good at?', icon: { ios: 'star', android: 'star' } },
  { id: 'revise', label: 'Time to revise', hint: 'Strong, but due a refresh', ask: 'What should I revise?', icon: { ios: 'arrow.clockwise', android: 'refresh' } },
  { id: 'untried', label: 'Not tried yet', hint: 'Too few answers to judge', ask: "What haven't I tried yet?", icon: { ios: 'questionmark.circle', android: 'help' } },
  { id: 'progress', label: 'How am I doing?', hint: 'My progress by subject', ask: 'How am I doing?', icon: { ios: 'chart.bar', android: 'bar_chart' } },
  { id: 'tip', label: 'A study tip', hint: 'Study smarter', ask: 'Give me a study tip.', icon: { ios: 'lightbulb', android: 'lightbulb' } },
];

export const optionOf = (id: OwlOptionId): OwlOption => OWL_OPTIONS.find((o) => o.id === id) ?? OWL_OPTIONS[0];

export type Movement = 'improving' | 'declining' | 'stable';
export type OwlBadge = { label: string; tone: OwlChipTone };
/**
 * A topic as an answer keeps it: enough to show it, explain it (key) and open
 * it. Answers are saved on the phone in the student's chats (chats.ts), so they
 * keep this copy, never the plan's whole study area (its reasons and trends).
 */
export type OwlTopic = Pick<StudyArea, 'key' | 'title' | 'subject' | 'chapter' | 'standard' | 'priority' | 'foundation' | 'repeated'> & {
  fromTest?: StudyArea['fromTest'];
  progress?: StudyArea['progress'];
};
export interface OwlTopicRow {
  area: OwlTopic;
  badge: OwlBadge | null;
  /** A short extra line, e.g. "Same question missed twice". */
  note?: string;
}
export interface OwlChapter {
  key: string;
  subject: string;
  standard: string;
  /** The bank's name; show it through `label`. */
  chapter: string;
  /** Its weak topics, in the companion's order (most work first). */
  weak: OwlTopic[];
  /** How many of those are "Focus first". */
  fixFirst: number;
  /** Topics of the chapter that can be judged: enough answers, or weak in the latest test. */
  judged: number;
}
export interface OwlStat {
  label: string;
  value: number;
  tone: OwlChipTone;
}
/** A button under an answer: ask Mr. Owl something else, or open a page. */
export type OwlAction =
  | { kind: 'ask'; option: OwlOptionId; label: string }
  | { kind: 'assessment'; subject: string | null; label: string }
  | { kind: 'roadmap'; label: string }
  | { kind: 'mistakes'; label: string }
  | { kind: 'plan'; label: string };

export interface OwlReply {
  mood: OwlArtName;
  /** What Mr. Owl says, a paragraph each. */
  lines: string[];
  topics?: OwlTopicRow[];
  chapters?: OwlChapter[];
  stats?: OwlStat[];
  actions?: OwlAction[];
}
export interface OwlContext {
  /** Formats a chapter name for the screen (syllabusLabel). */
  label: (name: string) => string;
  /** Which study tip to give: the count of tips given so far. */
  tip?: number;
}

// ─── Reading the companion ─────────────────────────────────────────────────

const WEAK: readonly StudyArea['priority'][] = ['Focus first', 'Practice next'];
/** The levels the server gives a topic with enough answers (Quest AI LEVEL_LABELS, less "Not enough yet"). */
const LEVELS: readonly (string | null)[] = ['Weak', 'Getting there', 'Strong'];

/** A topic that needs work: weak, slipping, weak in the latest test, or not consistent yet. */
export const isWeak = (a: StudyArea) => WEAK.includes(a.priority);

/** Mr. Owl can say how it's going: enough answers for a level, or weak in the latest test. */
export const isJudged = (a: StudyArea) => isWeak(a) || LEVELS.includes(a.level);

/**
 * Which way a topic's recent answers moved, or null when there are too few to say.
 * Older servers only send the trend line (companion.mjs trendText), so it's read from that.
 */
export function movementOf(a: StudyArea): Movement | null {
  if (a.movement !== undefined) return a.movement;
  if (/ is improving\./.test(a.trend)) return 'improving';
  if (/ has dipped /.test(a.trend)) return 'declining';
  if (/ is holding steady\./.test(a.trend)) return 'stable';
  return null;
}

/** A topic as an answer keeps it: a copy of the few fields Mr. Owl uses (the same for a copy). */
export function topicOf(a: OwlTopic): OwlTopic {
  const t: OwlTopic = { key: a.key, title: a.title, subject: a.subject, chapter: a.chapter, standard: a.standard, priority: a.priority, foundation: a.foundation, repeated: a.repeated };
  if (a.fromTest) t.fromTest = { testId: a.fromTest.testId, title: a.fromTest.title };
  if (a.progress) t.progress = { attempted: a.progress.attempted, correct: a.progress.correct, mistakes: a.progress.mistakes };
  return t;
}

/** Weak topics, most work first (the companion's order: the latest test's, then Focus first, then Practice next). */
export const weakTopics = (c: Companion) => c.areas.filter(isWeak);

/** Topics whose recent answers beat the earlier ones. */
export const improvingTopics = (c: Companion) => c.areas.filter((a) => movementOf(a) === 'improving' && a.priority !== 'Not yet studied' && a.priority !== 'Needs assessment');

export const decliningTopics = (c: Companion) => c.areas.filter((a) => movementOf(a) === 'declining');

/** Strong overall, and not weak in the latest test. */
export const strongTopics = (c: Companion) => c.areas.filter((a) => a.level === 'Strong' && !isWeak(a));

/** Done well, but a while ago. */
export const reviseTopics = (c: Companion) => c.areas.filter((a) => a.priority === 'Revise soon');

/** Too few answers to judge: not weak, just unknown. */
export const untriedTopics = (c: Companion) => c.areas.filter((a) => a.priority === 'Not yet studied' || a.priority === 'Needs assessment');

/** Topics with saved wrong answers: the same question missed again first, then the most mistakes. */
export function mistakeTopics(c: Companion) {
  return c.areas.filter((a) => a.hasMistakes).sort((a, b) => Number(b.repeated) - Number(a.repeated) || (b.progress?.mistakes ?? 0) - (a.progress?.mistakes ?? 0));
}

/** The chapters weak topics sit in: the most "Focus first" topics first, then the most weak topics, then the largest share. */
export function weakChapters(c: Companion): OwlChapter[] {
  const groups = new Map<string, OwlChapter>();
  for (const a of c.areas) {
    if (!a.chapter) continue;
    const key = `${a.subject}|${a.standard}|${a.chapter}`;
    const g = groups.get(key) ?? { key, subject: a.subject, standard: a.standard, chapter: a.chapter, weak: [], fixFirst: 0, judged: 0 };
    if (isJudged(a)) g.judged += 1;
    if (isWeak(a)) {
      g.weak.push(topicOf(a));
      if (a.priority === 'Focus first') g.fixFirst += 1;
    }
    groups.set(key, g);
  }
  const share = (g: OwlChapter) => g.weak.length / Math.max(g.judged, 1);
  // A stable sort: ties keep the companion's order.
  return [...groups.values()].filter((g) => g.weak.length).sort((x, y) => y.fixFirst - x.fixFirst || y.weak.length - x.weak.length || share(y) - share(x));
}

export function tally(c: Companion) {
  return {
    weak: weakTopics(c).length,
    improving: improvingTopics(c).length,
    declining: decliningTopics(c).length,
    strong: strongTopics(c).length,
    untried: untriedTopics(c).length,
    mistakes: mistakeTopics(c).length,
  };
}

// ─── Mr. Owl's answers ─────────────────────────────────────────────────────

const PRIORITY_BADGE: Record<StudyArea['priority'], OwlBadge> = {
  'Focus first': { label: 'Fix first', tone: 'orange' },
  'Practice next': { label: 'Getting there', tone: 'gold' },
  'Revise soon': { label: 'Revise soon', tone: 'gold' },
  'Doing well': { label: 'Strong', tone: 'green' },
  'Not yet studied': { label: 'Not tried', tone: 'neutral' },
  'Needs assessment': { label: 'Needs a check', tone: 'slate' },
};

export const priorityBadge = (a: OwlTopic): OwlBadge => (a.fromTest ? { label: 'From your last test', tone: 'orange' } : PRIORITY_BADGE[a.priority] ?? PRIORITY_BADGE['Needs assessment']);

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list: string[], last = 'and') => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${last} ${list[list.length - 1]}`);

const mistakeCount = (a: OwlTopic) => {
  const m = a.progress?.mistakes ?? 0;
  return m ? `${count(m, 'mistake')} to review` : undefined;
};
const mistakeNote = (a: OwlTopic) => (a.repeated ? 'Same question missed more than once' : mistakeCount(a));

const ask = (option: OwlOptionId, label = optionOf(option).label): OwlAction => ({ kind: 'ask', option, label });
/** A self assessment in the subject of the first topic Mr. Owl can't judge yet. */
const assessment = (c: Companion): OwlAction => ({ kind: 'assessment', subject: untriedTopics(c)[0]?.subject ?? c.subjects[0]?.subject ?? null, label: 'Take a quick self assessment' });
const rows = (list: OwlTopic[], badge: (a: OwlTopic) => OwlBadge | null = priorityBadge, note: (a: OwlTopic) => string | undefined = mistakeNote): OwlTopicRow[] =>
  list.map((area) => {
    const row: OwlTopicRow = { area: topicOf(area), badge: badge(area) };
    const extra = note(area);
    // Left out when there's none, so a saved answer reads back the same.
    if (extra) row.note = extra;
    return row;
  });

/** No answers to judge yet: start with a self assessment. */
function startHere(c: Companion, why: string): OwlReply {
  return { mood: 'reading', lines: [why, "A quick self assessment shows me where you stand. Then I'll know what to teach you."], actions: [assessment(c)] };
}

/** Programs without a study plan (the companion covers JEE and NEET). */
const NO_PLAN: OwlReply = {
  mood: 'hello',
  lines: ["Right now I can read study plans for JEE and NEET students only, so I can't list your topics yet.", 'I can still share a study tip!'],
  actions: [ask('tip')],
};

export const STUDY_TIPS: readonly string[] = [
  'Close your notes and try to recall the topic first. Remembering it on your own is what makes it stick.',
  'Revise a topic after a day, then after three days, then after a week. Spread-out revision beats one long session.',
  'Explain the topic out loud in two minutes, as if to a friend. Where you get stuck is what to revise.',
  'Mix questions from different chapters in one session. It trains you to spot which idea a question needs.',
  'After a wrong answer, write one line on why it went wrong. That line teaches you more than the answer does.',
  'For every formula, know what each symbol means and its unit. Checking units catches many mistakes.',
  'Study for 25 minutes, then rest for 5. Short breaks keep your focus fresh.',
  'Read each question twice and mark what it asks for. Many marks are lost to a misread question.',
  'Draw a quick diagram for each idea: forces, graphs, structures. Pictures make a topic easier to recall.',
  'Sleep well before a test. A rested brain remembers more than a late-night cram.',
];

function tipReply(n: number): OwlReply {
  const i = ((n % STUDY_TIPS.length) + STUDY_TIPS.length) % STUDY_TIPS.length;
  return { mood: 'wink', lines: [STUDY_TIPS[i]], actions: [ask('tip', 'Another tip')] };
}

/** The first thing Mr. Owl says. */
export function greeting(firstName: string): string[] {
  return [`Hoot! Hi ${firstName}, I'm Mr. Owl.`, "I've looked at your tests, self assessments and practice. Pick a question below, and I'll explain any weak topic to you, step by step."];
}

/**
 * Mr. Owl's answer to one of OWL_OPTIONS, from the companion as it is now (the
 * conversation keeps it, so an answer never changes under the student). The
 * tip needs no companion; anything else without one says it couldn't load.
 */
export function owlReply(id: OwlOptionId, c: Companion | null, ctx: OwlContext): OwlReply {
  if (id === 'tip') return tipReply(ctx.tip ?? 0);
  if (!c) return { mood: 'confused', lines: ["I couldn't open your study plan just now. Check your internet, then ask me again."] };
  if (!c.subjects.length) return NO_PLAN;
  switch (id) {
    case 'weak': {
      const weak = weakTopics(c);
      if (!weak.length) {
        if (c.starting) return startHere(c, "I can't name weak topics yet: you haven't answered enough questions for me to judge fairly.");
        return { mood: 'cheer', lines: ['Hoot hoot! No topic needs extra work right now.', 'Keep it that way: revise your strong topics now and then.'], actions: [ask('revise'), ask('strong')] };
      }
      const fixFirst = weak.filter((a) => a.priority === 'Focus first').length;
      const first =
        weak.length === 1
          ? 'This topic needs work right now.'
          : fixFirst && fixFirst < weak.length
            ? `${weak.length} topics need work: ${fixFirst} to fix first, and ${weak.length - fixFirst} getting there.`
            : `${weak.length} topics need work. The ones at the top matter most.`;
      return {
        mood: 'reading',
        lines: [first, "Tap Explain on one, and I'll teach it to you step by step."],
        topics: rows(weak),
        actions: [ask('chapters', 'Which chapters?'), ...(c.areas.some((a) => a.hasMistakes) ? [ask('mistakes')] : [])],
      };
    }
    case 'chapters': {
      const chapters = weakChapters(c);
      if (!chapters.length) {
        if (c.starting) return startHere(c, "I can't point to weak chapters yet: you haven't answered enough questions.");
        return { mood: 'cheer', lines: ['None of your chapters has a weak topic right now. Hoot hoot!'], actions: [ask('strong'), ask('revise')] };
      }
      return {
        mood: 'grad',
        lines: [chapters.length === 1 ? 'Your weak topics are all in one chapter.' : `Your weak topics sit in ${chapters.length} chapters, most work first.`, "Tap a chapter, and I'll show you its topics."],
        chapters,
        actions: [ask('weak', 'All weak topics')],
      };
    }
    case 'improving': {
      const up = improvingTopics(c);
      const down = decliningTopics(c);
      const dipped = down.length ? [`${down.length === 1 ? 'One topic has' : `${down.length} topics have`} dipped lately. You'll find ${down.length === 1 ? 'it' : 'them'} in your weak topics.`] : [];
      if (!up.length) {
        if (c.starting) return startHere(c, "I can spot topics getting better once you've answered more questions.");
        return {
          mood: 'hello',
          lines: ["No topic is climbing yet, and that's okay.", "When your recent answers in a topic beat your earlier ones, I'll show it here.", ...dipped],
          actions: [down.length ? ask('weak') : ask('today')],
        };
      }
      return {
        mood: 'cheer',
        lines: [up.length === 1 ? 'Hoot hoot! Your recent answers got better in this topic.' : `Hoot hoot! Your recent answers got better in ${up.length} topics.`, 'Practise once more to make it stick.', ...dipped],
        topics: rows(up, () => ({ label: 'Getting better', tone: 'green' }), () => undefined),
        actions: [down.length ? ask('weak') : ask('strong')],
      };
    }
    case 'today': {
      const pick = c.priorities[0];
      if (c.starting && !pick?.fromTest) return startHere(c, "Let's find your starting point first.");
      if (!pick) return { mood: 'hello', lines: ['Nothing is urgent today.', 'Revise a strong topic, or try a fresh self assessment.'], actions: [ask('revise'), assessment(c)] };
      return {
        mood: 'grad',
        lines: [`Start with ${pick.title} (${pick.subject}).`, pick.reason, 'Want me to explain it first? Tap Explain.'],
        topics: rows([pick], priorityBadge, () => undefined),
        actions: [{ kind: 'roadmap', label: 'My study roadmap' }],
      };
    }
    case 'mistakes': {
      const list = mistakeTopics(c);
      if (!list.length) {
        return { mood: 'hello', lines: ['No mistakes are saved for your topics yet.', "When you miss a question in a test or practice, I'll help you learn from it here."], actions: [ask('today')] };
      }
      const repeated = list.filter((a) => a.repeated).length;
      return {
        mood: 'reading',
        lines: [
          `You've missed questions in ${count(list.length, 'topic')}.`,
          repeated ? `In ${repeated === 1 ? 'one of them' : `${repeated} of them`}, you missed the same question more than once: start there.` : 'Look at what went wrong, then try again.',
        ],
        topics: rows(list, (a) => (a.repeated ? { label: 'Repeated', tone: 'orange' } : priorityBadge(a)), mistakeCount),
        actions: [{ kind: 'mistakes', label: 'Review my mistakes' }],
      };
    }
    case 'strong': {
      const strong = strongTopics(c);
      if (!strong.length) {
        if (c.starting) return startHere(c, "Your strong topics show up once you've answered enough questions.");
        return { mood: 'hello', lines: ['No topic is strong yet, but every answer gets you closer.', "Pick one weak topic today, and we'll work on it together."], actions: [ask('weak')] };
      }
      return {
        mood: 'cheer',
        lines: [strong.length === 1 ? "You're strong in this topic. Hoot hoot!" : `You're strong in ${strong.length} topics. Hoot hoot!`, 'Try harder, mixed questions in them to stay sharp.'],
        topics: rows(strong, () => ({ label: 'Strong', tone: 'green' }), () => undefined),
        actions: [ask('revise')],
      };
    }
    case 'revise': {
      const list = reviseTopics(c);
      if (!list.length) {
        if (c.starting) return startHere(c, 'Topics to revise show up once you have strong ones.');
        return { mood: 'hello', lines: ['Nothing is due for revision right now.', "Topics you did well in come back here when it's been a while."], actions: [ask('strong')] };
      }
      return {
        mood: 'grad',
        lines: [list.length === 1 ? "You did well in this one, but it's been a while." : `You did well in these ${list.length}, but it's been a while.`, 'A quick revision now keeps them fresh.'],
        topics: rows(list, () => ({ label: 'Revise soon', tone: 'gold' }), () => undefined),
        actions: [ask('strong')],
      };
    }
    case 'untried': {
      const list = untriedTopics(c);
      if (!list.length) return { mood: 'cheer', lines: ["You've answered questions in every topic of your plan. Hoot hoot!"], actions: [ask('weak')] };
      return {
        mood: 'hello',
        lines: [
          list.length === 1 ? "There's one topic I can't judge yet: too few answers." : `There are ${list.length} topics I can't judge yet: too few answers.`,
          "That doesn't make them weak. I can explain one, or a quick self assessment can check them.",
        ],
        topics: rows(list, priorityBadge, () => undefined),
        actions: [assessment(c)],
      };
    }
    case 'progress': {
      const t = tally(c);
      const seen = c.subjects.filter((s) => s.hasEvidence);
      const unseen = c.subjects.filter((s) => !s.hasEvidence).map((s) => s.subject);
      return {
        mood: t.improving > t.declining ? 'cheer' : 'hello',
        lines: [
          c.message,
          ...seen.map((s) => s.trend),
          ...(unseen.length ? [`No ${names(unseen, 'or')} answers yet, so I can't say how ${unseen.length === 1 ? 'it is' : 'they are'} going.`] : []),
        ],
        stats: [
          { label: 'To work on', value: t.weak, tone: 'orange' },
          { label: 'Getting better', value: t.improving, tone: 'green' },
          { label: 'Strong', value: t.strong, tone: 'gold' },
        ],
        actions: c.starting ? [assessment(c)] : [ask('weak'), ask('improving'), { kind: 'plan', label: 'Open my study plan' }],
      };
    }
  }
  return NO_PLAN;
}

/** The weak topics of one chapter, after the student taps it. */
export function chapterReply(g: OwlChapter, ctx: OwlContext): OwlReply {
  const name = ctx.label(g.chapter);
  return {
    mood: 'reading',
    lines: [g.weak.length === 1 ? `In ${name}, this is the topic to work on.` : `In ${name}, start with these ${g.weak.length} topics.`, "Tap Explain, and I'll teach one to you."],
    topics: rows(g.weak),
    actions: [ask('chapters', 'Other chapters')],
  };
}
