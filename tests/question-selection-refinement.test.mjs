import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';
import { answerOf } from '../src/screens/teacher/question-selection/answer.ts';
import { sourceOptions, bankBody, EMPTY_BANK_SCOPE } from '../src/screens/teacher/make-pdf/bank-scope.ts';
import * as selection from '../src/screens/teacher/question-selection/model.ts';
import * as model from '../src/screens/teacher/make-pdf/model.ts';
import * as bankScope from '../src/screens/teacher/make-pdf/bank-scope.ts';
import * as syllabusLabelModule from '../src/features/syllabus/syllabus-label.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const base = { ...EMPTY_BANK_SCOPE, course: 'Competitive', exam: 'JEE', standard: '11th', subject: 'Physics' };
const q = id => ({ _id: id, questionNumber: 1, subject: 'Physics', questionText: 'Find $v$.', optionA: '1', optionB: '2', optionC: '3', optionD: '4', correctAnswer: 'B', answerType: 'MCQ', explanation: '', chapter: 'Motion' });

test('audited selectors match the API and old scalar and multi-source requests keep their meaning', () => {
  assert.deepEqual(sourceOptions(base).map(s => s.value), ['regular', 'pyq']);
  assert.deepEqual(sourceOptions({ course: 'Foundation' }).map(s => s.value), ['regular']);
  assert.equal(bankBody({ ...base, source: 'pyq', years: ['2020'] }).source, 'pyq');
  // PYQ years go with PYQs, alone or with Regular (then they narrow only the PYQs); never with Regular alone.
  assert.deepEqual(bankBody({ ...base, sources: ['pyq', 'regular'], years: ['2020'] }).years, ['2020']);
  assert.deepEqual(bankBody({ ...base, sources: ['pyq'], years: ['2020'] }).years, ['2020']);
  assert.deepEqual(bankBody({ ...base, sources: ['regular'], years: ['2020'] }).years, []);
  assert.deepEqual(bankBody({ ...base, sources: [], years: ['2020'] }).years, []);
});

test('stored MCQ keys, multiple keys, numerical values and image-only options are mapped without guessing', () => {
  assert.deepEqual(answerOf(q('1')), { options: ['B'], summary: 'Correct: B' });
  for (const key of ['AC', 'A, C', 'a / c', 'A & C']) assert.deepEqual(answerOf({ ...q('1'), correctAnswer: key }).options, ['A', 'C']);
  assert.equal(answerOf({ ...q('1'), answerType: 'Numerical', correctAnswer: '0' }).summary, 'Expected answer: 0');
  assert.equal(answerOf({ ...q('1'), optionB: '', optionDiagramUrls: { B: ['image'] } }).summary, 'Correct: B');
  for (const key of ['', 'unknown', '2', 'Answer B maybe', 'A,E']) assert.equal(answerOf({ ...q('1'), correctAnswer: key }).summary, 'Answer unavailable');
  assert.equal(answerOf({ ...q('1'), optionB: '' }).summary, 'Answer unavailable');
});

