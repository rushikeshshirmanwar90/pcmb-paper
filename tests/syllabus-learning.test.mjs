// Milestone 3A: Syllabus → topic learning page. Stable node IDs, the learning
// screen's states, and the roadmap rows that open it.
//   node --experimental-strip-types --test tests/syllabus-learning.test.mjs
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {
  BANK_VERSION_PREFIX, findNode, learnHref, nodeId, nodeScope, nodeStandard, nodeTitle, parseNodeId, roadmapNode, schoolStandard, syllabusVersionOf,
} from '../src/features/syllabus/learning-node.ts';
import * as syllabusLabelModule from '../src/features/syllabus/syllabus-label.ts';

const JEE = 'unversioned:JEE';
const NEET = 'unversioned:NEET';
const node = (patch = {}) => ({ version: JEE, subject: 'Physics', standard: '11', chapter: 'Units and Measurement', topic: 'Significant Figures', subtopic: '', ...patch });
const chapter = (standard, name, topics) => ({ standard, chapter: name, marks: null, topics: topics.map(topic => ({ topic, coveredOn: null, answered: 0, accuracy: null, level: 'not-enough' })), coveredTopics: 0, answered: 0, accuracy: null, level: 'not-enough', strong: [], weak: [] });

describe('stable node identity', () => {
  test('the ID is the AI Learning cell: [version, subject, class, chapter, topic, subtopic]', () => {
    assert.equal(nodeId(node()), JSON.stringify([JEE, 'Physics', '11', 'Units and Measurement', 'Significant Figures', '']));
    assert.equal(nodeId(node()), nodeId(node()), 'deterministic');
  });

  test('the version mirrors the server: program, else track, else unknown; never an official exam year', () => {
    assert.equal(syllabusVersionOf({ program: 'JEE', track: 'NEET' }), 'unversioned:JEE');
    assert.equal(syllabusVersionOf({ program: null, track: 'NEET' }), 'unversioned:NEET');
    assert.equal(syllabusVersionOf({}), 'unversioned:unknown');
    assert(syllabusVersionOf({ program: 'JEE' }).startsWith(BANK_VERSION_PREFIX));
    assert(!/2026|2027/.test(syllabusVersionOf({ program: 'NEET' })));
  });

  test('identical display names in different subjects, chapters, classes and exams get different IDs', () => {
    const base = node({ chapter: 'Basic Concepts', topic: 'Introduction' });
    const ids = new Set([
      base,
      { ...base, subject: 'Chemistry' },
      { ...base, chapter: 'Thermodynamics' },
      { ...base, standard: '12' },
      { ...base, version: NEET },
    ].map(nodeId));
    assert.equal(ids.size, 5);
  });

  test('an ID round-trips through its link', () => {
    for (const n of [node(), node({ topic: '' }), node({ chapter: 'Some Basic Concepts & Mole "Concept"', topic: 'Moles / Molarity?' })]) {
      const href = learnHref(n);
      assert(href.startsWith('/syllabus/learn?id='));
      const id = new URLSearchParams(href.split('?')[1]).get('id');
      const parsed = parseNodeId(id);
      assert(parsed.ok);
      assert.equal(nodeId(parsed.node), nodeId(n));
    }
  });

  test('malformed IDs are invalid, never guessed', () => {
    for (const raw of [undefined, null, '', 'Significant Figures', '{broken', '[]', JSON.stringify([JEE, 'Physics', '11', 'Units', 'Topic']),
      JSON.stringify([JEE, 'Physics', 11, 'Units', 'Topic', '']), JSON.stringify([JEE, 'Physics', '11th', 'Units', 'Topic', '']),
      JSON.stringify([JEE, 'Physics', '10', 'Units', 'Topic', '']), JSON.stringify([JEE, 'Physics', '11', '  ', 'Topic', '']),
      JSON.stringify(['', 'Physics', '11', 'Units', 'Topic', '']), JSON.stringify([JEE, 'Physics', '11', 'x'.repeat(2000), 'Topic', '']), ['a']]) {
      assert.deepEqual({ ...parseNodeId(raw) }, { ok: false, reason: 'invalid' }, String(raw).slice(0, 60));
    }
  });

  test('a named subtopic or an official version is unsupported, not resolved to its topic', () => {
    assert.equal(parseNodeId(nodeId(node({ subtopic: 'Rules for rounding off' }))).reason, 'unsupported');
    assert.equal(parseNodeId(nodeId(node({ version: 'jee-main-2027:823ec5afaf30' }))).reason, 'unsupported');
    assert.equal(parseNodeId(nodeId(node({ version: 'neet-ug-2026:39dbf7882811' }))).reason, 'unsupported');
  });

  test('scope: another exam\'s version or a subject outside the program is refused', () => {
    const jee = { version: JEE, subjects: ['Physics', 'Chemistry', 'Mathematics'] };
    assert.equal(nodeScope(node(), jee), 'ok');
    assert.equal(nodeScope(node({ version: NEET }), jee), 'other-version');
    assert.equal(nodeScope(node({ subject: 'Biology' }), jee), 'other-subject');
  });

  test('classes and titles', () => {
    assert.equal(nodeStandard('11th'), '11'); assert.equal(nodeStandard('12'), '12'); assert.equal(nodeStandard('10th'), null);
    assert.equal(schoolStandard('12'), '12th');
    assert.equal(roadmapNode(JEE, 'Physics', { standard: '9th', chapter: 'X' }, 'Y'), null);
    assert.equal(nodeTitle(node({ topic: '' })), 'Units and Measurement');
    assert.equal(nodeTitle(node()), 'Significant Figures');
  });
});

