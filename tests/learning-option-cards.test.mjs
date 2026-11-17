import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { optionSlots, MISSING_OPTION_NOTE } from '../src/screens/student/question-options.ts';
function load(path, deps) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => { assert(key in deps, key); return deps[key]; } });
  return exports;
}
const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) };
const palette = { primarySoft: 'selected', card: 'plain', primary: 'border-selected' };
const { QuestionView } = load('../src/screens/student/question-view.tsx', {
  react: React, 'react-native': { View: 'View', Pressable: 'Pressable', StyleSheet: { create: x => x } },
  '@/components/app-text': { Text: 'Text', TextInput: 'TextInput' }, '@/components/diagrams': { Diagrams: 'Diagrams' },
  '@/components/explanation': { Explanation: 'Explanation' }, '@/components/kit': { Icon: 'Icon', usePalette: () => palette },
  '@/components/math-text': { MathText: 'MathText' }, '@/design/look': { useLook: () => ({ neo: false }) },
  '@/screens/student/question-options': { optionSlots, MISSING_OPTION_NOTE },
});
function all(node) {
  if (Array.isArray(node)) return node.flatMap(all);
  return node?.props ? [node, ...all(node.props.children)] : [];
}
const question = { questionText: 'Long question with $x^2$ and chemistry H₂O.', optionA: '$2^2$', optionB: '$3^2$', optionC: '$4^2$', optionD: '$5^2$', answerType: 'MCQ', correctAnswer: 'A' };
test('whole option cards select immediately and change to one selected option; repeated learning taps keep selection', () => {
  let selected = null;
  const render = () => all(QuestionView({ question, selected, allowClearSelection: false, onSelect: v => { selected = v; } })).filter(n => n.type === 'Pressable');
  render()[0].props.onPress(); assert.equal(selected, 'A');
  let rows = render(); assert.equal(rows[0].props.accessibilityState.checked, true);
  assert(rows[0].props.style({ pressed: false }).some(style => style?.backgroundColor === 'selected'));
  rows[1].props.onPress(); assert.equal(selected, 'B');
  rows = render(); assert.deepEqual(rows.map(n => n.props.accessibilityState.checked), [false, true, false, false]);
  rows[1].props.onPress(); assert.equal(selected, 'B');
  assert.equal(rows[1].props.accessibilityRole, 'radio');
});
test('Self Assessment default toggle behavior is preserved; revealing answers removes tap handlers', () => {
  let selected = 'A';
  const nodes = all(QuestionView({ question, selected, onSelect: v => { selected = v; } }));
  nodes.find(n => n.type === 'Pressable').props.onPress(); assert.equal(selected, null);
  assert(!all(QuestionView({ question, selected: 'B', reveal: true, onSelect() {} })).some(n => n.type === 'Pressable'));
});
