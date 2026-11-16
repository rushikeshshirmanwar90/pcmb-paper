import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, deps) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, URLSearchParams, require: key => { assert(key in deps, key); return deps[key]; } });
  return exports;
}
const navigation = load('../src/features/ai-learning/navigation.ts', {});
const place = load('../src/screens/student/practice/practice-place.ts', {});
test('resume is isolated by student, exam, class and demo status; stale cells cannot open a topic', () => {
  const s = { studentId: 'one', examVersion: 'jee', standard: '12', synthetic: true };
  for (const patch of [{ studentId: 'two' }, { examVersion: 'neet' }, { standard: '11' }, { synthetic: false }]) assert.notEqual(navigation.resumeKey(s), navigation.resumeKey({ ...s, ...patch }));
  assert.equal(navigation.validResume('{broken'), null);
  assert.equal(navigation.validResume('{"cell":"a"}'), 'a');
  assert.equal(navigation.resolveArea([{ key: 'a' }], 'foreign'), undefined);
  assert.equal(navigation.resolveArea([{ key: 'a' }], ['a']), undefined);
});
function harness({ demo = false, starting = false, available = true, cell = 'exact', error, ready = true, explanationState } = {}) {
  const pushed = [];
  const area = { key: 'exact', subject: 'Physics', title: 'Dimensions', topic: 'Dimensional Analysis', chapter: 'Units & Measurements', standard: '11', priority: starting ? 'Needs assessment' : 'Focus first', reason: 'You missed questions more than once.', next: 'Review the concept and practise.', hasMistakes: true };
  const plan = { student: { studentId: 'one', synthetic: demo, standard: '11', examVersion: 'jee' }, exam: 'JEE', starting, priorities: [area], areas: [area], subjects: [{ subject: 'Physics', strengths: [], attention: ['Dimensions'] }], message: 'One step today.', trend: 'More history will help.', roadmap: [], recent: [] };
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }), useState: value => [value === null && explanationState ? explanationState : value, () => {}], useEffect: () => {}, useRef: value => ({ current: value }) };
  const router = { push: route => pushed.push(route), replace: route => pushed.push(route), canGoBack: () => true, back() {} };
  const state = { useStudent: () => ({ studentId: 'one', demo }), useCompanion: () => ({ data: error ? undefined : plan, error, retry() {} }), useResume: () => ({ cell: null, remember() {} }),
    useLab: path => path.endsWith('/diagnostic') ? { data: { mode: 'personal', subjects: [{ subject: 'Physics', ready }, { subject: 'Chemistry', ready: false }] }, retry() {} } : ({ data: { area, mode: demo ? 'demo' : 'personal', available, assessmentAvailable: available, place: available ? { subject: 'Physics', standard: '11th', chapter: area.chapter, topic: area.topic } : null, note: 'Availability checked', questions: [] }, retry() {} }) };
  const shared = { react: React, 'react-native': { View: 'View', StyleSheet: { create: x => x } }, 'expo-router': { router, useLocalSearchParams: () => ({ cell }) }, '@/components/kit': { Card: 'Card', Button: 'Button', Icon: 'Icon', usePalette: () => ({}) } };
  const ui = load('../src/features/ai-learning/ui.tsx', { ...shared, '@/components/app-text': { Text: 'Text' }, '@/components/stack-screen': { StackScreen: 'Page' }, './state': state });
  const screens = load('../src/features/ai-learning/screens.tsx', { ...shared, '@/components/math-text': { MathText: 'MathText' }, '@/screens/student/practice/practice-links': place, './sandbox-practice': { SandboxPractice: 'SandboxPractice' }, './state': state, './api': { labExplain: async (id, cell, mode) => ({ mode, text: 'Generated help', notice: 'AI-generated study help. Not verified textbook material.', generated: true }) }, './navigation': navigation, './ui': ui });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (!node || typeof node !== 'object') return [];
    if (typeof node.type === 'function') return flatten(node.type(node.props));
    return [node, ...flatten(node.props.children)];
  }
  return { render: name => flatten(screens[name]()), pushed, area };
}
test('home offers the recommendation before analytics and Start Learning carries the exact cell', () => {
  const h = harness(), nodes = h.render('HomeScreen');
  const buttons = nodes.filter(n => n.type === 'Button');
  assert.equal(buttons[0].props.label, 'Start Learning');
  buttons[0].props.onPress();
  assert.equal(h.pushed[0].pathname, '/ai-learning/topic'); assert.equal(h.pushed[0].params.cell, 'exact');
});
test('personal topic practice and assessment buttons reuse existing routes with exact parameters', () => {
  const h = harness(), nodes = h.render('TopicScreen');
  nodes.find(n => n.type === 'Button' && n.props.label === 'Practice Questions').props.onPress();
  const params = Object.fromEntries(new URLSearchParams(h.pushed[0].split('?')[1]));
  assert.equal(params.chapter, h.area.chapter); assert.equal(params.topic, h.area.topic); assert.equal(params.standard, '11th');
  assert.equal(params.learningCell, h.area.key, 'the server resolves difficulty from the authenticated learning cell');
  nodes.find(n => n.type === 'Button' && n.props.label === 'Check Understanding').props.onPress();
  const assessment = place.assessmentFromParams(Object.fromEntries(new URLSearchParams(h.pushed[1].split('?')[1])));
  assert.equal(assessment.kind, 'build'); assert.equal(assessment.preset[0].topic, h.area.topic);
});
test('missing questions and stale navigation never display a broken practice action', () => {
  const h = harness({ available: false }), buttons = h.render('TopicScreen').filter(n => n.type === 'Button');
  assert(!buttons.some(n => n.props.label === 'Practice Questions'));
  buttons.find(n => n.props.label === 'Choose an assessment topic').props.onPress();
  assert.equal(h.pushed[0], '/practice/assessment?new=Physics');
  assert(!harness({ cell: 'foreign' }).render('TopicScreen').some(n => n.props.label === 'Practice Questions'));
});
test('new students have a functioning diagnostic action and demos stay in preview routes', () => {
  const real = harness({ starting: true });
  real.render('HomeScreen').find(n => n.props.label === 'Take a Quick Assessment').props.onPress();
  assert.equal(real.pushed[0], '/practice/assessment?new=Physics');
  const demo = harness({ starting: true, demo: true });
  demo.render('HomeScreen').find(n => n.props.label === 'Preview a Quick Assessment').props.onPress();
  assert.equal(demo.pushed[0].pathname, '/ai-learning/practice');
});
test('an API error renders retry instead of invented recommendations', () => {
  const nodes = harness({ error: 'Connection unavailable' }).render('HomeScreen');
  assert(nodes.some(n => n.props.label === 'Retry'));
  assert(!nodes.some(n => n.props.label === 'Start Learning'));
});
test('a starting point offers no assessment when the existing bank cannot fill one', () => {
  const nodes = harness({ starting: true, ready: false }).render('HomeScreen');
  assert(!nodes.some(n => n.props.label === 'Take a Quick Assessment'));
  assert(!nodes.some(n => n.props.label === 'Assess Chemistry'));
});
test('topic help starts with one explanation action, nothing generated until asked', () => {
  const labels = harness().render('TopicScreen').filter(n => n.type === 'Button').map(n => n.props.label);
  assert(labels.includes('Explain This Topic'));
  for (const label of ['Simpler', 'Example', 'More Detail']) assert(!labels.includes(label), label);
  const content = JSON.stringify(harness().render('TopicScreen'));
  assert(content.includes('Learning objectives'));
  assert(!content.includes('Study with your notes'));
});