describe('resolving a node in its subject roadmap', () => {
  const chapters = [
    chapter('11th', 'Units and Measurement', ['Errors', 'Introduction', 'Significant Figures']),
    chapter('11th', 'Thermodynamics', ['Introduction', 'Zeroth Law']),
    chapter('12th', 'Units and Measurement', ['Introduction']),
    chapter('12th', 'Semiconductors', ['']),
  ];

  test('the same topic name in two chapters resolves to the named chapter', () => {
    assert.equal(findNode(chapters, node({ topic: 'Introduction' })).chapter, chapters[0]);
    assert.equal(findNode(chapters, node({ chapter: 'Thermodynamics', topic: 'Introduction' })).chapter, chapters[1]);
  });

  test('the same chapter name in both classes resolves by class', () => {
    assert.equal(findNode(chapters, node({ standard: '12', topic: 'Introduction' })).chapter, chapters[2]);
    assert.equal(findNode(chapters, node({ standard: '12', topic: 'Errors' })), null, 'no fallback to the other class');
  });

  test('a whole-chapter unit resolves to its "" topic', () => {
    const found = findNode(chapters, node({ standard: '12', chapter: 'Semiconductors', topic: '' }));
    assert.equal(found.topic.topic, '');
  });

  test('no near matches: case, spacing, substrings and missing units are null', () => {
    for (const patch of [{ topic: 'significant figures' }, { topic: 'Significant' }, { topic: 'Significant Figures ' }, { chapter: 'units and measurement' }, { topic: 'Dimensional Analysis' }, { topic: '' }]) {
      assert.equal(findNode(chapters, node(patch)), null, JSON.stringify(patch));
    }
  });

  test('two chapters that read alike fail closed', () => {
    assert.equal(findNode([...chapters, chapter('11th', 'Units and Measurement', ['Significant Figures'])], node()), null);
  });
});

// ─── Screens, rendered with stand-in components ──────────────────────────────

function load(path, deps) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, URLSearchParams, JSON, require: key => { if (key === '@/features/syllabus/syllabus-label') return syllabusLabelModule; assert(key in deps, key); return deps[key]; } });
  return exports;
}
function flatten(n) {
  if (Array.isArray(n)) return n.flatMap(flatten);
  if (!n || typeof n !== 'object') return [];
  if (typeof n.type === 'function') return flatten(n.type(n.props));
  return [n, ...flatten(n.props.children)];
}
const text = nodes => JSON.stringify(nodes.map(n => [n.props.children, n.props.title, n.props.text, n.props.label, n.props.message]));
// Only the strings a student actually sees (text() also serializes unrendered child elements and their props).
const visible = nodes => nodes.flatMap(n => [n.props.title, n.props.text, n.props.label, n.props.message, ...[n.props.children].flat(Infinity)]).filter(v => typeof v === 'string' || typeof v === 'number').join(' | ');
const learningNode = load('../src/features/syllabus/learning-node.ts', {});
const school = load('../src/constants/school.ts', {});
const navigation = load('../src/features/ai-learning/navigation.ts', {});
const practicePlace = load('../src/screens/student/practice/practice-place.ts', {});
const learningMaterial = load('../src/features/syllabus/learning-material.ts', {});
// What GET /student/syllabus-unit says when no mapping has been imported: no sections, no counts.
const notImported = { identity: { status: 'ok' }, textbook: { status: 'not-imported', mapping: null, chapters: [], sections: [], explainable: false }, questions: { status: 'none', counts: null } };
const React = { Fragment: 'Fragment', createElement: (type, props, ...children) => ({ type, props: { ...props, children } }), useEffect: () => {}, useRef: current => ({ current }) };
const questLinks = load('../src/features/quest-ai/links.ts', {});
const kit = Object.fromEntries(['Badge', 'Button', 'Card', 'Chips', 'DetailSheet', 'EmptyView', 'ErrorView', 'Icon', 'ListRow', 'Muted', 'ProgressBar', 'Screen', 'SectionTitle', 'StatGrid', 'StatTile'].map(k => [k, k]));
const levels = { LEVEL_LABEL: { strong: 'Strong', average: 'Getting there', weak: 'Weak' }, LEVEL_TONE: { strong: 'success', average: 'warning', weak: 'danger' } };