// Exercise actual TSX handlers with a small React hook/element harness. No native
// renderer or new dependency: layout/gestures still require device acceptance.
function harness(path, mocks = {}, expose = '') {
  let cursor = 0;
  const slots = [];
  const effects = [];
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const react = {
    memo: f => f,
    useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; },
    useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
    useMemo: (f, deps) => { const i = cursor++; if (!slots[i] || deps.some((v, at) => v !== slots[i].deps[at])) slots[i] = { deps, value: f() }; return slots[i].value; },
    useEffect: (f, deps) => { const i = cursor++; if (!slots[i] || !deps || deps.some((v, at) => v !== slots[i][at])) { slots[i] = deps; effects.push(f); } },
  };
  const exports = {};
  const req = createRequire(import.meta.url);
  const kit = { usePalette: () => ({}), useLoad: () => ({ data: null }), ...Object.fromEntries(['Button', 'DetailSheet', 'ErrorView', 'Field', 'Icon', 'Muted', 'Notice'].map(name => [name, name])) };
  const dependencies = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'react-native': Object.fromEntries(['ActivityIndicator', 'FlatList', 'Modal', 'Pressable', 'Text', 'View'].map(n => [n, n]).concat([['StyleSheet', { create: s => s }]])),
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'react-native-gesture-handler': { GestureHandlerRootView: 'GestureHandlerRootView' },
    'react-native-reorderable-list': { __esModule: true, default: 'ReorderableList', useReorderableDrag: () => () => {}, useIsActive: () => false },
    './reorder-list': { SelectedReorderList: 'SelectedReorderList' },
    './action-menu': { QuestionActionMenu: 'QuestionActionMenu' },
    './question-editor': { QuestionEditor: 'QuestionEditor' },
    './edit-tip': { EditTip: 'EditTip' },
    '@/components/kit': kit,
    '@/hooks/use-cache-keys': { useCacheKeys: () => ({ bankOptions: (k) => `bank-options:${k}`, testBatches: 'test-batches' }) },
    '@/components/explanation': { Explanation: 'Explanation' },
    '@/components/diagrams': { Diagrams: 'Diagrams' },
    '@/components/math-text': { MathText: 'MathText' },
    '@/components/confirm-action': {},
    '@/components/dropdown-select': { DropdownSelect: 'DropdownSelect' },
    '@/components/multi-select-dropdown': { MultiSelectDropdown: 'MultiSelectDropdown' },
    '@/components/keyboard-safe-view': { KeyboardSafeView: 'KeyboardSafeView' },
    '@/screens/teacher/make-pdf/bank-scope': bankScope,
    '@/screens/teacher/make-pdf/model': model,
    '@/screens/teacher/make-pdf/question-preview': { QuestionPreview: 'QuestionPreview', questionMeta: q => q.chapter },
    '@/screens/teacher/make-pdf/ui': { CountField: 'CountField' },
    './question-card': { SelectionCard: 'SelectionCard', SelectedQuestionRow: 'SelectedQuestionRow' },
    './model': selection, './answer': { answerOf }, '@/features/syllabus/syllabus-label': syllabusLabelModule, ...mocks,
    '@/screens/teacher/question-selection/answer': { answerOf },
    '@/design/haptics': { haptic: { success() {}, warning() {}, select() {}, tap() {} } },
  };
  const code = ts.transpileModule(read(path) + expose, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, { exports, require: id => id in dependencies ? dependencies[id] : req(id), setTimeout, clearTimeout });
  return { exports, render: (component, props) => { cursor = 0; const tree = component(props); effects.splice(0).forEach(f => f()); return tree; } };
}
const nodes = tree => !tree || typeof tree !== 'object' ? [] : [tree, ...[tree.props?.children, tree.props?.ListHeaderComponent, tree.props?.footer].flat(Infinity).flatMap(nodes)];
const find = (tree, type, predicate = () => true) => nodes(tree).find(n => n.type === type && predicate(n.props));

test('tapping the question opens nothing; checkbox toggles; details and edit have their own buttons; compact row opens one menu', () => {
  const h = harness('src/screens/teacher/question-selection/question-card.tsx');
  const calls = [];
  const props = { question: q('1'), picked: false, disabled: false, onToggle: () => calls.push('toggle'), onDetails: () => calls.push('details'), onMenu: () => calls.push('menu'), index: 0 };
  const card = h.render(h.exports.SelectionCard, props);
  find(card, 'Pressable', p => p.accessibilityRole === 'checkbox').props.onPress();
  assert.deepEqual(calls, ['toggle']);
  // The question body is not a button: only the checkbox is tappable when no Edit is offered.
  assert.equal(nodes(card).filter(n => n.type === 'Pressable').length, 1);
  const withEdit = h.render(h.exports.SelectionCard, { ...props, onEdit: () => calls.push('edit') });
  find(withEdit, 'Pressable', p => p.accessibilityLabel?.startsWith('View details')).props.onPress();
  assert.equal(calls.at(-1), 'details');
  const row = h.render(h.exports.SelectedQuestionRow, props);
  assert.equal(nodes(row).filter(n => n.type === 'Pressable').length, 1, 'only the actions button');
  const button = find(row, 'Pressable', p => p.accessibilityLabel.startsWith('Actions'));
  button.props.ref.current = { measureInWindow: f => f(300, 150, 48, 48) };
  button.props.onPress();
  assert.equal(calls.at(-1), 'menu');
});

test('answer highlights are opt-in and the original preview continues to hide keys', () => {
  const h = harness('src/screens/teacher/make-pdf/question-preview.tsx');
  const hidden = h.render(h.exports.QuestionPreview, { question: q('1') });
  assert.ok(!find(hidden, 'MathText', p => p.text === 'Correct: B'));
  const shown = h.render(h.exports.QuestionPreview, { question: q('1'), showAnswers: true });
  assert.ok(find(shown, 'MathText', p => p.text === 'Correct: B'));
  assert.ok(find(shown, 'Text', p => p.accessibilityLabel === 'B, correct option'));
});

