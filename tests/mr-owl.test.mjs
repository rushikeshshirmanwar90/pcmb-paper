import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as owl from '../src/features/mr-owl/insights.ts';
import * as chats from '../src/features/mr-owl/chats.ts';

// Mr. Owl (src/features/mr-owl): his answers come from the student's study
// companion (GET /ai-learning/me/companion), and his explanations from the
// server's AI explanations, asked for once per topic and mode. Every chat is
// kept on the phone by student (chats.ts, chat-store.ts), to open again.

const area = (key, patch = {}) => ({
  key, title: key, subject: 'Physics', chapter: 'Kinematics', topic: key, standard: '11',
  priority: 'Doing well', reason: `Why ${key}.`, level: 'Strong', understanding: null, next: 'Practise.',
  trend: 'Physics is holding steady. Use your next practice to work on one area.', movement: 'stable',
  repeated: false, hasMistakes: false, lastEvidenceAt: null, examNote: '', foundation: false,
  progress: { attempted: 10, correct: 8, mistakes: 0 }, fromTest: null, ...patch,
});
const subject = (name, patch = {}) => ({ subject: name, trend: `${name} is holding steady.`, strengths: [], attention: [], unattempted: [], needsAssessment: [], next: null, hasEvidence: true, ...patch });
const companion = (areas, patch = {}) => ({
  student: { studentId: 'me', synthetic: false, standard: '11', examVersion: 'jee' }, exam: 'JEE', asOf: '2026-12-25T00:00:00.000Z', starting: false,
  message: 'One clear step today.', trend: '', priorities: areas.slice(0, 3), areas, roadmap: [],
  subjects: [subject('Physics'), subject('Chemistry')], recent: [], ...patch,
});
const ctx = { label: (name) => `«${name}»` };

// In the server's order: the latest test's first, then Focus first, Practice next, Revise soon,
// Needs assessment, Not yet studied, Doing well.
const plan = companion([
  area('Friction', { fromTest: { testId: 't1', title: 'Unit test 3' }, priority: 'Focus first', level: 'Getting there', chapter: 'Laws of Motion', hasMistakes: true, progress: { attempted: 6, correct: 2, mistakes: 4 } }),
  area('Projectiles', { priority: 'Focus first', level: 'Weak', movement: 'declining', trend: 'Physics has dipped in recent answers. Revisit mistakes before trying another assessment.', hasMistakes: true, repeated: true, progress: { attempted: 8, correct: 3, mistakes: 2 } }),
  area('Mole Concept', { subject: 'Chemistry', chapter: 'Some Basic Concepts', priority: 'Practice next', level: 'Getting there', movement: 'improving', trend: 'Chemistry is improving. Keep practising to build on your recent answers.' }),
  area('Relative Velocity', { priority: 'Practice next', level: 'Getting there' }),
  area('Vectors', { priority: 'Revise soon', level: 'Strong', chapter: 'Motion in a Plane' }),
  area('Circular Motion', { priority: 'Needs assessment', level: null, movement: null, trend: 'More assessment history will help show how Physics is progressing.', chapter: 'Motion in a Plane', progress: { attempted: 1, correct: 0, mistakes: 1 }, hasMistakes: true }),
  area('Atomic Models', { subject: 'Chemistry', chapter: 'Structure of Atom', priority: 'Not yet studied', level: null, movement: null, progress: { attempted: 0, correct: 0, mistakes: 0 } }),
  area('Graphs of Motion', { priority: 'Doing well', level: 'Strong', movement: 'improving' }),
]);
const keys = (list) => list.map((a) => a.key);
const names = (reply) => (reply.topics ?? []).map((t) => t.area.key);

test('every question has a label, a hint, what the student says, and an icon on both platforms; weak topics come first', () => {
  const ids = owl.OWL_OPTIONS.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.slice(0, 3), ['weak', 'chapters', 'improving']);
  for (const o of owl.OWL_OPTIONS) {
    for (const text of [o.label, o.hint, o.ask]) assert(text.trim().length > 2, o.id);
    assert(o.icon.ios && o.icon.android, o.id);
  }
  assert.equal(owl.optionOf('tip').id, 'tip');
});

test('the direction a topic moved comes from the server word, or from the trend line of an older server', () => {
  assert.equal(owl.movementOf(area('a', { movement: 'improving', trend: 'Physics has dipped in recent answers.' })), 'improving');
  assert.equal(owl.movementOf(area('a', { movement: null, trend: 'Physics is improving. Keep practising.' })), null, 'the server said too few answers');
  const old = (trend) => owl.movementOf({ ...area('a'), movement: undefined, trend });
  assert.equal(old('Physics is improving. Keep practising to build on your recent answers.'), 'improving');
  assert.equal(old('Physics has dipped in recent answers. Revisit mistakes before trying another assessment.'), 'declining');
  assert.equal(old('Physics is holding steady. Use your next practice to work on one area.'), 'stable');
  assert.equal(old('More assessment history will help show how Physics is progressing.'), null);
});

test('weak topics are the ones to fix first and the ones getting there, in the plan\'s order; topics with too few answers are never called weak', () => {
  assert.deepEqual(keys(owl.weakTopics(plan)), ['Friction', 'Projectiles', 'Mole Concept', 'Relative Velocity']);
  assert(owl.weakTopics(plan).every((a) => owl.isWeak(a)));
  assert.deepEqual(keys(owl.untriedTopics(plan)), ['Circular Motion', 'Atomic Models']);
  for (const a of owl.untriedTopics(plan)) assert(!owl.isWeak(a));
});

test('getting better needs recent answers to beat earlier ones; strong topics never include one weak in the latest test', () => {
  assert.deepEqual(keys(owl.improvingTopics(plan)), ['Mole Concept', 'Graphs of Motion']);
  assert.deepEqual(keys(owl.decliningTopics(plan)), ['Projectiles']);
  // Strong overall, but weak in the latest test: it is a topic to fix, not a strength.
  const mixed = companion([area('Optics', { level: 'Strong', priority: 'Focus first', fromTest: { testId: 't', title: 'Mock 1' } }), area('Waves')]);
  assert.deepEqual(keys(owl.strongTopics(mixed)), ['Waves']);
  assert.deepEqual(keys(owl.strongTopics(plan)), ['Vectors', 'Graphs of Motion']);
  assert.deepEqual(keys(owl.reviseTopics(plan)), ['Vectors']);
  // An untried topic that the server saw climbing is still not "getting better" (too few answers to judge).
  assert.deepEqual(keys(owl.improvingTopics(companion([area('x', { priority: 'Needs assessment', level: null, movement: 'improving' })]))), []);
});