test('grounded explanation displays source and notice; loading and unavailable material remain readable', () => {
  const result = { text: 'Generated explanation', notice: 'AI-generated explanation. Check with your textbook or teacher.', source: { standard: '12th', subject: 'Chemistry', chapter: 'Solutions', topic: 'Types of Solutions', topicNumber: '1.1' } };
  const nodes = harness({ explanationState: { cell: 'exact', busy: false, result } }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  const labels = nodes.filter(n => n.type === 'Button').map(n => n.props.label);
  for (const label of ['Simpler', 'Example', 'More Detail']) assert(labels.includes(label));
  assert.match(text, /Generated explanation/);
  assert.match(text, /AI-generated explanation/);
  for (const label of ['Source: Class ', '12th', 'Chemistry', 'Solutions', '1.1', 'Types of Solutions']) assert(text.includes(label));
  assert.doesNotMatch(text, /textbooks\.find|_id|mongodb:/);
  assert.match(JSON.stringify(harness({ explanationState: { cell: 'exact', busy: true } }).render('TopicScreen')), /Preparing your explanation/);
  assert.match(JSON.stringify(harness({ explanationState: { cell: 'exact', busy: false, error: 'Reliable textbook material is not available for this topic yet.' } }).render('TopicScreen')), /Reliable textbook material/);
  assert.doesNotMatch(JSON.stringify(harness({ explanationState: { cell: 'other-student-cell', busy: false, result } }).render('TopicScreen')), /Generated explanation/);
});