test('browser overflow removes, undoes, replaces and reorders; Add at random preserves manual picks and rejects rapid repeats', async () => {
  let resolvePick;
  let requests = 0;
  const random = new Promise(resolve => { resolvePick = resolve; });
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': { fetchBankOptions: async () => ({}), fetchBankPage: async () => ({ questions: [q('3')], total: 1, hasMore: false }), fetchBankRandom: async (_body, count, exclude) => { requests++; assert.equal(count, 1); assert.deepEqual([...exclude], ['1', '2']); return random; } },
  }, '\nexports.Browser = SubjectBrowser;');
  let session = { ...selection.selectSubjects([], ['Physics'], base, 3)[0], questions: [q('1'), q('2')] };
  const props = () => ({ session, subjects: ['Physics'], totalSelected: session.questions.length, onChange: next => { session = next; }, onSubject: () => {}, onClose: () => {} });
  const render = () => h.render(h.exports.Browser, props());
  let tree = render();
  // The form comes first: no number box until Show questions.
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  find(tree, 'Button', p => p.label === 'Show questions').props.onPress(); tree = render();
  // Nothing is pre-set: the teacher types how many in total, then selects them at random.
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions').props.value, '');
  assert.equal(find(tree, 'Button', p => p.label === 'Select random questions').props.disabled, true);
  find(tree, 'Field', p => p.label === 'Number of questions').props.onChangeText('3');
  tree = render();
  // Two are already selected: it asks first, and keeping them picks only the one more needed for 3.
  find(tree, 'Button', p => p.label === 'Select random questions').props.onPress(); tree = render();
  assert.equal(requests, 0, 'nothing is picked before the teacher chooses');
  assert.ok(find(tree, 'Button', p => p.label === 'Replace selected · pick 3 new'));
  const fill = find(tree, 'Button', p => p.label === 'Keep selected · add 1 more');
  fill.props.onPress(); fill.props.onPress();
  assert.equal(requests, 1);
  resolvePick([q('2'), q('3'), q('4')]);
  await new Promise(resolve => setImmediate(resolve));
  tree = render();
  assert.deepEqual(Array.from(session.questions, q => q._id), ['1', '2', '3']);
  find(tree, 'Pressable', p => nodes({ props: { children: p.children } }).some(n => n.props?.children === 'View Selected >')).props.onPress();
  tree = render();
  const openMenu = () => { const list = find(tree, 'FlatList'); list.props.renderItem({ item: session.questions[0], index: 0 }).props.onMenu(session.questions[0], { x: 300, y: 150, width: 48, height: 48 }); tree = render(); };
  openMenu();
  find(tree, 'QuestionActionMenu').props.onAction('details'); tree = render(); tree = render();
  assert.equal(find(tree, 'DetailSheet', p => p.title === 'Question Details').props.visible, true);
  assert.ok(find(tree, 'Muted', p => p.children === 'Explanation / solution unavailable.'));
  find(tree, 'DetailSheet', p => p.title === 'Question Details').props.onClose();
  tree = render(); openMenu();
  find(tree, 'QuestionActionMenu').props.onAction('remove'); tree = render(); tree = render();
  assert.deepEqual(Array.from(session.questions, q => q._id), ['2', '3']);
  find(tree, 'Button', p => p.label === 'Undo Remove').props.onPress(); tree = render();
  assert.deepEqual(Array.from(session.questions, q => q._id), ['1', '2', '3']);
  assert.equal(nodes(tree).filter(n => n.type === 'Button' && n.props.label === 'Reorder').length, 1);
  assert.equal(nodes(tree).filter(n => n.type === 'Button' && n.props.label.startsWith('Done')).length, 1, 'only the footer Done, which closes the list');
  find(tree, 'Button', p => p.label === 'Reorder').props.onPress(); tree = render();
  assert.equal(nodes(tree).filter(n => n.type === 'Button' && n.props.label === 'Reorder').length, 0);
  assert.equal(nodes(tree).filter(n => n.type === 'Button' && n.props.label.startsWith('Done')).length, 1);
  assert.equal(find(tree, 'QuestionActionMenu'), undefined);
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  find(tree, 'SelectedReorderList').props.onMove(0, 1); tree = render();
  assert.deepEqual(Array.from(session.questions, q => q._id), ['2', '1', '3']);
  find(tree, 'Button', p => p.label === 'Done').props.onPress(); tree = render(); openMenu();
  assert.equal(nodes(tree).filter(n => n.type === 'Button' && n.props.label === 'Reorder').length, 1);
  find(tree, 'QuestionActionMenu').props.onAction('replace'); tree = render(); tree = render();
  find(tree, 'FlatList').props.renderItem({ item: q('4'), index: 0 }).props.onToggle(q('4'));
  assert.deepEqual(Array.from(session.questions, q => q._id), ['4', '1', '3']);
});