function screenHarness({ id, user = { program: 'JEE', track: 'JEE' }, chapters, loadState, companion, canGoBack = true, unit = notImported, unitState, explanation = null } = {}) {
  const pushed = [], replaced = [], tabs = [], backs = [], requested = [], retries = [], unitRequests = [], asked = [], explained = [];
  const roadmap = chapters ?? [chapter('11th', 'Units and Measurement', ['Introduction', 'Significant Figures']), chapter('11th', 'Thermodynamics', ['Introduction'])];
  const router = { push: r => pushed.push(r), replace: r => replaced.push(r), back: () => backs.push(1), canGoBack: () => canGoBack };
  const plan = companion === undefined ? { exam: 'JEE', areas: [] } : companion;
  const screen = load('../src/features/syllabus/subtopic-learning-screen.tsx', {
    react: React,
    'react-native': { StyleSheet: { create: x => x }, View: 'View' },
    'expo-router': { router, useLocalSearchParams: () => ({ id }) },
    '@/components/app-text': { Text: 'Text' },
    '@/components/kit': { ...kit, usePalette: () => ({}), useLoad: (load, deps, opts) => (opts?.cacheKey?.startsWith('syllabus-unit:') ? unitState : undefined) ?? loadState ?? { data: load(), loading: false, error: null, refresh() {}, reload() {}, refreshing: false } },
    '@/components/math-text': { MathText: 'MathText' },
    '@/components/states': { SkeletonCard: 'SkeletonCard' },
    '@/components/stack-screen': { StackScreen: 'StackScreen' },
    '@/screens/student/practice/practice-place': practicePlace,
    '@/constants/school': school,
    '@/context/auth-context': { useSignedInUser: () => user },
    '@/context/data-version': { useDataVersion: () => 0 },
    '@/context/tab-context': { useTabNavigation: () => ({ goToTab: t => tabs.push(t) }) },
    '@/features/ai-learning/navigation': navigation,
    '@/features/ai-learning/state': { useCompanion: () => (plan instanceof Error ? { data: null, error: plan.message, retry: () => retries.push(1) } : { data: plan, retry() {} }) },
    '@/features/ai-learning/use-explanation': { useExplanation: cell => { explained.push(cell); return { state: explanation, ask: mode => asked.push(mode) }; }, waitingText: () => 'Being prepared.' },
    '@/features/quest-ai/api': { testIdFrom: questLinks.testIdFrom, questApi: { testInsights: () => ({ topics: [] }) } },
    '@/features/quest-ai/feedback-row': { FeedbackRow: 'FeedbackRow' },
    '@/features/quest-ai/mistake-card': { MistakeCard: 'MistakeCard' },
    '@/features/ai-learning/explanation-view': { ExplanationView: 'ExplanationView', ExplanationNotice: 'ExplanationNotice', Disclosure: 'Disclosure' },
    '@/services/school-api': { dayLabel: iso => `on ${iso}` },
    '@/services/student-api': { ...levels, studentApi: { roadmap: subject => { requested.push(subject); return { chapters: roadmap }; }, syllabusUnit: unitId => { unitRequests.push(unitId); return unit; } } },
    '@/design/type': { face: {} },
    './learning-node': learningNode,
    './learning-material': learningMaterial,
  });
  const nodes = flatten({ type: screen.SubtopicLearningScreen, props: {} });
  return { nodes, pushed, replaced, tabs, backs, requested, retries, unitRequests, asked, explained, button: label => nodes.find(n => n.type === 'Button' && n.props.label === label) };
}
const idOf = patch => nodeId(node(patch));

