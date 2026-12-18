import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Renders the real root layout with platform pieces replaced. The fake useAuth throws exactly like the
// real one when it runs outside an AuthProvider, and the fake Stack renders the signed-in `index`
// route underneath, which is what stays in the history when Student Home pushes /ai-learning.
function load(path, deps) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => { assert(key in deps, `Unexpected dependency: ${key}`); return deps[key]; } });
  return exports;
}

function harness({ demo = false, segment = 'index', status = 'ready', user = { id: 'u1', role: 'student' } } = {}) {
  let authScope = 0;
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }), useEffect() {} };
  const useAuth = () => {
    if (!authScope) throw new Error('useAuth must be used within an AuthProvider');
    return { status, user, retry() {}, signOut() {} };
  };
  const IndexRoute = () => { useAuth(); return null; }; // the signed-in tabs route
  const Stack = () => ({ type: 'Stack', props: { children: [{ type: IndexRoute, props: {} }] } });
  const tag = name => name;
  const layout = load('../src/app/_layout.tsx', {
    react: React,
    'react-native': { ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: x => x }, View: 'View' },
    'expo-router': { DarkTheme: {}, DefaultTheme: {}, Stack, ThemeProvider: tag('ThemeProvider'), useSegments: () => [segment] },
    'expo-splash-screen': { preventAutoHideAsync() {}, hideAsync: async () => {} },
    '@/hooks/use-color-scheme': { useColorScheme: () => 'light' },
    '@/context/appearance-context': { AppearanceProvider: tag('AppearanceProvider') },
    '@/context/auth-context': { AuthProvider: tag('AuthProvider'), useAuth },
    '@/features/ai-learning/config': { localLearningDemo: demo },
    '@/context/tab-context': { TabProvider: tag('TabProvider'), useTabNavigation: () => ({ goToTab() {} }) },
    '@/constants/theme': { getPalette: () => ({}) },
    '@/components/states': { ToastProvider: tag('ToastProvider') },
    '@/design/fonts': { useAppFonts: () => true },
    '@/design/scope': { DesignProvider: tag('DesignProvider'), designForRole: role => role, plainForRole: role => role !== 'student' },
    '@/engagement/engagement-provider': { EngagementProvider: tag('EngagementProvider') },
    '@/hooks/use-tab-bar-height': { useTabBarHeight: () => 0 },
    '@/components/animated-icon': { AnimatedSplashOverlay: () => null },
    '@/navigation/role-tabs': { tabsFor: () => [] },
    '@/services/notifications': { onNotificationTap: () => () => {} },
    '@/screens/tuition/people-nav': { showStudents() {} },
    '@/screens/student/tests-nav': { openTestFromNotification() {} },
    '@/screens/join-tuition-screen': { JoinTuitionScreen: tag('JoinTuitionScreen') },
    '@/screens/verify-email-screen': { VerifyEmailScreen: tag('VerifyEmailScreen') },
    '@/screens/force-password-change': { ForcePasswordChangeScreen: tag('ForcePasswordChangeScreen') },
    '@/screens/login-screen': { LoginScreen: tag('LoginScreen'), UnreachableScreen: tag('UnreachableScreen') },
  });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (!node || typeof node !== 'object') return [];
    if (typeof node.type === 'function') return flatten(node.type(node.props));
    if (node.type === 'AuthProvider') {
      authScope++;
      try { return [node, ...flatten(node.props.children)]; } finally { authScope--; }
    }
    return [node, ...flatten(node.props.children)];
  }
  return { names: () => flatten(layout.default()).map(n => n.type), root: () => layout.default(), bare: () => flatten({ type: Stack, props: {} }) };
}

test('a signed-in student can open AI Learning from Student Home: the signed-in route still sits under AuthProvider', () => {
  for (const demo of [false, true]) {
    const names = harness({ demo, segment: 'ai-learning' }).names(); // throws if useAuth runs outside AuthProvider
    assert(names.includes('Stack'));
    assert(names.includes('EngagementProvider'), 'the normal student shell is kept');
    assert(!names.includes('LoginScreen'));
  }
});

test('the harness detects the original failure: the signed-in route outside AuthProvider throws', () => {
  // This is what the old root-level bypass produced: a bare Stack with `index` still beneath it.
  assert.throws(() => harness({ demo: true, segment: 'ai-learning' }).bare(), /useAuth must be used within an AuthProvider/);
});

test('direct AI Learning navigation is allowed without a login only for local synthetic demos', () => {
  const demo = harness({ demo: true, segment: 'ai-learning', user: null }).names();
  assert(demo.includes('Stack') && !demo.includes('LoginScreen'));
  const production = harness({ demo: false, segment: 'ai-learning', user: null }).names();
  assert(production.includes('LoginScreen') && !production.includes('Stack'), 'release builds never bypass login');
  const elsewhere = harness({ demo: true, segment: 'index', user: null }).names();
  assert(elsewhere.includes('LoginScreen') && !elsewhere.includes('Stack'), 'only the AI Learning route is exempt');
});

test('an unreachable backend keeps its recovery screen except on a local demo route', () => {
  assert(harness({ status: 'unreachable', segment: 'index' }).names().includes('UnreachableScreen'));
  assert(harness({ status: 'unreachable', demo: false, segment: 'ai-learning' }).names().includes('UnreachableScreen'));
  assert(harness({ status: 'unreachable', demo: true, segment: 'ai-learning' }).names().includes('Stack'));
});

test('login gating and roles are unchanged: unverified, forced-password and signed-in states', () => {
  assert(harness({ user: null }).names().includes('LoginScreen'));
  assert(harness({ user: { id: 'u', role: null, emailVerified: false } }).names().includes('VerifyEmailScreen'));
  assert(harness({ user: { id: 'u', role: null, emailVerified: true } }).names().includes('JoinTuitionScreen'));
  assert(harness({ user: { id: 'u', role: 'student', mustChangePassword: true } }).names().includes('ForcePasswordChangeScreen'));
  for (const role of ['student', 'teacher', 'admin']) assert(harness({ user: { id: 'u', role } }).names().includes('TabProvider'), role);
  assert(!harness({ user: { id: 'u', role: 'teacher' } }).names().includes('EngagementProvider'), 'student progress stays student-only');
});

test('navigating into AI Learning never swaps the provider tree, so auth state is not reset', () => {
  const label = t => typeof t === 'function' ? t.name : t;
  const shape = segment => { const r = harness({ demo: true, segment }).root(); return [r.type, r.props.children[0].type, r.props.children[0].props.children[0].type].map(label); };
  assert.deepEqual(shape('ai-learning'), shape('index'));
  assert.deepEqual(shape('ai-learning'), ['AppearanceProvider', 'AuthProvider', 'NavigationShell']);
});