test('mistakes: the same question missed again comes first, then the most mistakes', () => {
  assert.deepEqual(keys(owl.mistakeTopics(plan)), ['Projectiles', 'Friction', 'Circular Motion']);
});

test('weak chapters: grouped by subject, class and chapter; most "fix first" first; counting only topics that can be judged', () => {
  const chapters = owl.weakChapters(plan);
  assert.deepEqual(chapters.map((g) => g.chapter), ['Kinematics', 'Laws of Motion', 'Some Basic Concepts']);
  const kinematics = chapters[0];
  assert.deepEqual(keys(kinematics.weak), ['Projectiles', 'Relative Velocity']);
  assert.equal(kinematics.fixFirst, 1);
  // Projectiles, Relative Velocity, Graphs of Motion: Kinematics has no untried topic.
  assert.equal(kinematics.judged, 3);
  // No weak topic: not listed (Motion in a Plane has one to revise and one untried).
  assert(!chapters.some((g) => g.chapter === 'Motion in a Plane'));
  // The same chapter name in another subject or class is another chapter; a topic with no chapter is left out.
  const split = owl.weakChapters(companion([
    area('a', { priority: 'Practice next', chapter: 'Basics' }),
    area('b', { priority: 'Practice next', chapter: 'Basics', subject: 'Chemistry' }),
    area('c', { priority: 'Practice next', chapter: 'Basics', standard: '12' }),
    area('d', { priority: 'Focus first', chapter: '' }),
    area('e', { priority: 'Doing well', chapter: 'Basics', level: 'Not enough yet' }),
  ]));
  assert.equal(split.length, 3);
  assert(split.every((g) => g.judged === 1), 'a sufficient topic whose level is "Not enough yet" is not judged');
  // Ties: the larger share of weak topics first, then the plan's order.
  const share = owl.weakChapters(companion([
    area('p1', { priority: 'Practice next', chapter: 'P' }), area('p2', { chapter: 'P' }), area('p3', { chapter: 'P' }),
    area('q1', { priority: 'Practice next', chapter: 'Q' }),
  ]));
  assert.deepEqual(share.map((g) => g.chapter), ['Q', 'P']);
});

test('the badge on a topic says why it is listed; the latest test outranks everything', () => {
  assert.deepEqual(owl.priorityBadge(plan.areas[0]), { label: 'From your last test', tone: 'orange' });
  assert.deepEqual(owl.priorityBadge(plan.areas[1]), { label: 'Fix first', tone: 'orange' });
  assert.deepEqual(owl.priorityBadge(plan.areas[2]), { label: 'Getting there', tone: 'gold' });
  assert.deepEqual(owl.priorityBadge(plan.areas[5]), { label: 'Needs a check', tone: 'slate' });
  assert.deepEqual(owl.priorityBadge(plan.areas[6]), { label: 'Not tried', tone: 'neutral' });
});

test('"My weak topics": the list, most work first, with a way on to the chapters and the mistakes', () => {
  const reply = owl.owlReply('weak', plan, ctx);
  assert.deepEqual(names(reply), ['Friction', 'Projectiles', 'Mole Concept', 'Relative Velocity']);
  assert.match(reply.lines[0], /4 topics need work: 2 to fix first, and 2 getting there\./);
  assert.match(reply.lines.join(' '), /Explain/);
  assert.deepEqual(reply.topics[1].note, 'Same question missed more than once');
  assert.deepEqual(reply.actions.map((a) => a.kind === 'ask' && a.option), ['chapters', 'mistakes']);
  // One weak topic, no mistakes anywhere: no mistakes button.
  const one = owl.owlReply('weak', companion([area('a', { priority: 'Practice next' })]), ctx);
  assert.equal(one.lines[0], 'This topic needs work right now.');
  assert.deepEqual(one.actions.map((a) => a.option), ['chapters']);
});