test('details preserve image-only solutions and suppress legacy solution-inferred answer badges', () => {
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': { fetchBankPage: async () => ({ questions: [], total: 0, hasMore: false }), fetchBankOptions: async () => ({}) },
  }, '\nexports.Browser = SubjectBrowser;');
  const session = selection.selectSubjects([], ['Physics'], base, 1)[0];
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics'], totalSelected: 0, onChange: () => {}, onSubject: () => {}, onClose: () => {} });
  let tree = render();
  const openDetails = question => { find(tree, 'FlatList').props.renderItem({ item: question, index: 0 }).props.onDetails(question); tree = render(); };
  openDetails({ ...q('1'), explanationDiagramUrls: ['solution-image'] });
  assert.deepEqual(find(tree, 'Diagrams').props.urls, ['solution-image']);
  openDetails({ ...q('2'), correctAnswer: '', explanation: '(A) An existing solution.' });
  assert.equal(find(tree, 'Explanation').props.showAnswer, false);
});

test('pagination keeps manual picks and source changes keep filters and selections', async () => {
  const requestedPages = [];
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': {
      fetchBankPage: async (_body, page) => { requestedPages.push(page); return { questions: page === 1 ? [q('1'), q('2')] : [q('2'), q('3')], total: 3, hasMore: page === 1 }; },
      fetchBankOptions: async () => ({}), fetchBankRandom: async () => [],
    },
  }, '\nexports.Browser = SubjectBrowser;');
  let session = { ...selection.selectSubjects([], ['Physics'], base, 3)[0], scope: { ...base, chapters: ['Motion'], topics: ['Velocity'], years: ['2020'] } };
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics', 'Chemistry'], totalSelected: session.questions.length, onChange: next => { session = next; }, onSubject: () => {}, onClose: () => {} });
  let tree = render();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requestedPages, [], 'nothing is loaded before Show questions');
  assert.deepEqual(Array.from(find(render(), 'FlatList').props.data), []);
  tree = render();
  find(tree, 'Button', p => p.label === 'Show questions').props.onPress(); tree = render();
  await new Promise(resolve => setImmediate(resolve));
  tree = render();
  find(tree, 'FlatList').props.renderItem({ item: q('1'), index: 0 }).props.onToggle(q('1'));
  tree = render();
  find(tree, 'FlatList').props.onEndReached();
  await new Promise(resolve => setImmediate(resolve));
  tree = render();
  assert.deepEqual(requestedPages, [1, 2]);
  assert.deepEqual(Array.from(find(tree, 'FlatList').props.data, q => q._id), ['1', '2', '3']);
  assert.equal(find(tree, 'FlatList').props.renderItem({ item: q('1'), index: 0 }).props.picked, true);
  const sources = find(tree, 'MultiSelectDropdown', p => p.label === 'Question Sources');
  sources.props.onSelect(['PYQs']);
  assert.deepEqual(Array.from(session.scope.chapters), ['Motion']);
  assert.deepEqual(Array.from(session.scope.topics), ['Velocity']);
  assert.deepEqual(Array.from(session.scope.years), ['2020']);
  assert.deepEqual(Array.from(session.questions, q => q._id), ['1']);
  assert.deepEqual(Array.from(bankBody(session.scope).source), ['pyq']);
});

test('random picks ask how many; shortages report what was actually added', async () => {
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': {
      fetchBankPage: async () => ({ questions: [], total: 0, hasMore: false }), fetchBankOptions: async () => ({}),
      fetchBankRandom: async (_body, count, exclude) => { assert.equal(count, 3); assert.equal(exclude.length, 0); return [q('1')]; },
    },
  }, '\nexports.Browser = SubjectBrowser;');
  let session = selection.selectSubjects([], ['Physics'], base, 3)[0];
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics'], totalSelected: session.questions.length, onChange: next => { session = next; }, onSubject: () => {}, onClose: () => {} });
  find(render(), 'Button', p => p.label === 'Show questions').props.onPress();
  find(render(), 'Field', p => p.label === 'Number of questions').props.onChangeText('3');
  // Nothing selected yet: nothing to ask, the 3 are picked straight away.
  find(render(), 'Button', p => p.label === 'Select random questions').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  const tree = render();
  assert.equal(session.questions.length, 1);
  const ack = find(tree, 'Notice', p => p.title === '1 question added');
  assert.equal(ack.props.tone, 'warning');
  assert.equal(ack.props.text, 'Only 1 of 3 matched these filters. Physics now has 1 question selected.');
  // After adding, the box and button give way to the message and a way back to them, with the number kept.
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Edit number of questions').props.onPress();
  assert.equal(find(render(), 'Field', p => p.label === 'Number of questions').props.value, '3');
  assert.ok(find(tree, 'Button', p => p.label === 'Done'), 'Done closes the list');
  assert.equal(find(tree, 'Button', p => p.label.startsWith('Next')), undefined, 'no Next: subject button');
  assert.equal(find(tree, 'Field', p => p.label === 'Search Questions'), undefined, 'no search box');
});


