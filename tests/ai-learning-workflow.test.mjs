import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as syllabusLabelModule from '../src/features/syllabus/syllabus-label.ts';

function load(path, deps) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, URLSearchParams, require: key => { if (key === '@/features/syllabus/syllabus-label') return syllabusLabelModule; assert(key in deps, key); return deps[key]; } });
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
function harness({ demo = false, starting = false, available = true, cell = 'exact', error, ready = true, explanationState, params, areaPatches } = {}) {
  const pushed = [];
  const retries = [];
  const area = { key: 'exact', subject: 'Physics', title: 'Dimensions', topic: 'Dimensional Analysis', chapter: 'Units & Measurements', standard: '11', priority: starting ? 'Needs assessment' : 'Focus first', reason: 'You missed questions more than once.', next: 'Review the concept and practise.', hasMistakes: true };
  const plan = { student: { studentId: 'one', synthetic: demo, standard: '11', examVersion: 'jee' }, exam: 'JEE', starting, priorities: [area], areas: areaPatches ? areaPatches.map(patch => ({ ...area, ...patch })) : [area], subjects: [{ subject: 'Physics', strengths: [], attention: ['Dimensions'] }], message: 'One step today.', trend: 'More history will help.', roadmap: [], recent: [] };
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }), useState: value => [value === null && explanationState ? explanationState : value, () => {}], useEffect: () => {}, useRef: value => ({ current: value }) };
  const router = { push: route => pushed.push(route), replace: route => pushed.push(route), canGoBack: () => true, back() {} };
  const state = { useStudent: () => ({ studentId: 'one', demo }), useCompanion: () => ({ data: error ? undefined : plan, error, retry() { retries.push(1); } }), useResume: () => ({ cell: null, remember() {} }),
    useLab: path => path.endsWith('/diagnostic') ? { data: { mode: 'personal', subjects: [{ subject: 'Physics', ready }, { subject: 'Chemistry', ready: false }] }, retry() {} } : ({ data: { area, mode: demo ? 'demo' : 'personal', available, assessmentAvailable: available, place: available ? { subject: 'Physics', standard: '11th', chapter: area.chapter, topic: area.topic } : null, note: 'Availability checked', questions: [] }, retry() {} }) };
  const shared = { react: React, 'react-native': { View: 'View', StyleSheet: { create: x => x } }, 'expo-router': { router, useLocalSearchParams: () => params ?? ({ cell }) }, '@/components/kit': { Card: 'Card', Button: 'Button', Icon: 'Icon', ProgressBar: 'ProgressBar', SkeletonCards: 'SkeletonCards', usePalette: () => ({}) } };
  const ui = load('../src/features/ai-learning/ui.tsx', { ...shared, '@/components/app-text': { Text: 'Text' }, '@/components/stack-screen': { StackScreen: 'Page' }, '@/design/neo-kit': { NeoText: 'NeoText' }, './state': state });
  const api = { labExplain: async (id, cell, mode) => ({ mode, text: 'Generated help', notice: 'AI-generated study help. Not verified textbook material.', generated: true }) };
  const explanation = load('../src/features/ai-learning/use-explanation.ts', { react: React, './api': api, './state': state });
  const screens = load('../src/features/ai-learning/screens.tsx', { ...shared, '@/components/math-text': { MathText: 'MathText' }, '@/screens/student/practice/practice-links': place, './sandbox-practice': { SandboxPractice: 'SandboxPractice' }, './state': state, './api': api, './use-explanation': explanation, './explanation-view': { ExplanationView: 'ExplanationView', ExplanationNotice: 'ExplanationNotice' }, './navigation': navigation, './ui': ui });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (!node || typeof node !== 'object') return [];
    if (typeof node.type === 'function') return flatten(node.type(node.props));
    return [node, ...flatten(node.props.children)];
  }
  return { render: name => flatten(screens[name]()), pushed, area, retries };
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
test('the Retry button invokes the companion retry callback', () => {
  const h = harness({ error: 'Connection unavailable' });
  h.render('HomeScreen').find(n => n.props.label === 'Retry').props.onPress();
  assert.equal(h.retries.length, 1);
});
test('each QuickLink uses its own correct ios and android symbol', () => {
  // Compare primitive fields: icon objects are created inside the vm context
  // (a different Object.prototype realm), so deepEqual across that boundary fails.
  const icons = harness().render('HomeScreen').filter(n => n.type === 'Icon');
  assert.equal(icons.length, 4);
  assert.equal(icons[0].props.name.ios, 'pencil');          assert.equal(icons[0].props.name.android, 'edit_note');
  assert.equal(icons[1].props.name.ios, 'arrow.uturn.backward'); assert.equal(icons[1].props.name.android, 'history');
  assert.equal(icons[2].props.name.ios, 'chart.bar');       assert.equal(icons[2].props.name.android, 'trending_up');
  assert.equal(icons[3].props.name.ios, 'book');            assert.equal(icons[3].props.name.android, 'menu_book');
});
test('a syllabus topic that matches a learning area opens topic learning without a cell', () => {
  const nodes = harness({ params: { subject: 'Physics', standard: '11th', chapter: 'Units & Measurements', topic: 'Dimensional Analysis' } }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  assert(text.includes('Learning objectives'));
  assert(text.includes('Dimensions'));
  assert(!text.includes('not in the selected student'));
});
test('a syllabus topic with no matching learning area shows the unavailable state, not invented content', () => {
  const nodes = harness({ params: { subject: 'Physics', standard: '11th', chapter: 'Units & Measurements', topic: 'No such topic' } }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  assert(text.includes('not in the selected student'));
  assert(!text.includes('Learning objectives'));
  assert(!text.includes('Generated explanation'));
});
test('ambiguous matching areas (duplicate subject/class/chapter/topic) fail closed to the unavailable state', () => {
  const nodes = harness({ params: { subject: 'Physics', standard: '11th', chapter: 'Units & Measurements', topic: 'Dimensional Analysis' }, areaPatches: [{}, {}] }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  assert(text.includes('not in the selected student'));
  assert(!text.includes('Learning objectives'));
});
test('a syllabus topic from a different class does not match the other class area (no cross-class fallback)', () => {
  const nodes = harness({ params: { subject: 'Physics', standard: '11th', chapter: 'Units & Measurements', topic: 'Dimensional Analysis' }, areaPatches: [{ standard: '12' }] }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  assert(text.includes('not in the selected student'));
  assert(!text.includes('Learning objectives'));
});
test('a non-exact topic name (a substring) does not fuzzy-match an area', () => {
  const nodes = harness({ params: { subject: 'Physics', standard: '11th', chapter: 'Units & Measurements', topic: 'Dimensional' } }).render('TopicScreen');
  const text = JSON.stringify(nodes);
  assert(text.includes('not in the selected student'));
  assert(!text.includes('Dimensional Analysis'));
  assert(!text.includes('Learning objectives'));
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
  // The notice and its textbook source sit in ExplanationNotice, closed until tapped (explanation-view.tsx).
  assert.equal(nodes.find(n => n.type === 'ExplanationNotice').props.explanation, result);
  for (const label of ['12th', 'Chemistry', 'Solutions', '1.1', 'Types of Solutions']) assert(text.includes(label));
  assert.doesNotMatch(text, /textbooks\.find|_id|mongodb:/);
  assert.match(JSON.stringify(harness({ explanationState: { cell: 'exact', busy: true } }).render('TopicScreen')), /Preparing your explanation/);
  assert.match(JSON.stringify(harness({ explanationState: { cell: 'exact', busy: false, error: 'Reliable textbook material is not available for this topic yet.' } }).render('TopicScreen')), /Reliable textbook material/);
  assert.doesNotMatch(JSON.stringify(harness({ explanationState: { cell: 'other-student-cell', busy: false, result } }).render('TopicScreen')), /Generated explanation/);
  // A general explanation has no textbook source, so no source line is shown.
  const general = JSON.stringify(harness({ explanationState: { cell: 'exact', busy: false, result: { text: 'General explanation', notice: 'AI-generated general explanation.', grounded: false } } }).render('TopicScreen'));
  assert.match(general, /General explanation/); assert.match(general, /AI-generated general explanation/); assert.doesNotMatch(general, /Source: Class/);
});