test('no weak topics: a new student is sent to a self assessment in the subject they have not tried; anyone else is cheered', () => {
  const fresh = companion([area('Bonding', { subject: 'Chemistry', priority: 'Not yet studied', level: null, movement: null })], { starting: true });
  const reply = owl.owlReply('weak', fresh, ctx);
  assert.equal(reply.topics, undefined);
  assert.deepEqual(reply.actions, [{ kind: 'assessment', subject: 'Chemistry', label: 'Take a quick self assessment' }]);
  assert.match(reply.lines[0], /haven't answered enough questions/);
  const fine = owl.owlReply('weak', companion([area('Waves')]), ctx);
  assert.equal(fine.mood, 'cheer');
  assert.deepEqual(fine.actions.map((a) => a.option), ['revise', 'strong']);
});

test('weak chapters, then one chapter: its weak topics, the chapter name formatted for the screen', () => {
  const reply = owl.owlReply('chapters', plan, ctx);
  assert.equal(reply.chapters.length, 3);
  assert.match(reply.lines[0], /3 chapters/);
  const inner = owl.chapterReply(reply.chapters[0], ctx);
  assert.deepEqual(names(inner), ['Projectiles', 'Relative Velocity']);
  assert.match(inner.lines[0], /^In «Kinematics», start with these 2 topics\.$/);
  assert.deepEqual(inner.actions.map((a) => a.option), ['chapters']);
});

test('getting better: the climbing topics, and a word about any that dipped', () => {
  const reply = owl.owlReply('improving', plan, ctx);
  assert.deepEqual(names(reply), ['Mole Concept', 'Graphs of Motion']);
  assert(reply.topics.every((t) => t.badge.label === 'Getting better'));
  assert.match(reply.lines.join(' '), /One topic has dipped lately/);
  assert.deepEqual(reply.actions.map((a) => a.option), ['weak']);
  const flat = owl.owlReply('improving', companion([area('a')]), ctx);
  assert.equal(flat.topics, undefined);
  assert.match(flat.lines[0], /No topic is climbing yet/);
});

test('what to study today: the plan\'s first priority, with its reason and an Explain button', () => {
  const reply = owl.owlReply('today', plan, ctx);
  assert.deepEqual(names(reply), ['Friction']);
  assert.equal(reply.lines[0], 'Start with Friction (Physics).');
  assert.equal(reply.lines[1], plan.priorities[0].reason);
  assert.deepEqual(reply.actions, [{ kind: 'roadmap', label: 'My study roadmap' }]);
  // A new student: weak in their first test, so that comes first; otherwise a self assessment.
  const tested = companion([area('x', { priority: 'Focus first', fromTest: { testId: 't', title: 'T' } })], { starting: true });
  assert.deepEqual(names(owl.owlReply('today', tested, ctx)), ['x']);
  const fresh = companion([area('y', { priority: 'Not yet studied', level: null })], { starting: true });
  assert.equal(owl.owlReply('today', fresh, ctx).actions[0].kind, 'assessment');
});

test('mistakes, strong, revise and untried each list what they say, with the right badges', () => {
  const mistakes = owl.owlReply('mistakes', plan, ctx);
  assert.deepEqual(names(mistakes), ['Projectiles', 'Friction', 'Circular Motion']);
  assert.equal(mistakes.topics[0].badge.label, 'Repeated');
  assert.equal(mistakes.topics[0].note, '2 mistakes to review');
  assert.equal(mistakes.topics[2].note, '1 mistake to review');
  assert.match(mistakes.lines[1], /^In one of them, you missed the same question more than once/);
  assert.deepEqual(mistakes.actions, [{ kind: 'mistakes', label: 'Review my mistakes' }]);
  assert.deepEqual(names(owl.owlReply('strong', plan, ctx)), ['Vectors', 'Graphs of Motion']);
  assert.deepEqual(names(owl.owlReply('revise', plan, ctx)), ['Vectors']);
  const untried = owl.owlReply('untried', plan, ctx);
  assert.deepEqual(names(untried), ['Circular Motion', 'Atomic Models']);
  assert.match(untried.lines[1], /doesn't make them weak/);
  assert.equal(untried.actions[0].subject, 'Physics');
});

test('how am I doing: the numbers match the lists, with each subject\'s trend, and says which subjects have no answers', () => {
  const quiet = companion(plan.areas, { subjects: [subject('Physics', { trend: 'Physics is improving.' }), subject('Chemistry', { hasEvidence: false })] });
  const reply = owl.owlReply('progress', quiet, ctx);
  assert.deepEqual(reply.stats.map((s) => [s.label, s.value]), [['To work on', 4], ['Getting better', 2], ['Strong', 2]]);
  assert.deepEqual(owl.tally(quiet), { weak: 4, improving: 2, declining: 1, strong: 2, untried: 2, mistakes: 3 });
  assert.deepEqual(reply.lines, ['One clear step today.', 'Physics is improving.', "No Chemistry answers yet, so I can't say how it is going."]);
  assert.equal(reply.mood, 'cheer');
  const three = owl.owlReply('progress', companion([], { subjects: [subject('Physics', { hasEvidence: false }), subject('Chemistry', { hasEvidence: false }), subject('Biology', { hasEvidence: false })] }), ctx);
  assert.equal(three.lines.at(-1), "No Physics, Chemistry or Biology answers yet, so I can't say how they are going.");
});

test('study tips take turns, and need no study plan', () => {
  const tips = owl.STUDY_TIPS.map((_, n) => owl.owlReply('tip', null, { ...ctx, tip: n }).lines[0]);
  assert.equal(new Set(tips).size, owl.STUDY_TIPS.length);
  assert.equal(owl.owlReply('tip', null, { ...ctx, tip: owl.STUDY_TIPS.length }).lines[0], tips[0]);
  assert.deepEqual(owl.owlReply('tip', plan, ctx).actions, [{ kind: 'ask', option: 'tip', label: 'Another tip' }]);
});

test('without a plan he says it could not load; a program with no study plan says so for every question', () => {
  for (const { id } of owl.OWL_OPTIONS) {
    if (id === 'tip') continue;
    const none = owl.owlReply(id, null, ctx);
    assert.equal(none.mood, 'confused');
    assert.equal(none.topics, undefined);
    const other = owl.owlReply(id, companion([], { subjects: [], exam: null }), ctx);
    assert.match(other.lines[0], /JEE and NEET students only/);
    assert.deepEqual(other.actions.map((a) => a.option), ['tip']);
  }
});

test('every answer has words, a known mood, and buttons that lead to real questions', () => {
  const moods = new Set(['hello', 'wink', 'heart', 'grad', 'reading', 'cheer', 'sleep', 'sad', 'confused']);
  const ids = new Set(owl.OWL_OPTIONS.map((o) => o.id));
  const plans = [plan, companion([]), companion([area('a', { priority: 'Not yet studied', level: null })], { starting: true }), companion([area('b', { priority: 'Practice next', movement: 'declining' })])];
  for (const p of plans) {
    for (const { id } of owl.OWL_OPTIONS) {
      const reply = owl.owlReply(id, p, ctx);
      assert(reply.lines.length && reply.lines.every((l) => typeof l === 'string' && l.trim()), `${id}: ${JSON.stringify(reply.lines)}`);
      assert(moods.has(reply.mood), `${id}: ${reply.mood}`);
      for (const a of reply.actions ?? []) {
        assert(a.label.trim(), id);
        if (a.kind === 'ask') assert(ids.has(a.option), `${id} → ${a.option}`);
        // A button never asks the same question again (except another tip).
        if (a.kind === 'ask' && id !== 'tip') assert.notEqual(a.option, id);
      }
      for (const t of reply.topics ?? []) {
        assert(p.areas.some((a) => a.key === t.area.key), 'topics are the plan\'s own, so Explain asks for a real cell');
        assert.deepEqual(t.area, owl.topicOf(t.area), 'a slim copy, as a chat keeps it');
      }
    }
  }
});

test('an answer keeps a slim copy of each topic (what it shows, explains and opens), and reads back the same from the phone', () => {
  const full = plan.areas[0];
  const slim = owl.topicOf(full);
  assert.notEqual(slim, full);
  assert.deepEqual(Object.keys(slim).sort(), ['chapter', 'foundation', 'fromTest', 'key', 'priority', 'progress', 'repeated', 'standard', 'subject', 'title']);
  assert.deepEqual(owl.topicOf(area('plain', { fromTest: null, progress: undefined })), {
    key: 'plain', title: 'plain', subject: 'Physics', chapter: 'Kinematics', standard: '11', priority: 'Doing well', foundation: false, repeated: false,
  });
  for (const { id } of owl.OWL_OPTIONS) {
    const reply = owl.owlReply(id, plan, ctx);
    assert.deepEqual(JSON.parse(JSON.stringify(reply)), reply, id);
  }
  // A chapter keeps slim copies too, and they give the same badges and notes as the plan's topics.
  const [kinematics] = owl.weakChapters(plan);
  assert(kinematics.weak.every((t) => !('reason' in t) && !('trend' in t)));
  const inner = owl.chapterReply(kinematics, ctx);
  assert.deepEqual(inner.topics.map((t) => [t.badge.label, t.note ?? null]), [['Fix first', 'Same question missed more than once'], ['Getting there', null]]);
});

// ─── The explanation store ─────────────────────────────────────────────────

/** explanations.ts with labExplain replaced, in this realm (so its errors are Errors). */
function loadStore(labExplain) {
  const source = readFileSync(new URL('../src/features/mr-owl/explanations.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const deps = {
    react: { useSyncExternalStore: (_subscribe, read) => read() },
    '@/features/ai-learning/api': { labExplain },
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (key) => {
    assert(key in deps, `unexpected import ${key}`);
    return deps[key];
  });
  return exports;
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
/** A labExplain whose answers the test gives out, one call at a time. */
function server() {
  const calls = [];
  const labExplain = (studentId, cell, mode, signal, opts) =>
    new Promise((resolve, reject) => calls.push({ studentId, cell, mode, signal, opts, resolve, reject }));
  return { calls, labExplain };
}
const text = (mode) => ({ mode, text: `About it, ${mode}`, notice: 'AI-generated study help.', generated: true });

test('an explanation is asked for once per student, topic and mode, and stays for when the chat opens again', async () => {
  const s = server();
  const store = loadStore(s.labExplain);
  assert.equal(store.useExplanationEntry('me', 'cell-1', 'simpler'), null);
  const asked = store.askExplanation('me', 'cell-1', 'simpler');
  // Asked again (from another chat) while it's prepared: the same request.
  assert.equal(store.askExplanation('me', 'cell-1', 'simpler'), asked);
  assert.equal(s.calls.length, 1);
  assert.deepEqual([s.calls[0].studentId, s.calls[0].cell, s.calls[0].mode], ['me', 'cell-1', 'simpler']);
  assert.equal(store.useExplanationEntry('me', 'cell-1', 'simpler').status, 'busy');
  s.calls[0].resolve(text('simpler'));
  assert.deepEqual(await asked, text('simpler'), 'it resolves with the explanation, for the chat to keep');
  const ready = store.useExplanationEntry('me', 'cell-1', 'simpler');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.result.text, 'About it, simpler');
  assert.equal(await store.askExplanation('me', 'cell-1', 'simpler'), ready.result, 'one already here comes at once');
  assert.equal(s.calls.length, 1, 'never written twice');
  // Another mode, topic or student is its own.
  store.askExplanation('me', 'cell-1', 'example');
  store.askExplanation('me', 'cell-2', 'simpler');
  store.askExplanation('other', 'cell-1', 'simpler');
  assert.equal(s.calls.length, 4);
});

test('while prepared in the background it says its place in line, keeping when it started; a failure is tried again on the next ask', async () => {
  const s = server();
  const store = loadStore(s.labExplain);
  store.askExplanation('me', 'c', 'detailed');
  s.calls[0].opts.onWaiting(3);
  const first = store.useExplanationEntry('me', 'c', 'detailed').waiting;
  assert.equal(first.position, 3);
  s.calls[0].opts.onWaiting(0);
  const later = store.useExplanationEntry('me', 'c', 'detailed').waiting;
  assert.deepEqual(later, { position: 0, since: first.since });
  s.calls[0].reject(new Error('You have used today\'s explanations.'));
  await settle();
  assert.deepEqual(store.useExplanationEntry('me', 'c', 'detailed'), { status: 'error', error: 'You have used today\'s explanations.' });
  const again = store.askExplanation('me', 'c', 'detailed');
  assert.equal(s.calls.length, 2);
  assert.equal(store.useExplanationEntry('me', 'c', 'detailed').status, 'busy');
  s.calls[1].reject('not an Error');
  assert.equal(await again, null, 'a failure resolves with nothing to keep');
  assert.match(store.useExplanationEntry('me', 'c', 'detailed').error, /couldn't explain this just now/);
});

test('forgetting a student (sign-out) stops their requests and drops their explanations, and a late answer stays dropped', async () => {
  const s = server();
  const store = loadStore(s.labExplain);
  const stopped = store.askExplanation('me', 'a', 'simpler');
  store.askExplanation('me', 'b', 'simpler');
  store.askExplanation('other', 'a', 'simpler');
  s.calls[1].resolve(text('simpler'));
  await settle();
  store.forgetExplanations('me');
  assert.equal(s.calls[0].signal.aborted, true);
  assert.equal(s.calls[2].signal.aborted, false, 'another student is untouched');
  assert.equal(store.useExplanationEntry('me', 'a', 'simpler'), null);
  assert.equal(store.useExplanationEntry('me', 'b', 'simpler'), null);
  assert.equal(store.useExplanationEntry('other', 'a', 'simpler').status, 'busy');
  s.calls[0].resolve(text('simpler'));
  assert.equal(await stopped, null, 'nothing reaches a chat after sign-out');
  assert.equal(store.useExplanationEntry('me', 'a', 'simpler'), null);
  // Asking again after forgetting sends a new request.
  store.askExplanation('me', 'a', 'simpler');
  assert.equal(s.calls.length, 4);
});

test('a long chat keeps the newest 40 explanations; one still being prepared is never dropped', async () => {
  const s = server();
  const store = loadStore(s.labExplain);
  store.askExplanation('me', 'slow', 'simpler');
  for (let i = 0; i < 45; i++) {
    store.askExplanation('me', `cell-${i}`, 'simpler');
    s.calls.at(-1).resolve(text('simpler'));
    await settle();
  }
  assert.equal(store.useExplanationEntry('me', 'slow', 'simpler').status, 'busy');
  assert.equal(store.useExplanationEntry('me', 'cell-0', 'simpler'), null);
  assert.equal(store.useExplanationEntry('me', 'cell-44', 'simpler').status, 'ready');
  const kept = Array.from({ length: 45 }, (_, i) => store.useExplanationEntry('me', `cell-${i}`, 'simpler')).filter(Boolean);
  assert.equal(kept.length, 39, '39 ready ones and the one being prepared');
});

// ─── The chats ─────────────────────────────────────────────────────────────

let made = 0;
const makeId = () => `id-${++made}`;
const meTurn = (option) => ({ kind: 'me', text: owl.optionOf(option).ask, option });
const replyTurn = (lines = ['An answer.']) => ({ kind: 'reply', reply: { mood: 'hello', lines } });
const explainTurn = (key, mode = 'simpler') => ({ kind: 'explain', area: owl.topicOf(area(key)), mode });
const chatOf = (turns, patch = {}) => ({ id: 'x', topic: 'weak', createdAt: 0, updatedAt: 0, turns: turns.map((t, i) => ({ ...t, id: `t${i}` })), ...patch });

test('a chat starts with the first question and is named by it; adding to a chat moves it to the top', () => {
  const t0 = 1_000_000;
  const a = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn()], t0, makeId);
  assert.equal(a.state.chats.length, 1);
  const first = a.state.chats[0];
  assert.deepEqual([first.id, first.topic, first.createdAt, first.updatedAt], [a.chatId, 'weak', t0, t0]);
  assert.deepEqual(first.turns.map((t) => t.id), a.ids);
  assert.equal(new Set([a.chatId, ...a.ids]).size, 3, 'every id is its own');
  const b = chats.addTurns(a.state, null, [meTurn('tip'), replyTurn()], t0 + 10, makeId);
  assert.deepEqual(b.state.chats.map((c) => c.topic), ['tip', 'weak']);
  const c = chats.addTurns(b.state, a.chatId, [meTurn('chapters'), replyTurn()], t0 + 20, makeId);
  assert.deepEqual(c.state.chats.map((x) => x.id), [a.chatId, b.chatId]);
  const moved = c.state.chats[0];
  assert.equal(moved.topic, 'weak', 'named by the question it began with');
  assert.deepEqual([moved.createdAt, moved.updatedAt, moved.turns.length], [t0, t0 + 20, 4]);
  assert.equal(a.state.chats[0].turns.length, 2, 'a state is never changed in place');
  // A chat that's gone (deleted): the turns start a new one.
  const d = chats.addTurns(c.state, 'gone', [meTurn('today'), replyTurn()], t0 + 30, makeId);
  assert.equal(d.state.chats.length, 3);
  assert.notEqual(d.chatId, 'gone');
  // An explanation first: the chat has no question to be named by yet, then takes the first one.
  const e = chats.addTurns(chats.EMPTY, null, [{ kind: 'me', text: 'Explain Friction' }, explainTurn('Friction')], t0, makeId);
  assert.equal(e.state.chats[0].topic, null);
  assert.equal(chats.addTurns(e.state, e.chatId, [meTurn('mistakes'), replyTurn()], t0 + 1, makeId).state.chats[0].topic, 'mistakes');
});

test('what is kept is bounded: the newest turns of a long chat, the newest chats, and only as many as fit', () => {
  let s = chats.EMPTY;
  let id = null;
  for (let i = 0; i < 25; i++) ({ state: s, chatId: id } = chats.addTurns(s, id, [meTurn('tip'), replyTurn([`Tip ${i}`])], i, makeId));
  const long = s.chats[0];
  assert.equal(long.turns.length, chats.MAX_TURNS);
  assert.equal(long.turns.at(-1).reply.lines[0], 'Tip 24');
  assert.equal(long.turns[0].kind, 'me', 'questions and their answers go together');
  let many = chats.EMPTY;
  for (let i = 0; i < chats.MAX_CHATS + 3; i++) many = chats.addTurns(many, null, [meTurn('weak'), replyTurn([`Chat ${i}`])], i, makeId).state;
  assert.equal(many.chats.length, chats.MAX_CHATS);
  assert.equal(many.chats[0].turns[1].reply.lines[0], `Chat ${chats.MAX_CHATS + 2}`);
  assert.equal(many.chats.at(-1).turns[1].reply.lines[0], 'Chat 3', 'the oldest went');
  // Three chats of a third of the budget each: the oldest goes.
  const big = 'x'.repeat(Math.floor(chats.BUDGET / 3));
  let full = chats.EMPTY;
  for (let i = 0; i < 4; i++) full = chats.addTurns(full, null, [meTurn('weak'), replyTurn([big])], i, makeId).state;
  assert.equal(full.chats.length, 2);
  assert(chats.encodeChats(full).length <= chats.BUDGET);
  // One chat too big alone: its oldest turns go, and the newest stays.
  let huge = chats.EMPTY;
  let hid = null;
  for (let i = 0; i < 4; i++) ({ state: huge, chatId: hid } = chats.addTurns(huge, hid, [replyTurn([`${big}${i}`])], i, makeId));
  assert.equal(huge.chats.length, 1);
  assert.equal(huge.chats[0].turns.length, 2);
  assert.equal(huge.chats[0].turns.at(-1).reply.lines[0], `${big}3`);
});

test('an explain turn keeps the mode shown and each explanation that came, without moving the chat up the list', () => {
  const t = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn(), { kind: 'me', text: 'Explain Friction' }, explainTurn('Friction')], 5, makeId);
  const other = chats.addTurns(t.state, null, [meTurn('tip'), replyTurn()], 9, makeId);
  const turnId = t.ids[3];
  const find = (state) => state.chats.find((c) => c.id === t.chatId);
  const moded = chats.setMode(other.state, t.chatId, turnId, 'example');
  assert.equal(find(moded).turns[3].mode, 'example');
  assert.equal(find(moded).updatedAt, 5);
  assert.deepEqual(moded.chats.map((c) => c.id), [other.chatId, t.chatId]);
  const one = chats.saveExplanation(moded, t.chatId, turnId, 'example', text('example'));
  assert.deepEqual(find(one).turns[3].saved, { example: text('example') });
  const two = chats.saveExplanation(one, t.chatId, turnId, 'simpler', text('simpler'));
  assert.deepEqual(find(two).turns[3].saved, { example: text('example'), simpler: text('simpler') });
  assert.equal(find(one).turns[3].saved.simpler, undefined, 'a state is never changed in place');
  // Nothing to change: the same state, so nothing is written.
  assert.equal(chats.setMode(two, t.chatId, turnId, 'example'), two);
  assert.equal(chats.setMode(two, 'gone', turnId, 'detailed'), two);
  assert.equal(chats.setMode(two, t.chatId, t.ids[1], 'detailed'), two, 'only an explain turn has a mode');
  assert.equal(chats.saveExplanation(two, t.chatId, 'nope', 'detailed', text('detailed')), two);
});