test('select random questions with some already selected: replace them all, keep them and fill up, or nothing to add', async () => {
  const asked = [];
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': {
      fetchBankPage: async () => ({ questions: [], total: 0, hasMore: false }), fetchBankOptions: async () => ({}),
      fetchBankRandom: async (_body, count, exclude) => { asked.push({ count, exclude: [...exclude] }); return Array.from({ length: count }, (_, i) => q(`new${i}`)); },
    },
  }, '\nexports.Browser = SubjectBrowser;');
  const start = () => ({ ...selection.selectSubjects([], ['Physics'], base, 3)[0], questions: [q('a'), q('b'), q('c')] });
  let session = start();
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics'], totalSelected: session.questions.length, onChange: next => { session = next; }, onSubject: () => {}, onClose: () => {} });
  find(render(), 'Button', p => p.label === 'Show questions').props.onPress();
  const ask = (n) => { find(render(), 'Field', p => p.label === 'Number of questions').props.onChangeText(n); find(render(), 'Button', p => p.label === 'Select random questions').props.onPress(); return render(); };

  // 30 typed, 3 selected, keep: the 3 stay and 27 new ones are picked, never the 3 again.
  let tree = ask('30');
  assert.ok(find(tree, 'Text', p => p.children?.join?.('') === 'You already have 3 selected'));
  find(tree, 'Button', p => p.label === 'Keep selected · add 27 more').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(asked.at(-1), { count: 27, exclude: ['a', 'b', 'c'] });
  assert.equal(session.questions.length, 30);
  assert.deepEqual(session.questions.slice(0, 3).map(x => x._id), ['a', 'b', 'c']);

  // 30 typed, 3 selected, replace: the 3 go and 30 new ones are picked.
  session = start();
  tree = ask('30');
  find(tree, 'Button', p => p.label === 'Replace selected · pick 30 new').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(asked.at(-1), { count: 30, exclude: [] });
  assert.equal(session.questions.length, 30);
  assert.ok(!session.questions.some(x => ['a', 'b', 'c'].includes(x._id)));

  // 2 typed with 3 already selected: keeping adds nothing, so that choice is off; Cancel asks nothing more.
  session = start();
  tree = ask('2');
  assert.equal(find(tree, 'Button', p => p.label === 'Keep selected · already 3').props.disabled, true);
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Cancel random selection').props.onPress();
  tree = render();
  assert.equal(find(tree, 'Button', p => p.label?.startsWith('Replace selected')), undefined);
  assert.equal(session.questions.length, 3);
});

test('anchored popup dismisses outside and Android Back without closing the browser', () => {
  let closed = 0;
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': { fetchBankPage: async () => ({ questions: [], total: 0, hasMore: false }) },
  }, '\nexports.Browser = SubjectBrowser;');
  const session = { ...selection.selectSubjects([], ['Physics'], base, 2)[0], questions: [q('1'), q('2')] };
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics'], totalSelected: 2, onChange: () => {}, onSubject: () => {}, onClose: () => closed++ });
  let tree = render();
  find(tree, 'Pressable', p => nodes({ props: { children: p.children } }).some(n => n.props?.children === 'View Selected >')).props.onPress();
  tree = render();
  const open = question => { find(tree, 'FlatList').props.renderItem({ item: question, index: 0 }).props.onMenu(question, { x: 300, y: 200, width: 48, height: 48 }); tree = render(); };
  open(q('1')); open(q('2'));
  assert.equal(nodes(tree).filter(n => n.type === 'QuestionActionMenu').length, 1);
  find(tree, 'QuestionActionMenu').props.onClose(); tree = render();
  assert.equal(find(tree, 'QuestionActionMenu'), undefined);
  open(q('1')); find(tree, 'Modal').props.onRequestClose(); tree = render();
  assert.equal(find(tree, 'QuestionActionMenu'), undefined);
  assert.equal(closed, 0);
  find(tree, 'Modal').props.onRequestClose();
  assert.equal(closed, 1);
  find(tree, 'Button', p => p.label === 'Done').props.onPress();
  assert.equal(closed, 2, 'Done closes the question list');
});