const sectionOf = (number, name, status = 'verified', pages = { start: 12, end: 14 }, indexed = true) => ({
  status, book: { codes: ['keph1'], title: 'NCERT Class 11 Physics', class: '11', subject: 'Physics', part: 1 }, chapter: { number: 3, name: 'Motion in a Plane', code: 'keph103' }, section: { number, name }, pages, indexed,
});
const tally = (total, MCQ, Numerical, Easy = 0, Medium = 0, Hard = 0) => ({ total, byType: { MCQ, Numerical }, byDifficulty: { Easy, Medium, Hard } });
const chapterRef = { status: 'verified', book: sectionOf('3.9', 'x').book, chapter: sectionOf('3.9', 'x').chapter };
const verifiedUnit = {
  identity: { status: 'ok' },
  textbook: { status: 'available', mapping: { status: 'verified', reason: 'section-name-equal' }, chapters: [chapterRef], sections: [sectionOf('3.9', 'Projectile Motion')], explainable: true },
  questions: { status: 'available', counts: { pyqs: tally(2, 1, 1, 1, 0, 1), others: tally(3, 3, 0, 0, 3, 0), all: tally(5, 4, 1, 1, 3, 1) } },
};
const withTextbook = patch => ({ ...verifiedUnit, textbook: { ...verifiedUnit.textbook, ...patch } });

describe('the learning screen', () => {
  test('a valid ID opens its own page: the topic, then Learn, Test yourself and Your progress', () => {
    const h = screenHarness({ id: idOf() });
    const shown = text(h.nodes);
    assert.deepEqual([...h.requested], ['Physics'], 'loads only the node\'s subject');
    for (const s of ['Significant Figures', 'Units and Measurement', 'Learn', 'Test yourself', 'Your progress', 'Not covered in class yet', 'No answers recorded for this topic yet']) assert(shown.includes(s), s);
    assert.equal(h.nodes.find(n => n.type === 'StackScreen').props.title, 'Physics');
    const sections = h.nodes.filter(n => n.type === 'SectionTitle').map(n => n.props.title);
    assert.deepEqual(sections, ['Learn', 'Test yourself', 'Your progress'], 'learn first, then test, then progress');
  });

  test('no placeholder overview, no internal mapping words, and no detour to a separate AI Learning screen', () => {
    for (const unit of [verifiedUnit, notImported, withTextbook({ status: 'partial', explainable: false })]) {
      const h = screenHarness({ id: idOf(), unit, companion: { exam: 'JEE', areas: [{ key: idOf() }] } });
      const shown = visible(h.nodes);
      for (const s of ['Overview', 'Verified', 'verified', 'Mapping', 'mapped', 'Ambiguous', 'indexed', 'Open in AI Learning']) assert(!shown.includes(s), s);
      for (const n of h.nodes.filter(n => n.type === 'Button')) n.props.onPress();
      assert(!h.pushed.some(r => String(typeof r === 'object' ? r.pathname : r).startsWith('/ai-learning')));
    }
  });

  test('nothing is invented: no explanation, counts or progress beyond stored data', () => {
    const h = screenHarness({ id: idOf() });
    assert(!h.nodes.some(n => n.type === 'ExplanationView' || n.type === 'MathText'), 'no explanation until asked');
    assert(!/\d+ questions|\d+%/.test(text(h.nodes)));
  });

  test('stored coverage and accuracy for the exact unit are shown (not another chapter\'s)', () => {
    const chapters = [chapter('11th', 'Units and Measurement', ['Introduction']), chapter('11th', 'Thermodynamics', ['Introduction'])];
    Object.assign(chapters[1].topics[0], { coveredOn: '2026-11-02', answered: 8, accuracy: 75, level: 'average' });
    const thermo = text(screenHarness({ id: idOf({ chapter: 'Thermodynamics', topic: 'Introduction' }), chapters }).nodes);
    assert(thermo.includes('Covered in class on 2026-11-02')); assert(thermo.includes('75% right in 8 answers')); assert(thermo.includes('Getting there'));
    const units = text(screenHarness({ id: idOf({ topic: 'Introduction' }), chapters }).nodes);
    assert(units.includes('Not covered in class yet')); assert(!units.includes('75%'));
  });

  test('a duplicate topic name in another subject loads that subject\'s syllabus', () => {
    const h = screenHarness({ id: idOf({ subject: 'Chemistry', chapter: 'Thermodynamics', topic: 'Introduction' }) });
    assert.deepEqual([...h.requested], ['Chemistry']);
  });

  test('another exam\'s ID never opens in this student\'s syllabus', () => {
    const h = screenHarness({ id: idOf({ version: NEET }) });
    assert.deepEqual([...h.requested], [], 'no request for a foreign syllabus');
    assert(text(h.nodes).includes('Not in your syllabus'));
    const neet = screenHarness({ id: idOf({ version: NEET, subject: 'Biology' }), user: { program: 'NEET', track: 'NEET' }, chapters: [chapter('11th', 'Units and Measurement', ['Significant Figures'])] });
    assert(text(neet.nodes).includes('Biology'));
    assert(!text(screenHarness({ id: idOf({ subject: 'Biology' }) }).nodes).includes('Test yourself'), 'Biology is outside JEE');
  });

  test('invalid, unsupported and stale IDs show their own state', () => {
    assert(text(screenHarness({ id: undefined }).nodes).includes("This link doesn't open a topic"));
    assert(text(screenHarness({ id: 'Significant Figures' }).nodes).includes("This link doesn't open a topic"));
    assert(text(screenHarness({ id: idOf({ subtopic: 'Rounding off' }) }).nodes).includes("This topic can't be opened yet"));
    assert(text(screenHarness({ id: idOf({ topic: 'Renamed topic' }) }).nodes).includes('Topic not found'));
  });

  test('loading and API errors', () => {
    assert(screenHarness({ id: idOf(), loadState: { data: null, loading: true, error: null } }).nodes.some(n => n.type === 'SkeletonCard'));
    const reloads = [];
    const failed = screenHarness({ id: idOf(), loadState: { data: null, loading: false, error: 'Network down', reload: () => reloads.push(1) } });
    const error = failed.nodes.find(n => n.type === 'ErrorView');
    assert.equal(error.props.message, 'Network down');
    error.props.onRetry();
    assert.equal(reloads.length, 1);
  });

  test('back returns to the Syllabus; a deep link with no history lands on the Syllabus tab', () => {
    const pushedIn = screenHarness({ id: idOf() });
    pushedIn.nodes.find(n => n.type === 'StackScreen').props.onBack();
    assert.equal(pushedIn.backs.length, 1);
    const deep = screenHarness({ id: idOf(), canGoBack: false });
    deep.nodes.find(n => n.type === 'StackScreen').props.onBack();
    assert.deepEqual([...deep.replaced], ['/']); assert.deepEqual([...deep.tabs], ['syllabus']);
    const invalid = screenHarness({ id: 'x', canGoBack: false });
    invalid.nodes.find(n => n.type === 'EmptyView').props.action.props.onPress();
    assert.deepEqual([...invalid.tabs], ['syllabus']);
  });

  test('AI Learning\'s level is shown only for the exact unit, and the page never depends on it', () => {
    const id = idOf();
    const understanding = { name: 'Developing', hint: 'Try a few harder questions.' };
    const known = text(screenHarness({ id, unit: verifiedUnit, companion: { exam: 'JEE', areas: [{ key: id, understanding }] } }).nodes);
    assert(known.includes('Your level: Developing. Try a few harder questions.'));
    assert(known.includes('Explained at your Developing level'));
    const other = text(screenHarness({ id, unit: verifiedUnit, companion: { exam: 'JEE', areas: [{ key: idOf({ standard: '12' }), understanding }] } }).nodes);
    assert(!other.includes('Developing'), 'no name or cross-class match');
    const down = screenHarness({ id, unit: verifiedUnit, companion: new Error('down') });
    assert(down.button('Explain this topic'), 'explanations do not wait for the study plan');
    assert(text(down.nodes).includes('Test yourself'));
  });
});