test('a chat can be deleted, or all of them', () => {
  const a = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn()], 1, makeId);
  const b = chats.addTurns(a.state, null, [meTurn('tip'), replyTurn()], 2, makeId);
  assert.deepEqual(chats.removeChat(b.state, a.chatId).chats.map((c) => c.id), [b.chatId]);
  assert.equal(chats.removeChat(b.state, 'gone'), b.state);
  assert.deepEqual(chats.clearChats(b.state).chats, []);
  assert.equal(chats.clearChats(b.state).tips, b.state.tips, 'study tips still go on in turn');
  assert.equal(chats.clearChats(chats.EMPTY), chats.EMPTY);
});

test('saved chats read back the same; what is damaged, or from another version, is left out', () => {
  const r = chats.addTurns(chats.EMPTY, null, [
    meTurn('weak'),
    { kind: 'reply', reply: owl.owlReply('weak', plan, ctx) },
    { kind: 'me', text: 'Explain Friction' },
    { ...explainTurn('Friction'), saved: { simpler: text('simpler') } },
  ], 7, makeId);
  const chapters = chats.addTurns(r.state, null, [meTurn('chapters'), { kind: 'reply', reply: owl.owlReply('chapters', plan, ctx) }], 8, makeId);
  const state = chats.countTip(chapters.state);
  assert.deepEqual(chats.decodeChats(chats.encodeChats(state)), state);
  for (const bad of [null, '', 'not json', 'null', '[]', '{"v":2,"chats":[],"tips":1}', '{"v":1,"chats":"x"}']) assert.deepEqual(chats.decodeChats(bad), chats.EMPTY, String(bad));
  const mixed = JSON.stringify({
    v: 1,
    tips: -3,
    chats: [
      { id: 'old', topic: 'tip', createdAt: 1, updatedAt: 1, turns: [{ id: 't1', kind: 'me', text: 'Hi' }, { id: 't2', kind: 'reply', reply: { lines: 'no' } }, { id: 't3', kind: 'explain', area: { key: 'k', title: 'K' }, mode: 'loud' }] },
      { id: 'new', topic: 'weak', createdAt: 2, updatedAt: 9, turns: [{ id: 't4', kind: 'reply', reply: { mood: 'hello', lines: ['Hoot.'] } }] },
      { id: 'no turns', topic: null, createdAt: 3, updatedAt: 3, turns: [{ kind: 'me', text: 'no id' }] },
      { id: 'new', topic: 'weak', createdAt: 2, updatedAt: 4, turns: [{ id: 't5', kind: 'me', text: 'an older copy' }] },
      { topic: 'weak', createdAt: 2, updatedAt: 4, turns: [] },
      'junk',
    ],
  });
  const read = chats.decodeChats(mixed);
  assert.deepEqual(read.chats.map((c) => c.id), ['new', 'old']);
  assert.deepEqual(read.chats[0].turns.map((t) => t.id), ['t4'], 'a chat saved twice: the newer copy');
  assert.deepEqual(read.chats[1].turns.map((t) => t.id), ['t1']);
  assert.equal(read.tips, 0);
});

