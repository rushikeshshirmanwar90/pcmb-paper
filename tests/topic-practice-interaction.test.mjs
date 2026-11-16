// Executes the existing personal runner with platform pieces replaced. Device
// touches are verified separately; these assertions cover submission boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as topic from '../src/screens/student/topic-practice.ts';
import * as session from '../src/screens/student/practice-session.ts';
import { readPracticeDrafts } from '../src/screens/student/practice-drafts.ts';
function harness() {
  let cursor = 0;
  const hooks = [], calls = [], waiting = [];
  const React = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(value) { const i = cursor++; if (!(i in hooks)) hooks[i] = typeof value === 'function' ? value() : value; return [hooks[i], v => { hooks[i] = typeof v === 'function' ? v(hooks[i]) : v; }]; },
    useRef(value) { const i = cursor++; return hooks[i] ??= { current: value }; },
    useEffect() {}, useCallback: fn => fn,
  };
  const questions = ['a', 'b'].map((x, index) => ({ _id: x.repeat(24), questionText: `Question ${index}`, answerType: 'MCQ', standard: '11th', chapter: 'Motion', topic: 'Vectors' }));
  const kit = Object.fromEntries(['Badge', 'Button', 'Card', 'DetailSheet', 'EmptyView', 'ErrorText', 'ErrorView', 'Icon', 'LoadingView', 'Muted', 'Notice', 'ProgressBar', 'SectionTitle', 'Segmented'].map(x => [x, x]));
  const deps = {
    react: React, 'react-native': { Pressable: 'Pressable', View: 'View', StyleSheet: { create: x => x }, AccessibilityInfo: {} },
    '@/components/app-text': { Text: 'Text' }, '@/components/stack-screen': { PageFrame: 'PageFrame' },
    '@/design/haptics': { haptic: { select() {}, success() {}, error() {} } },
    '@/design/motion': { Rise: 'Rise', StepSlide: 'StepSlide', useStepDirection: () => 1 }, 'react-native-reanimated': { useReducedMotion: () => true },
    '@/components/kit': { ...kit, usePalette: () => ({}), useLoad: () => ({ data: { questions, total: 2, next: null, summary: { questions: 2, answered: 0 } } }) },
    '@/components/explanation': { Explanation: 'Explanation' }, '@/screens/student/practice-session': session,
    '@/screens/student/question-view': { QuestionView: 'QuestionView' }, '@/screens/student/topic-practice': topic,
    '@/services/student-api': { studentApi: { answerPyq: (id, selected) => { calls.push({ id, selected }); return new Promise((resolve, reject) => waiting.push({ resolve, reject })); } } },
    '@/design/type': { face: {} }, '@/design/tokens': { Neo: { radius: {}, border: {} } },
    '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async () => {} },
    '@/context/auth-context': { useAuth: () => ({ user: { id: 'synthetic', tuition: { id: 'qa' }, program: 'JEE' } }) },
    './practice-drafts': { readPracticeDrafts },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL('../src/screens/student/topic-practice-sheet.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, Set, require: key => { assert(key in deps, key); return deps[key]; } });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (!node?.props) return [];
    return [node, ...flatten(node.props.children), ...flatten(node.props.footer)];
  }
  function render() {
    cursor = 0;
    const wrapper = exports.TopicPracticeSheet({ node: { subject: 'Physics', standard: '11th', chapter: 'Motion', topic: 'Vectors' }, mode: 'continue', page: true, onClose() {} });
    return flatten(wrapper.type(wrapper.props));
  }
  return { render, calls, waiting, questions };
}
const question = nodes => nodes.find(n => n.type === 'QuestionView');
const button = (nodes, label) => nodes.find(n => n.type === 'Button' && n.props.label === label);
test('personal runner preserves drafts through Next/Previous and sends exactly the chosen answer once', async () => {
  const h = harness();
  question(h.render()).props.onSelect('A');
  question(h.render()).props.onSelect('B');
  button(h.render(), 'Next').props.onPress();
  question(h.render()).props.onSelect('C');
  h.render().find(n => n.props.accessibilityLabel === 'Previous question').props.onPress();
  assert.equal(question(h.render()).props.selected, 'B');
  const check = button(h.render(), 'Check Answer');
  check.props.onPress(); check.props.onPress();
  assert.deepEqual(h.calls, [{ id: h.questions[0]._id, selected: 'B' }]);
  assert.equal(question(h.render()).props.onSelect, undefined);
  h.waiting[0].resolve({ selected: 'B', correct: false, saved: true, correctAnswer: 'A', explanation: 'Stored explanation' });
  await new Promise(setImmediate);
  assert(h.render().some(n => n.type === 'Notice' && n.props.title === 'Incorrect'));
  assert.equal(question(h.render()).props.selected, 'B');
  button(h.render(), 'Next question').props.onPress();
  assert.equal(question(h.render()).props.selected, 'C');
  button(h.render(), 'Check Answer').props.onPress();
  h.waiting[1].resolve({ selected: 'C', correct: true, saved: true, correctAnswer: 'C', explanation: '' });
  await new Promise(setImmediate);
  assert(h.render().some(n => n.type === 'Notice' && n.props.title === 'Correct!'));
  button(h.render(), 'Finish').props.onPress();
  assert(h.render().some(n => n.type?.name === 'Summary'));
});
test('failed persistence never reveals a verdict and keeps the answer available to retry', async () => {
  const h = harness(); question(h.render()).props.onSelect('A');
  button(h.render(), 'Check Answer').props.onPress();
  h.waiting[0].resolve({ saved: false }); await new Promise(setImmediate);
  assert.equal(question(h.render()).props.reveal, false);
  assert.equal(question(h.render()).props.selected, 'A');
  assert(h.render().some(n => n.type === 'ErrorText' && n.props.message.includes("wasn't saved")));
  button(h.render(), 'Check Answer').props.onPress(); assert.equal(h.calls.length, 2);
  h.waiting[1].reject(new Error('Offline')); await new Promise(setImmediate);
  assert.equal(question(h.render()).props.reveal, false);
});