describe('the Syllabus roadmap', () => {
  function roadmapHarness({ user = { program: 'JEE', track: 'JEE' }, openKey = '11th|Units and Measurement' } = {}) {
    const pushed = [];
    const data = {
      subject: 'Physics', standard: '11th', hasBatch: true,
      summary: { totalMarks: 0, coveredPercent: 50, coveredTopics: 1, totalTopics: 3, strongTopics: 1, weakTopics: 0 },
      chapters: [chapter('11th', 'Units and Measurement', ['Introduction', 'Significant Figures']), chapter('12th', 'Semiconductors', [''])],
    };
    data.chapters[0].topics[1] = { topic: 'Significant Figures', coveredOn: '2026-11-01', answered: 4, accuracy: 100, level: 'strong' };
    const screen = load('../src/screens/student/student-roadmap.tsx', {
      react: { ...React, useState: v => [v === null ? openKey : v, () => {}] },
      'react-native': { Pressable: 'Pressable', StyleSheet: { create: x => x }, useWindowDimensions: () => ({ fontScale: 1 }), View: 'View' },
      'expo-router': { router: { push: r => pushed.push(r) } },
      '@/components/app-text': { Text: 'Text' },
      '@/components/kit': { ...kit, usePalette: () => ({}), useLoad: load => ({ data: load(), loading: false, error: null, refresh() {}, reload() {} }) },
      '@/components/states': { SkeletonCard: 'SkeletonCard', StaleNotice: 'StaleNotice' },
      '@/constants/school': school,
      '@/context/auth-context': { useSignedInUser: () => user },
      '@/context/data-version': { useTabDataVersion: () => 0 },
      '@/features/syllabus/learning-node': learningNode,
      '@/services/school-api': { dayLabel: iso => `on ${iso}` },
      '@/services/student-api': { ...levels, studentApi: { roadmap: () => data, overview: () => ({ batch: null, recent: [] }) } },
      '@/design/type': { face: {} },
      '@/design/owl-tips': { owlTips: () => [] },
      '@/design/owl-tokens': { OwlMood: { syllabus: 'syllabus' } },
      '@/design/tokens': { Neo: { border: { width: 2 }, hit: 44 } },
    });
    return { nodes: flatten({ type: screen.StudentRoadmapScreen, props: {} }), pushed, data };
  }
  const opened = h => learningNode.parseNodeId(new URLSearchParams(h.pushed.at(-1).split('?')[1]).get('id'));

  test('existing roadmap content is unchanged: stats, chapters, coverage text, levels', () => {
    const shown = text(roadmapHarness().nodes);
    for (const s of ['Covered', 'Strong topics', 'To work on', 'Units and Measurement', 'Semiconductors', 'Covered 0 of 2 topics', 'Strong']) assert(shown.includes(s), s);
    assert(!roadmapHarness().nodes.some(n => n.type === 'Button' && n.props.label === 'Learn'), 'the old inline Learn button is folded into the row');
  });

  test('each topic row is one touch target that opens its page by stable ID', () => {
    const h = roadmapHarness();
    const rows = h.nodes.filter(n => n.type === 'Pressable' && n.props.accessibilityHint === "Opens this topic's learning page");
    assert.deepEqual(rows.map(r => r.props.accessibilityLabel), ['Introduction, Not covered yet', 'Significant Figures, Covered on 2026-11-01 · 100% right in 4 answers']);
    rows[1].props.onPress();
    const parsed = opened(h);
    assert(parsed.ok);
    assert.deepEqual({ ...parsed.node }, { version: 'unversioned:JEE', subject: 'Physics', standard: '11', chapter: 'Units and Measurement', topic: 'Significant Figures', subtopic: '' });
  });

  test('a chapter without named topics opens as a whole-chapter unit', () => {
    const h = roadmapHarness({ openKey: '12th|Semiconductors' });
    h.nodes.find(n => n.type === 'Pressable' && n.props.accessibilityLabel?.startsWith('Whole chapter,')).props.onPress();
    assert.deepEqual({ ...opened(h).node }, { version: 'unversioned:JEE', subject: 'Physics', standard: '12', chapter: 'Semiconductors', topic: '', subtopic: '' });
  });

  test('the version comes from the signed-in student\'s program', () => {
    const h = roadmapHarness({ user: { program: 'NEET', track: 'NEET' } });
    h.nodes.find(n => n.type === 'Pressable' && n.props.accessibilityLabel?.startsWith('Introduction,')).props.onPress();
    assert.equal(opened(h).node.version, 'unversioned:NEET');
  });
});