test('chats made before the saved ones were read are kept with them', () => {
  const saved = chats.countTip(chats.countTip(chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn()], 1, makeId).state));
  const early = chats.countTip(chats.addTurns(chats.EMPTY, null, [meTurn('tip'), replyTurn()], 5, makeId).state);
  const merged = chats.mergeChats(early, saved);
  assert.deepEqual(merged.chats.map((c) => c.topic), ['tip', 'weak']);
  assert.equal(merged.tips, 3);
  assert.equal(chats.mergeChats(chats.EMPTY, saved), saved);
});

test('Mr. Owl opens as the student left him when they come back soon; after an hour away, on a new chat', () => {
  const H = chats.RESUME_MS;
  const { state, chatId } = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn()], 1_000, makeId);
  // Closed a minute ago: as they left him (the chat they had open, the new chat they were on, or the list).
  assert.deepEqual(chats.chatToOpen(state, chatId, 2_000, 62_000), { chatId, asLeft: true });
  assert.deepEqual(chats.chatToOpen(state, null, 2_000, 62_000), { chatId: null, asLeft: true });
  assert.deepEqual(chats.chatToOpen(state, 'deleted', 2_000, 62_000), { chatId: null, asLeft: true });
  // Closed an hour ago or more: a new chat, even if they were on the list.
  assert.deepEqual(chats.chatToOpen(state, chatId, 2_000, 2_000 + H), { chatId: null, asLeft: false });
  assert.deepEqual(chats.chatToOpen(state, null, 2_000, 2_000 + H), { chatId: null, asLeft: false });
  // First time since the app started: the newest chat, if they asked something in it within the hour.
  assert.deepEqual(chats.chatToOpen(state, null, null, 1_000 + H - 1), { chatId, asLeft: false });
  assert.deepEqual(chats.chatToOpen(state, null, null, 1_000 + H), { chatId: null, asLeft: false });
  assert.deepEqual(chats.chatToOpen(chats.EMPTY, null, null, 5), { chatId: null, asLeft: false });
});

