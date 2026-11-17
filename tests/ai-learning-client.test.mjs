import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the actual TypeScript client with only platform/config dependencies
// replaced. No native runtime or application credentials are needed.
function loadClient(demo, fetch) {
  function load(path, dependencies) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    const exports = {};
    vm.runInNewContext(outputText, {
      exports, require: name => {
        if (!(name in dependencies)) throw Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
      }, fetch, AbortController, setTimeout, clearTimeout,
    });
    return exports;
  }
  const api = load('../src/services/api-client.ts', {
    '@/services/load-cache': { clearLoadCache() {} },
    '@/services/apiService': { API_BASE_URL: 'http://127.0.0.1:3001/api' },
    '@/services/workspace': { WORKSPACE_HEADER: 'x-workspace' },
  });
  const learning = load('../src/features/ai-learning/api.ts', {
    '@/services/api-client': api, './config': { localLearningDemo: demo },
  });
  return { ...api, ...learning };
}

test('personal learning uses the existing authenticated client and rejects arbitrary selection', async () => {
  let calls = 0;
  const client = loadClient(false, async (url, options) => {
    calls++;
    assert.equal(url, 'http://127.0.0.1:3001/api/ai-learning/me/profile');
    assert.equal(options.headers.Authorization, 'Bearer test-user-session');
    return Response.json({ personal: true });
  });
  client.setApiToken('test-user-session');
  assert.equal((await client.labGet('students/me/profile', new AbortController().signal)).personal, true);
  await assert.rejects(client.labGet('students/synthetic-01/profile', new AbortController().signal), /only in local development/);
  await assert.rejects(client.labGet('students', new AbortController().signal), /only in local development/);
  assert.equal(calls, 1);
});

test('local demonstrations obtain a runtime session without sending the real login', async () => {
  const calls = [];
  const client = loadClient(true, async (url, options) => {
    calls.push(url);
    if (url.endsWith('/demo/session')) {
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['X-AI-Learning-Local'], '1');
      assert.equal(options.headers.Authorization, undefined);
      return Response.json({ token: 'test-demo-session', expiresAt: Date.now() + 60000 });
    }
    assert.equal(options.headers.Authorization, 'Bearer test-demo-session');
    return Response.json({ students: [] });
  });
  client.setApiToken('test-real-session');
  await client.labGet('students', new AbortController().signal);
  await client.labGet('students/synthetic-01/profile', new AbortController().signal);
  assert.equal(calls.filter(url => url.endsWith('/demo/session')).length, 1);
  assert(calls.every(url => url.startsWith('http://127.0.0.1:3001/api/ai-learning/')));
});

test('an expired demo session can be retried without signing out the real account', async () => {
  let sessions = 0, expired = 0, fail = true;
  const client = loadClient(true, async url => {
    if (url.endsWith('/demo/session')) {
      sessions++;
      return Response.json({ token: 'demo', expiresAt: Date.now() + 60000 });
    }
    return fail ? Response.json({ error: 'Open the local synthetic demo again.' }, { status: 401 }) : Response.json({ students: [] });
  });
  client.setApiToken('real'); client.setOnLoginExpired(() => expired++);
  await assert.rejects(client.labGet('students', new AbortController().signal), /Open the local/);
  fail = false;
  await client.labGet('students', new AbortController().signal);
  assert.equal(sessions, 2); assert.equal(expired, 0);
});

test('normal login expiry and existing request bodies keep their original behavior', async () => {
  let expired = 0;
  const client = loadClient(false, async (_url, options) => {
    assert.equal(options.method, 'PATCH');
    assert.equal(options.body, '{"value":1}');
    assert.equal(options.headers['x-workspace'], 'teacher');
    return Response.json({ error: 'Session expired' }, { status: 401 });
  });
  client.setApiToken('test-session'); client.setApiWorkspace('teacher'); client.setOnLoginExpired(() => expired++);
  await assert.rejects(client.api('/existing', { method: 'PATCH', body: { value: 1 } }), /Session expired/);
  assert.equal(expired, 1);
});

test('changing learning views cancels the underlying authenticated request', async () => {
  let signal;
  const client = loadClient(false, async (_url, options) => {
    signal = options.signal;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted'))));
  });
  const cancel = new AbortController();
  const pending = client.labGet('students/me/history', cancel.signal);
  cancel.abort();
  await assert.rejects(pending);
  assert.equal(signal.aborted, true);
});

test('in a local demo build a signed-in student still uses their own login, never the demo session', async () => {
  const calls = [];
  const client = loadClient(true, async (url, options) => {
    calls.push({ url, options });
    return Response.json({ personal: true });
  });
  client.setApiToken('test-real-session');
  await client.labGet('students/me/companion', new AbortController().signal);
  await client.labExplain('me', 'cell-1', 'simpler');
  assert(calls.every(c => c.url.startsWith('http://127.0.0.1:3001/api/ai-learning/me/')), 'personal paths only');
  assert(calls.every(c => c.options.headers.Authorization === 'Bearer test-real-session'));
  assert(!calls.some(c => c.url.endsWith('/demo/session')), 'no demo session for a real student');
  assert.equal(calls[1].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[1].options.body), { cell: 'cell-1', mode: 'simpler' });
});

test('a server failure reaches the screen as a readable error, not a crash', async () => {
  const client = loadClient(false, async () => Response.json({ error: 'Study explanations are not available right now.' }, { status: 503 }));
  client.setApiToken('test-real-session');
  await assert.rejects(client.labExplain('me', 'cell-1', 'example'), /not available right now/);
});