describe('learning and testing the topic', () => {
  test('the unit is requested by its own node ID only', () => {
    const h = screenHarness({ id: idOf() });
    assert.deepEqual([...h.unitRequests], [idOf()]);
    assert.deepEqual([...screenHarness({ id: idOf({ version: NEET }) }).unitRequests], [], 'another exam\'s ID makes no request');
  });

  test('a groundable topic is explained right here, for this exact unit, on request', () => {
    const id = idOf();
    const h = screenHarness({ id, unit: verifiedUnit });
    assert.deepEqual([...h.explained], [id], 'explanations are for the exact node ID');
    assert(text(h.nodes).includes('Understand it with AI'));
    assert(!h.nodes.some(n => n.type === 'ExplanationView'), 'nothing is generated until asked');
    h.button('Explain this topic').props.onPress();
    assert.deepEqual([...h.asked], ['simpler']);
  });

  test('after the first explanation the student switches style: simpler, an example or more detail', () => {
    const result = { text: 'Vectors add tip to tail.', notice: 'Generated from your NCERT textbook. Check with your teacher.' };
    const h = screenHarness({ id: idOf(), unit: verifiedUnit, explanation: { mode: 'example', busy: false, result } });
    const chips = h.nodes.find(n => n.type === 'Chips');
    assert.deepEqual([...chips.props.choices], ['simpler', 'example', 'detailed']);
    assert.equal(chips.props.selected, 'example');
    assert.deepEqual({ ...chips.props.labels }, { simpler: 'Explain simply', example: 'Show an example', detailed: 'Go deeper' });
    assert(!h.button('Explain this topic'));
    // Laid out in headed sections by ExplanationView (see explanation-view.tsx).
    assert.equal(h.nodes.find(n => n.type === 'ExplanationView').props.explanation, result);
    // The notice is one small line that opens on tap (ExplanationNotice), not text in the way.
    assert.equal(h.nodes.find(n => n.type === 'ExplanationNotice').props.explanation, result);
    chips.props.onChange('detailed');
    assert.deepEqual([...h.asked], ['detailed']);
  });

  test('while writing, and after a failure', () => {
    const busy = screenHarness({ id: idOf(), unit: verifiedUnit, explanation: { mode: 'simpler', busy: true } });
    assert(text(busy.nodes).includes('Writing your explanation'));
    assert(busy.nodes.some(n => n.type === 'SkeletonCard' && n.props.label === 'your explanation'));
    const failed = screenHarness({ id: idOf(), unit: verifiedUnit, explanation: { mode: 'example', busy: false, error: 'Study explanations are not available right now.' } });
    assert(text(failed.nodes).includes('Study explanations are not available right now.'));
    failed.button('Try again').props.onPress();
    assert.deepEqual([...failed.asked], ['example']);
  });

  test('where to read it: the confirmed NCERT section with pages', () => {
    const shown = text(screenHarness({ id: idOf(), unit: verifiedUnit }).nodes);
    for (const s of ['Read it in your textbook', 'NCERT Class 11 Physics · Chapter 3: Motion in a Plane', '3.9 Projectile Motion · pages 12–14']) assert(shown.includes(s), s);
  });

  test('every topic can be explained; without a confirmed section the card says, before asking, that it is a general explanation', () => {
    const grounded = text(screenHarness({ id: idOf(), unit: verifiedUnit }).nodes);
    assert(grounded.includes('from your NCERT textbook') && !grounded.includes('general explanation'));
    const others = [
      withTextbook({ status: 'partial', sections: [sectionOf('3.2', 'Scalars and Vectors', 'candidate', null)], explainable: false }),
      withTextbook({ status: 'not-indexed', sections: [sectionOf('3.10', 'Uniform Circular Motion', 'verified', null, false)], explainable: false }),
      withTextbook({ status: 'ambiguous', chapters: [], sections: [], explainable: false }),
      withTextbook({ status: 'unmapped', chapters: [], sections: [], explainable: false }),
      notImported,
    ];
    for (const unit of others) {
      const h = screenHarness({ id: idOf(), unit });
      h.button('Explain this topic').props.onPress();
      assert.deepEqual([...h.asked], ['simpler'], unit.textbook.status);
      const shown = text(h.nodes);
      assert(shown.includes("isn't linked to a textbook section yet, so this is a general explanation"), unit.textbook.status);
      assert(!shown.includes('from your NCERT textbook'), unit.textbook.status);
    }
  });

  test('the textbook is pointed to only where it is confirmed', () => {
    const partial = text(screenHarness({ id: idOf(), unit: withTextbook({ status: 'partial', sections: [sectionOf('3.2', 'Scalars and Vectors', 'candidate', null)], explainable: false }) }).nodes);
    assert(partial.includes('Find it in your textbook') && partial.includes('Chapter 3: Motion in a Plane'));
    assert(!partial.includes('3.2 Scalars and Vectors'), 'an unconfirmed section is never shown');
    const notIndexed = text(screenHarness({ id: idOf(), unit: withTextbook({ status: 'not-indexed', sections: [sectionOf('3.10', 'Uniform Circular Motion', 'verified', null, false)], explainable: false }) }).nodes);
    assert(notIndexed.includes('3.10 Uniform Circular Motion'));
    for (const unit of [withTextbook({ status: 'ambiguous', chapters: [], sections: [], explainable: false }), withTextbook({ status: 'unmapped', chapters: [], sections: [], explainable: false }), notImported]) {
      const shown = text(screenHarness({ id: idOf(), unit }).nodes);
      assert(!shown.includes('Chapter 3') && !shown.includes('Projectile Motion') && !shown.includes('Read it in your textbook') && !shown.includes('Find it in your textbook'));
    }
  });

  test('outside the JEE and NEET syllabuses there is nothing to explain', () => {
    const h = screenHarness({ id: idOf(), unit: { identity: { status: 'unsupported-version' } } });
    assert(!h.button('Explain this topic'));
    assert(text(h.nodes).includes('Start with your textbook and class notes.'));
  });

  test('test yourself: a self assessment on exactly this unit, and past-paper practice', () => {
    const h = screenHarness({ id: idOf(), unit: verifiedUnit });
    assert(text(h.nodes).includes('5 questions on this topic · 2 from past papers'));
    h.button('Take a self assessment').props.onPress();
    const query = new URLSearchParams(h.pushed[0].split('?')[1]);
    assert.equal(query.get('new'), 'Physics');
    assert.equal(query.get('topics'), JSON.stringify([['11th', 'Units and Measurement', 'Significant Figures']]));
    h.button('Practise past-paper questions').props.onPress();
    assert.equal(h.pushed[1], '/practice/session?subject=Physics&standard=11th&chapter=Units+and+Measurement&topic=Significant+Figures&mode=continue');
    const noPyqs = screenHarness({ id: idOf(), unit: { ...verifiedUnit, questions: { status: 'available', counts: { ...verifiedUnit.questions.counts, pyqs: tally(0, 0, 0) } } } });
    assert(!noPyqs.button('Practise past-paper questions'), 'no past-paper runner without PYQs');
    assert(noPyqs.button('Take a self assessment'));
    assert(text(noPyqs.nodes).includes('"5 questions on this topic"'));
  });

  test('no questions, no bank and ambiguous questions say so, with nothing to start', () => {
    const cases = [
      ['There are no practice questions for this topic yet.', { status: 'none', counts: null }],
      ['There are no practice questions for this topic yet.', { status: 'ambiguous', counts: null }],
      ['available for JEE and NEET', { status: 'no-bank', counts: null }],
    ];
    for (const [message, questions] of cases) {
      const h = screenHarness({ id: idOf(), unit: { ...verifiedUnit, questions } });
      assert(text(h.nodes).includes(message), message);
      assert(!h.button('Take a self assessment') && !h.button('Practise past-paper questions'));
      assert(!/\d+ questions/.test(text(h.nodes)));
    }
  });

  test('the unit answer loads and fails on its own; the page still works', () => {
    assert(screenHarness({ id: idOf(), unitState: { data: null, loading: true, error: null } }).nodes.some(n => n.type === 'SkeletonCard' && n.props.label === 'study help'));
    const reloads = [];
    const failed = screenHarness({ id: idOf(), unitState: { data: null, loading: false, error: 'down', reload: () => reloads.push(1) } });
    const shown = text(failed.nodes);
    assert(shown.includes("Couldn't load study help.") && shown.includes("Couldn't load practice questions."));
    assert(shown.includes('Your progress') && shown.includes('Significant Figures'));
    failed.nodes.find(n => n.type === 'Button' && n.props.label === 'Retry').props.onPress();
    assert.equal(reloads.length, 1);
  });
});

