// The Learn card's AI explanation layout: headed sections, bullets, numbered steps,
// equations on their own, and coloured callouts, from the server's parsed sections.
//   node --experimental-strip-types --test tests/explanation-view.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { hasLatex } from '../src/shared/latex.ts';

function load(path, deps) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => { assert(key in deps, key); return deps[key]; } });
  return exports;
}
const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) };
const palette = new Proxy({}, { get: (_, key) => String(key) }); // every colour is its own name
const { ExplanationView } = load('../src/features/ai-learning/explanation-view.tsx', {
  react: React,
  'react-native': { View: 'View', StyleSheet: { create: x => x } },
  '@/components/app-text': { Text: 'Text' },
  '@/components/kit': { Icon: 'Icon', usePalette: () => palette },
  '@/components/math-text': { MathText: 'MathText' },
  '@/shared/latex': { hasLatex },
  '@/design/type': { face: { bold: 'bold' } },
});
// Renders nested function components too, then lists every element.
function expand(node) {
  if (Array.isArray(node)) return node.flatMap(expand);
  if (!node?.props) return [];
  if (typeof node.type === 'function') return expand(node.type(node.props));
  return [node, ...expand(node.props.children)];
}
const flat = style => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const words = nodes => nodes.flatMap(n => [n.props.children].flat(Infinity)).filter(c => typeof c === 'string' || typeof c === 'number').join(' ');
const maths = nodes => nodes.filter(n => n.type === 'MathText').map(n => n.props.text);

const explanation = {
  mode: 'example', notice: 'AI-generated.', generated: true, text: 'plain version',
  sections: [
    { title: 'Problem', kind: 'problem', blocks: [{ type: 'text', text: 'Find $K_c$ for $\\ce{N2 + 3H2 <=> 2NH3}$.' }] },
    { title: 'Given', kind: 'given', blocks: [{ type: 'bullets', items: [{ label: '$[\\ce{N2}]$', text: '$0.5\\,\\text{M}$' }, { label: 'Temperature', text: 'fixed' }, { text: 'No label here.' }] }] },
    { title: 'Solution', kind: 'steps', blocks: [{ type: 'steps', items: ['Write $K_c$.', 'Substitute.'] }, { type: 'formula', tex: 'K_c = 0.08' }] },
    { title: 'Answer', kind: 'answer', blocks: [{ type: 'text', text: '$K_c = 0.08$' }] },
    { title: 'Common mistakes', kind: 'mistakes', blocks: [{ type: 'bullets', items: [{ text: 'Forgetting the powers.' }] }] },
    { title: 'Remember', kind: 'remember', blocks: [{ type: 'text', text: 'Products over reactants.' }] },
    { title: 'Empty', kind: 'other', blocks: [] },
  ],
};

test('every section gets its own heading, in order, and an empty one is not shown', () => {
  const nodes = expand(ExplanationView({ explanation }));
  const headers = nodes.filter(n => n.type === 'Text' && n.props.accessibilityRole === 'header').map(n => n.props.children.flat().join(''));
  assert.deepEqual(headers, ['Problem', 'Given', 'Solution', 'Answer', 'Common mistakes', 'Remember']);
  assert.equal(nodes.filter(n => n.type === 'Icon').length, 6, 'each heading has an icon');
});

test('points are bullet rows, labels are bold words or maths, and steps are numbered', () => {
  const nodes = expand(ExplanationView({ explanation }));
  const texts = maths(nodes);
  assert(texts.includes('$[\\ce{N2}]$'), 'a symbol label is drawn as maths');
  assert(texts.includes('$0.5\\,\\text{M}$') && texts.includes('No label here.'));
  const bold = nodes.filter(n => n.type === 'Text' && flat(n.props.style).fontFamily === 'bold').map(n => [n.props.children].flat().join(''));
  assert(bold.includes('Temperature'), 'a word label is bold');
  assert.equal(nodes.filter(n => flat(n.props.style).borderRadius === 4).length, 4, 'one bullet dot per point');
  assert.match(words(nodes), /1 .*2/, 'steps are numbered 1, 2');
  assert(texts.includes('Write $K_c$.') && texts.includes('Substitute.'));
});

test('an equation is its own display block; chemistry stays in \\ce for KaTeX mhchem', () => {
  const texts = maths(expand(ExplanationView({ explanation })));
  assert(texts.includes('$$K_c = 0.08$$'));
  assert(texts.some(t => t.includes('\\ce{N2 + 3H2 <=> 2NH3}')));
});

test('answer, common mistakes and remember are coloured callouts; plain sections are not', () => {
  const nodes = expand(ExplanationView({ explanation }));
  const callouts = nodes.filter(n => n.type === 'View' && flat(n.props.style).borderRadius === 14).map(n => flat(n.props.style).backgroundColor);
  assert.deepEqual(callouts, ['successSoft', 'warningSoft', 'primarySoft']);
});

test('the one-line summary is larger than the body text', () => {
  const nodes = expand(ExplanationView({ explanation: { ...explanation, sections: [{ title: 'In one line', kind: 'summary', blocks: [{ type: 'text', text: 'Force changes motion.' }] }, { title: 'The idea', kind: 'idea', blocks: [{ type: 'text', text: 'A push or pull.' }] }] } }));
  const size = t => nodes.find(n => n.type === 'MathText' && n.props.text === t).props.fontSize;
  assert(size('Force changes motion.') > size('A push or pull.'));
});

test('an explanation from an older server, with text only, is shown as before', () => {
  for (const sections of [undefined, [], [{ title: 'Empty', kind: 'other', blocks: [] }]]) {
    const view = ExplanationView({ explanation: { ...explanation, sections } });
    assert.equal(view.type, 'MathText');
    assert.equal(view.props.text, 'plain version');
  }
});