test('popup measures its content and clamps above/below at phone screen edges', () => {
  const h = harness('src/screens/teacher/question-selection/action-menu.tsx');
  for (const anchor of [{ x: 300, y: 700, width: 48, height: 48 }, { x: 0, y: 0, width: 48, height: 48 }]) {
    const pos = h.exports.menuPosition(anchor, { x: 0, y: 24, width: 360, height: 720 }, { width: 185, height: 152 });
    assert.ok(pos.left >= 8 && pos.left + 185 <= 352);
    assert.ok(pos.top >= 8 && pos.top + 152 <= 712);
  }
  let dismissed = false;
  let chosen;
  const tree = h.render(h.exports.QuestionActionMenu, { anchor: { x: 300, y: 700, width: 48, height: 48 }, disabled: false, onClose: () => { dismissed = true; }, onAction: a => { chosen = a; } });
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Dismiss question actions').props.onPress();
  assert.equal(dismissed, true);
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Replace Question').props.onPress();
  assert.equal(chosen, 'replace');
  assert.equal(find(tree, 'Modal'), undefined);
});

test('drag list forwards drops; reorder rows hide menu/details and expose bounded accessible moves', () => {
  const h = harness('src/screens/teacher/question-selection/reorder-list.tsx');
  const moves = [];
  const tree = h.render(h.exports.SelectedReorderList, { questions: [q('1'), q('2')], onMove: (from, to) => moves.push([from, to]) });
  find(tree, 'ReorderableList').props.onReorder({ from: 0, to: 1 });
  assert.deepEqual(moves, [[0, 1]]);
  assert.ok(tree.props.autoscrollThreshold > 0);
  const rowHarness = harness('src/screens/teacher/question-selection/question-card.tsx');
  let drags = 0;
  const row = rowHarness.render(rowHarness.exports.SelectedQuestionRow, { question: q('2'), index: 1, count: 3, drag: () => drags++, onMove: o => moves.push(o), onDetails: () => assert.fail('details during drag') });
  assert.equal(find(row, 'Pressable', p => p.accessibilityLabel?.startsWith('Actions')), undefined);
  assert.equal(find(row, 'Pressable', p => p.accessibilityLabel?.includes('View Details')), undefined, 'the question body opens nothing');
  const handle = find(row, 'Pressable', p => p.accessibilityRole === 'adjustable');
  handle.props.onLongPress();
  assert.equal(drags, 1);
  handle.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
  assert.equal(moves.at(-1), 1);
  assert.equal(handle.props.accessibilityValue.now, 2);
});


test('long subject reorder survives reopen and flattening without changing IDs, keys or other subjects', () => {
  let sessions = selection.selectSubjects([], ['Physics', 'Chemistry'], base, 300);
  sessions[0] = { ...sessions[0], questions: Array.from({ length: 200 }, (_, i) => ({ ...q(`p${i}`), correctAnswer: ['A', 'B', 'C', 'D'][i % 4] })) };
  sessions[1] = { ...sessions[1], questions: [{ ...q('c1'), subject: 'Chemistry' }] };
  const otherSubject = sessions[1];
  const before = sessions[0].questions;
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/services/pdf-questions': { fetchBankPage: async () => ({ questions: [], total: 0, hasMore: false }) },
  }, '\nexports.Browser = SubjectBrowser;');
  const render = () => h.render(h.exports.Browser, { session: sessions[0], subjects: ['Physics', 'Chemistry'], totalSelected: 201,
    onChange: next => { sessions = [next, sessions[1]]; }, onSubject: () => {}, onClose: () => {} });
  let tree = render();
  find(tree, 'Pressable', p => nodes({ props: { children: p.children } }).some(n => n.props?.children === 'View Selected >')).props.onPress(); tree = render();
  find(tree, 'Button', p => p.label === 'Reorder').props.onPress(); tree = render();
  find(tree, 'SelectedReorderList').props.onMove(0, 199); tree = render();
  find(tree, 'SelectedReorderList').props.onMove(150, 0); tree = render();
  find(tree, 'Button', p => p.label === 'Done').props.onPress(); tree = render();
  assert.equal(find(tree, 'SelectedReorderList'), undefined);
  assert.equal(sessions[1], otherSubject);
  assert.deepEqual(new Set(sessions[0].questions.map(q => q._id)), new Set(before.map(q => q._id)));
  assert.equal(sessions[0].questions.length, 200);
  const reopened = selection.selectSubjects(sessions, ['Physics', 'Chemistry'], base, 300);
  const final = selection.selectedQuestions(reopened);
  assert.deepEqual(final.slice(0, 200), sessions[0].questions);
  assert.equal(final[200], otherSubject.questions[0]);
  for (const question of final.slice(0, 200)) assert.equal(question, before.find(q => q._id === question._id));
  const row = find(tree, 'FlatList').props.renderItem({ item: final[0], index: 0 });
  assert.equal(row.props.index, 0);
  assert.equal(row.props.question.correctAnswer, final[0].correctAnswer);
});