describe('learning material view', () => {
  const { readingPointer, questionLine } = learningMaterial;
  const ch = (number, name) => ({ status: 'verified', book: sectionOf('1', 'x').book, chapter: { number, name, code: `c${number}` } });
  test('only confirmed sections are named; a partial mapping names its chapter at most', () => {
    const mixed = withTextbook({ sections: [sectionOf('3.9', 'Projectile Motion'), sectionOf('3.2', 'Scalars and Vectors', 'candidate')] });
    assert.equal(readingPointer(mixed).book, 'NCERT Class 11 Physics · Chapter 3: Motion in a Plane');
    assert.deepEqual([...readingPointer(mixed).sections], ['3.9 Projectile Motion · pages 12–14']);
    assert.deepEqual([...readingPointer({ ...mixed, textbook: { ...mixed.textbook, status: 'partial' } }).sections], []);
    assert.equal(readingPointer(withTextbook({ status: 'partial', chapters: [], sections: [] })), null);
    for (const status of ['ambiguous', 'unmapped', 'not-imported']) assert.equal(readingPointer(withTextbook({ status })), null, status);
    assert.equal(readingPointer({ identity: { status: 'unsupported-version' } }), null);
  });
  test('sections from two chapters are not merged under one book line', () => {
    const two = withTextbook({ chapters: [ch(3, 'Motion in a Plane'), ch(4, 'Laws of Motion')], sections: [sectionOf('3.9', 'Projectile Motion'), { ...sectionOf('4.2', 'Inertia'), chapter: { number: 4, name: 'Laws of Motion', code: 'c4' } }] });
    assert.equal(readingPointer(two), null);
  });
  test('lines are built only from what exists', () => {
    assert.deepEqual([...readingPointer(withTextbook({ sections: [sectionOf('3.9', 'Projectile Motion', 'verified', { start: 4, end: 4 })] })).sections], ['3.9 Projectile Motion · page 4']);
    assert.deepEqual([...readingPointer(withTextbook({ sections: [sectionOf('3.9', 'Projectile Motion', 'verified', null)] })).sections], ['3.9 Projectile Motion']);
    assert.equal(questionLine(1, 0), '1 question on this topic');
    assert.equal(questionLine(12, 3), '12 questions on this topic · 3 from past papers');
  });
});