test('the list: chats under Today, Yesterday, Last 7 days and Earlier, each with when it was used', () => {
  const now = new Date(2026, 11, 25, 15, 0).getTime();
  const at = (days, hour = 10) => new Date(2026, 11, 25 - days, hour, 30).getTime();
  const used = (id, t) => chatOf([meTurn('weak')], { id, createdAt: t, updatedAt: t });
  const list = [used('a', at(0)), used('b', at(1, 23)), used('c', at(3)), used('d', at(6)), used('e', at(7)), used('f', at(40))];
  const sections = chats.chatSections([...list].reverse(), now);
  assert.deepEqual(sections.map((s) => [s.title, s.chats.map((c) => c.id)]), [['Today', ['a']], ['Yesterday', ['b']], ['Last 7 days', ['c', 'd']], ['Earlier', ['e', 'f']]]);
  assert.deepEqual(chats.chatSections([], now), []);
  assert.equal(chats.chatTime(at(1), now), 'Yesterday');
  assert.match(chats.chatTime(at(0), now), /\d:\d\d/, 'today: the time');
  assert.notEqual(chats.chatTime(at(3), now), 'Yesterday');
  assert.doesNotMatch(chats.chatTime(at(40), now), /2026/, 'this year: no year');
  assert.match(chats.chatTime(new Date(2025, 5, 1).getTime(), now), /2025/);
});