test('Exam and Smart PDF requests preserve reordered question and answer-key pairs', () => {
  const h = harness('src/services/question-pdf.ts', {
    '@/services/api-client': {}, '@/services/apiService': {}, '@/services/pdf-library': {},
  }, '\nexports.requestBody = requestBody;');
  const questions = model.moveQuestion([
    { ...q('1'), questionText: 'First', correctAnswer: 'A' },
    { ...q('2'), questionText: 'Second', correctAnswer: 'C' },
    { ...q('3'), questionText: 'Third', correctAnswer: 'B' },
  ], 0, 2);
  for (const smart of [undefined, { theme: 'white' }]) {
    const body = JSON.parse(h.exports.requestBody({ questions, content: 'answers', smart }, 4));
    assert.deepEqual(body.questions.map(q => [q.questionText, q.correctAnswer]), [['Second', 'C'], ['Third', 'B'], ['First', 'A']]);
  }
});

test('filters: Topics stays when a chapter is picked, sources start unpicked, and Add at random says what it did', async () => {
  const LISTS = { total: 9, chapters: [{ name: 'Motion', count: 5 }, { name: 'Waves', count: 4 }], topics: [{ name: 'Velocity', chapter: 'Motion', count: 5 }, { name: 'Sound', chapter: 'Waves', count: 4 }], years: [] };
  // useLoad as the screen uses it for the lists: { key, data } for the key it is asked with.
  const listKeys = [];
  const kit = { usePalette: () => ({}), useLoad: (_load, deps) => { listKeys.push(deps[0]); return { data: { key: deps[0], data: LISTS } }; }, ...Object.fromEntries(['Button', 'DetailSheet', 'ErrorView', 'Field', 'Icon', 'Muted', 'Notice'].map(name => [name, name])) };
  const h = harness('src/screens/teacher/question-selection/subject-selector.tsx', {
    '@/components/kit': kit,
    '@/services/pdf-questions': {
      fetchBankOptions: async () => LISTS,
      fetchBankPage: async () => ({ questions: [], total: 9, hasMore: false }),
      fetchBankRandom: async (_body, count) => Array.from({ length: count }, (_, i) => q(`r${i}`)),
    },
  }, '\nexports.Browser = SubjectBrowser;');
  let session = selection.selectSubjects([], ['Physics'], base)[0];
  const render = () => h.render(h.exports.Browser, { session, subjects: ['Physics'], totalSelected: session.questions.length, onChange: next => { session = next; }, onSubject: () => {}, onClose: () => {} });
  let tree = render();

  // Sources: nothing picked by default, which means the whole bank.
  const sources = find(tree, 'MultiSelectDropdown', p => p.label === 'Question Sources');
  assert.deepEqual(Array.from(sources.props.selected), []);
  assert.equal(sources.props.placeholder, 'All questions');
  assert.equal(bankBody(session.scope).source, 'regular');
  assert.deepEqual(Array.from(find(tree, 'MultiSelectDropdown', p => p.label === 'Topics').props.options), ['Velocity', 'Sound']);

  // Picking a chapter keeps the Topics field, narrowed to that chapter; the lists are asked for with the same key.
  const before = listKeys.at(-1);
  find(tree, 'MultiSelectDropdown', p => p.label === 'Chapters / Topics').props.onSelect(['Motion']);
  tree = render();
  const topics = find(tree, 'MultiSelectDropdown', p => p.label === 'Topics');
  assert.ok(topics, 'the Topics field is still there');
  assert.deepEqual(Array.from(topics.props.options), ['Velocity']);
  assert.equal(listKeys.at(-1), before, 'the lists come from the subject and sources, not the chapters picked');
  assert.deepEqual(JSON.parse(before).chapters, []);

  // Sources can be picked and cleared again (back to all questions).
  find(tree, 'MultiSelectDropdown', p => p.label === 'Question Sources').props.onSelect(['PYQs']);
  assert.deepEqual(Array.from(session.scope.sources), ['pyq']);
  tree = render();
  find(tree, 'MultiSelectDropdown', p => p.label === 'Question Sources').props.onSelect([]);
  assert.deepEqual(Array.from(session.scope.sources), []);
  assert.equal(bankBody(session.scope).source, 'regular');

  // Question level: none picked means every level; picking sends the bank's values (Difficult is Hard).
  tree = render();
  const level = find(tree, 'MultiSelectDropdown', p => p.label === 'Question level');
  assert.deepEqual(Array.from(level.props.options), ['Easy', 'Medium', 'Difficult']);
  assert.equal(level.props.placeholder, 'All levels');
  assert.equal(bankBody(session.scope).levels, undefined);
  level.props.onSelect(['Easy', 'Difficult']);
  assert.deepEqual(Array.from(bankBody(session.scope).levels), ['Easy', 'Hard']);
  assert.deepEqual(JSON.parse(listKeys.at(-1)).levels, undefined, 'the lists don\'t reload for a level');

  // Questions and the number box only after Show questions; a filter change hides them again.
  tree = render();
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  find(tree, 'Button', p => p.label === 'Show questions').props.onPress(); tree = render();
  assert.ok(find(tree, 'Field', p => p.label === 'Number of questions'));
  find(tree, 'MultiSelectDropdown', p => p.label === 'Question level').props.onSelect(['Easy']);
  tree = render();
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  assert.ok(find(tree, 'Button', p => p.label === 'Show questions'));
  find(tree, 'Button', p => p.label === 'Show questions').props.onPress(); tree = render();

  // Select at random: once all are selected, only "4 questions selected" shows, not the box or its button.
  tree = render();
  find(tree, 'Field', p => p.label === 'Number of questions').props.onChangeText('4');
  tree = render();
  find(tree, 'Button', p => p.label === 'Select random questions').props.onPress();
  // While adding: a loading line instead of the box.
  tree = render();
  assert.ok(find(tree, 'ActivityIndicator'));
  assert.ok(find(tree, 'View', p => p.accessibilityLabel === 'Selecting 4 random questions'));
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  await new Promise(resolve => setImmediate(resolve));
  tree = render();
  assert.equal(session.questions.length, 4);
  assert.equal(find(tree, 'Notice', p => p.title === '4 questions selected').props.tone, 'success');
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions'), undefined);
  assert.equal(find(tree, 'Button', p => p.label === 'Select random questions'), undefined);
  // Edit brings the box back holding the number used; picking again asks Replace or Keep.
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Edit number of questions').props.onPress();
  tree = render();
  assert.equal(find(tree, 'Field', p => p.label === 'Number of questions').props.value, '4');
  find(tree, 'Field', p => p.label === 'Number of questions').props.onChangeText('6');
  find(render(), 'Button', p => p.label === 'Select random questions').props.onPress();
  tree = render();
  assert.ok(find(tree, 'Button', p => p.label === 'Keep selected · add 2 more'));
  find(tree, 'Pressable', p => p.accessibilityLabel === 'Cancel random selection').props.onPress();
  tree = render();
  // Changing the selection (here, a filter change and Show questions again) brings the box back.
  find(tree, 'MultiSelectDropdown', p => p.label === 'Question level').props.onSelect(['Medium']);
  find(render(), 'Button', p => p.label === 'Show questions').props.onPress();
  tree = render();
  assert.ok(find(tree, 'Field', p => p.label === 'Number of questions'));
  assert.equal(find(tree, 'Notice', p => p.title === '4 questions selected'), undefined);
});

test('every question card shows its level: Easy, Medium or Difficult', () => {
  const h = harness('src/screens/teacher/question-selection/question-card.tsx');
  const { levelOf, SelectionCard, SelectedQuestionRow } = h.exports;
  assert.equal(levelOf({ difficulty: 'Easy' }), 'Easy');
  assert.equal(levelOf({ difficulty: 'Medium' }), 'Medium');
  assert.equal(levelOf({ difficulty: 'Mid' }), 'Medium');
  assert.equal(levelOf({ difficulty: 'Hard' }), 'Difficult');
  assert.equal(levelOf({ difficulty: '' }), null);
  const card = h.render(SelectionCard, { question: { ...q('1'), difficulty: 'Hard' }, picked: false, disabled: false, onToggle() {}, onDetails() {} });
  assert.ok(nodes(card).some(n => n.type === h.exports.LevelTag), 'the card has a level tag');
  const row = h.render(SelectedQuestionRow, { question: q('2'), index: 0, onDetails() {} });
  assert.ok(nodes(row).some(n => n.type === h.exports.LevelTag), 'the selected row has one too');
});