test('under a chat in the list: the topics he explained, else his last answer, else the question', () => {
  assert.equal(chats.chatSummary(chatOf([meTurn('weak'), replyTurn(['4 topics need work.', 'Tap Explain.'])])), '4 topics need work.');
  assert.equal(chats.chatSummary(chatOf([meTurn('weak')])), 'What are my weak topics?');
  const explained = (...keys) => chatOf([meTurn('weak'), replyTurn(), ...keys.flatMap((k) => [{ kind: 'me', text: `Explain ${k}` }, explainTurn(k)])]);
  assert.equal(chats.chatSummary(explained('Friction')), 'Explained Friction');
  assert.equal(chats.chatSummary(explained('Friction', 'Projectiles', 'Friction')), 'Explained Friction and Projectiles');
  assert.equal(chats.chatSummary(explained('A', 'B', 'C')), 'Explained A, B and C');
  assert.equal(chats.chatSummary(explained('A', 'B', 'C', 'D', 'E')), 'Explained A, B and 3 more');
});

// ─── Keeping them on the phone ─────────────────────────────────────────────

/** chat-store.ts with the phone's storage and the explanation store replaced, in this realm. */
function loadChatStore(storage, askExplanation = async () => null) {
  const source = readFileSync(new URL('../src/features/mr-owl/chat-store.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const deps = {
    react: { useSyncExternalStore: (_subscribe, read) => read(), useEffect: (effect) => void effect() },
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
    './chats': chats,
    './explanations': { askExplanation },
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (key) => {
    assert(key in deps, `unexpected import ${key}`);
    return deps[key];
  });
  return exports;
}
/** The phone's storage: what's in it, and each write. `failRead`: it can't be read. */
function phone(items = {}, { failRead = false } = {}) {
  const kept = new Map(Object.entries(items));
  const writes = [];
  return {
    kept,
    writes,
    getItem: (key) => (failRead ? Promise.reject(new Error('Storage is locked')) : Promise.resolve(kept.get(key) ?? null)),
    setItem: (key, value) => {
      writes.push(key);
      kept.set(key, value);
      return Promise.resolve();
    },
  };
}

test('chats are read from the phone once, by student, and written back after a change (the latest, once)', async () => {
  const saved = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn(['Saved earlier.'])], 1, makeId).state;
  const storage = phone({ 'mrOwl.chats.s1': chats.encodeChats(saved) });
  const store = loadChatStore(storage);
  assert.equal(store.useChats('s1').ready, false);
  await store.loadChats('s1');
  assert.equal(store.useChats('s1').ready, true);
  assert.deepEqual(store.useChats('s1').chats, saved.chats);
  assert.deepEqual(storage.writes, [], 'reading writes nothing');
  // Another student on this phone has none of them.
  await store.loadChats('s2');
  assert.deepEqual(store.useChats('s2').chats, []);
  const { chatId } = store.addTurns('s1', null, [meTurn('tip'), replyTurn(['A tip.'])]);
  assert.equal(store.useChats('s1').chats[0].id, chatId);
  store.addTurns('s1', chatId, [meTurn('weak'), replyTurn(['More.'])]);
  await store.whenSaved('s1');
  assert.deepEqual(storage.writes, ['mrOwl.chats.s1'], 'two changes at once: one write');
  const back = chats.decodeChats(storage.kept.get('mrOwl.chats.s1'));
  assert.deepEqual(back.chats.map((c) => c.turns.length), [4, 2]);
  // The next launch reads them back.
  const later = loadChatStore(storage);
  await later.loadChats('s1');
  assert.deepEqual(later.useChats('s1').chats, back.chats);
});

test('a chat started before the phone was read is kept with the saved ones; a copy that could not be read is never written over', async () => {
  const saved = chats.addTurns(chats.EMPTY, null, [meTurn('weak'), replyTurn()], 1, makeId).state;
  const storage = phone({ 'mrOwl.chats.s1': chats.encodeChats(saved) });
  const store = loadChatStore(storage);
  store.addTurns('s1', null, [meTurn('tip'), replyTurn()]);
  await store.loadChats('s1');
  await store.whenSaved('s1');
  assert.deepEqual(store.useChats('s1').chats.map((c) => c.topic), ['tip', 'weak']);
  assert.equal(chats.decodeChats(storage.kept.get('mrOwl.chats.s1')).chats.length, 2);
  const locked = phone({ 'mrOwl.chats.s1': 'precious' }, { failRead: true });
  const other = loadChatStore(locked);
  await other.loadChats('s1');
  other.addTurns('s1', null, [meTurn('tip'), replyTurn()]);
  await other.whenSaved('s1');
  assert.equal(other.useChats('s1').chats.length, 1, 'still there while the app runs');
  assert.deepEqual(locked.writes, []);
  assert.equal(locked.kept.get('mrOwl.chats.s1'), 'precious');
});

test('an explanation is kept in its chat once it comes, even with Mr. Owl closed; a failed one, or one for a deleted chat, is not', async () => {
  const asks = [];
  const storage = phone();
  const store = loadChatStore(storage, (owner, cell, mode) => new Promise((resolve) => asks.push({ owner, cell, mode, resolve })));
  await store.loadChats('s1');
  const r = store.addTurns('s1', null, [meTurn('weak'), replyTurn(), { kind: 'me', text: 'Explain Friction' }, explainTurn('Friction')]);
  const turn = () => store.useChats('s1').chats[0]?.turns[3];
  store.explainIn('s1', r.chatId, r.ids[3], 'Friction', 'simpler');
  assert.deepEqual(asks.map((a) => [a.owner, a.cell, a.mode]), [['s1', 'Friction', 'simpler']]);
  asks[0].resolve(text('simpler'));
  await settle();
  assert.deepEqual(turn().saved, { simpler: text('simpler') });
  store.explainIn('s1', r.chatId, r.ids[3], 'Friction', 'example');
  asks[1].resolve(null);
  await settle();
  assert.deepEqual(Object.keys(turn().saved), ['simpler']);
  await store.whenSaved('s1');
  assert.deepEqual(chats.decodeChats(storage.kept.get('mrOwl.chats.s1')).chats[0].turns[3].saved, { simpler: text('simpler') }, 'on the phone too');
  store.explainIn('s1', r.chatId, r.ids[3], 'Friction', 'detailed');
  store.deleteChat('s1', r.chatId);
  asks[2].resolve(text('detailed'));
  await settle();
  assert.deepEqual(store.useChats('s1').chats, []);
  await store.whenSaved('s1');
  assert.deepEqual(chats.decodeChats(storage.kept.get('mrOwl.chats.s1')).chats, []);
});

test('study tips go on in turn across chats and launches; the mode shown and a deleted chat are kept as they are', async () => {
  const storage = phone();
  const store = loadChatStore(storage);
  await store.loadChats('s1');
  assert.deepEqual([store.nextTip('s1'), store.nextTip('s1')], [0, 1]);
  const r = store.addTurns('s1', null, [{ kind: 'me', text: 'Explain Vectors' }, explainTurn('Vectors')]);
  store.setMode('s1', r.chatId, r.ids[1], 'detailed');
  const gone = store.addTurns('s1', null, [meTurn('tip'), replyTurn()]);
  store.deleteChat('s1', gone.chatId);
  await store.whenSaved('s1');
  const later = loadChatStore(storage);
  await later.loadChats('s1');
  assert.equal(later.nextTip('s1'), 2);
  assert.deepEqual(later.useChats('s1').chats.map((c) => c.turns[1].mode), ['detailed']);
  later.deleteAllChats('s1');
  await later.whenSaved('s1');
  assert.deepEqual(chats.decodeChats(storage.kept.get('mrOwl.chats.s1')), { chats: [], tips: 3 });
});

test('the chat Mr. Owl opens on counts from when the student closed him', async () => {
  const store = loadChatStore(phone());
  await store.loadChats('s1');
  const realNow = Date.now;
  let t = 1_000_000;
  Date.now = () => t;
  try {
    const { chatId } = store.addTurns('s1', null, [meTurn('weak'), replyTurn()]);
    t += 3 * chats.RESUME_MS;
    assert.deepEqual(store.chatToOpen('s1', chatId), { chatId: null, asLeft: false }, 'never closed this session, and not used for hours');
    store.noteClosed('s1');
    t += 10 * 60_000;
    assert.deepEqual(store.chatToOpen('s1', chatId), { chatId, asLeft: true });
    t += chats.RESUME_MS;
    assert.deepEqual(store.chatToOpen('s1', chatId), { chatId: null, asLeft: false });
  } finally {
    Date.now = realNow;
  }
});

// ─── Where he lives ────────────────────────────────────────────────────────

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('only students get Mr. Owl, over their tabs; tab screens leave room under their content for him', () => {
  const entry = read('../src/app/index.tsx');
  assert.match(entry, /user\.role === 'student' \? <WithMrOwl>\{tabs\}<\/WithMrOwl> : tabs/);
  const mrOwl = read('../src/features/mr-owl/mr-owl.tsx');
  assert.match(mrOwl, /<FloatingRoomProvider value=\{ROOM\}>\{children\}<\/FloatingRoomProvider>/);
  const kit = read('../src/components/kit.tsx');
  assert.equal(kit.match(/paddingBottom: tabBarHeight \+ 24 \+ floatingRoom/g)?.length, 2, 'both looks of Screen');
  // The study plan loads only once the chat is opened, never on app start.
  assert.match(mrOwl, /api<Companion>\('\/ai-learning\/me\/companion'\), \[version\], \{ enabled: open \}/);
});

test('his header has Your chats, and New chat once a chat has something in it; New chat is under every chat too', () => {
  const mrOwl = read('../src/features/mr-owl/mr-owl.tsx');
  assert.match(mrOwl, /<OwlIconButton icon=\{CHATS\} label=\{count \? `Your chats, \$\{count\}` : 'Your chats'\} onPress=\{showList\} \/>/);
  assert.match(mrOwl, /\{turns\.length \? <OwlIconButton icon=\{COMPOSE\} label="New chat" onPress=\{newChat\} \/> : null\}/);
  assert.match(mrOwl, /<QuickChip label="New chat" icon=\{COMPOSE\} onPress=\{onNewChat\} \/>/);
});
