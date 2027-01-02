import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, memoryKV } from '../src/app.mjs';
import { PROVIDERS, ROUTES, envKeys, CATALOGUE_VERSION } from '../src/providers.mjs';
import { stripInvisibles, detectGuard, extractCompletionText, extractSseText, normaliseChatBody } from '../src/sanitise.mjs';

const ORIGIN = 'https://dictationb1.github.io';
const BARISKA_KEY = 'brk-test-bariskakey-0001-xyz';
const FALLBACK_KEY = 'fb-test-fallbackkey-0002-xyz';
const ENV = {
  ADMIN_TOKEN: 'test-admin-token-bariska',
  SESSION_ENC_KEY: 'test-vault-secret-bariska',
  BARISKA_API_KEY: BARISKA_KEY,
  FALLBACK_API_KEY: FALLBACK_KEY,
  RATE_CHAT_RPM: '500',
  RATE_CHAT_DAY: '5000'
};
const WATERMARK = '\uDB40\uDD00\uDB40\uDD01\uFE0F';

function providersForTest(overrides) {
  const list = PROVIDERS.map(p => Object.assign({}, p));
  const bar = list.find(p => p.id === 'bariska');
  Object.assign(bar, { minIntervalMs: 30, timeoutMs: 400, maxConcurrent: 1, hedge: false }, overrides || {});
  list.push({ id: 'fallback', label: 'Fallback Mock', baseUrl: 'https://fallback.test/v1', auth: 'bearer', capabilities: ['chat'], models: ['fb-1'], envKey: 'FALLBACK_API_KEY', sanitise: true, priority: 50, timeoutMs: 300 });
  return list;
}
const routes = { chat: ['bariska', 'fallback'], fast: ['bariska', 'fallback'], tts: [], stt: [] };

function req(app, method, path, body, headers) {
  return app.handle(new Request('https://proxy.test' + path, {
    method,
    headers: Object.assign({ origin: ORIGIN, 'content-type': 'application/json', 'x-sdp-device': 'test-device-1' }, headers || {}),
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body))
  }));
}
function okJson(content, model) {
  return new Response(JSON.stringify({ id: 'x', model: model || 'm', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
}
function okSse(content) {
  const chunk = 'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n';
  return new Response(chunk + 'data: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function chatBody(text, extra) {
  return Object.assign({ messages: [{ role: 'user', content: text || 'Say hello' }], stream: false, level: 'B1' }, extra || {});
}

test('catalogue: Bariska is a live-verified keyed fallback with only live-verified safe models', () => {
  assert.equal(CATALOGUE_VERSION, '3.1.0');
  /* Live proxy probe 2027-01-02: Bariska took 38.9 s (chat) / 26.0 s (words) and once
   * failed over to keyless, while Kitani answered in 0.8 s / 3.6 s. The fast keyed
   * chain therefore leads the route and Bariska follows as a verified fallback. */
  const bar = PROVIDERS.find(p => p.id === 'bariska');
  assert.ok(bar);
  assert.equal(bar.baseUrl, 'https://api.bariska.cloud/v1');
  assert.equal(bar.envKey, 'BARISKA_API_KEY');
  assert.equal(bar.hedge, false);
  assert.ok(bar.minIntervalMs >= 1000);
  assert.deepEqual(bar.models, ['glm-5.3-flash', 'gpt-6-luna', 'deepseek-v4.1-flash']);
  for (const bad of ['auto', 'model-nakal', 'deepseek-v4-1-flash-uncensored', 'subq-savant-1.5', 'deepseek-v4.1-flash-1214', 'gpt-6.1-sol', 'gpt-6.3-astra', 'nemochonk-nano', 'sensenova-6.9-flash']) {
    assert.equal(bar.models.indexOf(bad), -1, bad + ' must not be in the default catalogue');
  }
  assert.equal(bar.taskModels.chat, 'glm-5.3-flash');
  assert.equal(bar.taskModels.troubleshoot, 'gpt-6-luna');
  assert.equal(bar.taskModels.reasoning, 'deepseek-v4.1-flash');
  assert.ok(ROUTES.chat.indexOf('bariska') >= 0, 'bariska stays in the chat route as fallback');
  assert.ok(ROUTES.chat.indexOf('bariska') > ROUTES.chat.indexOf('kitani') && ROUTES.chat.indexOf('bariska') > ROUTES.chat.indexOf('inferway'), 'fast keyed providers come before Bariska');
  assert.deepEqual(Object.keys(envKeys(PROVIDERS, { BARISKA_API_KEY: BARISKA_KEY, ELEVENLABS_API_KEY: 'short' })), ['bariska']);
});

test('catalogue 3.1.0: Kitani, Xevo and Inferway are ordered keyed failover with only live-verified models', () => {
  const byId = (id) => PROVIDERS.find(p => p.id === id);
  const kit = byId('kitani'), xevo = byId('xevo'), inf = byId('inferway');
  assert.ok(kit && xevo && inf, 'all three keyed providers are in the catalogue');
  /* Kitani: live /models 200; paid models 402 and gpt-oss-20b 503, so only the two working models. */
  assert.equal(kit.baseUrl, 'https://api.kitani.ai/v1');
  assert.equal(kit.envKey, 'KITANI_API_KEY');
  assert.deepEqual(kit.models, ['qwen/qwen4-35b-a3b', 'qwen/qwen3.8-27b-uncensored']);
  for (const m of kit.models) assert.ok(kit.taskModels[m === 'qwen/qwen4-35b-a3b' ? 'chat' : 'troubleshoot'], 'taskModels maps to a catalogued model: ' + m);
  for (const task of ['chat', 'words', 'practice', 'troubleshoot', 'reasoning']) assert.ok(kit.models.includes(kit.taskModels[task]), 'kitani taskModels.' + task);
  assert.equal(kit.models.includes('openai/gpt-oss-20b'), false, '503 model must not be tried');
  /* Xevo: live base https://api.xevopay.ru/v1, 4 reasoning models. */
  assert.equal(xevo.baseUrl, 'https://api.xevopay.ru/v1');
  assert.equal(xevo.envKey, 'XEVO_API_KEY');
  assert.deepEqual(xevo.models, ['gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.3-astra']);
  for (const task of ['chat', 'words', 'practice', 'troubleshoot', 'reasoning']) assert.ok(xevo.models.includes(xevo.taskModels[task]), 'xevo taskModels.' + task);
  assert.equal(xevo.extraBody, undefined, 'Xevo rejects {"thinking":...} with 400, so no extraBody');
  /* Inferway: only the free-tier model; thinking disabled via extraBody. */
  assert.equal(inf.baseUrl, 'https://api.inferway.ai/v1');
  assert.equal(inf.envKey, 'INFERWAY_API_KEY');
  assert.deepEqual(inf.models, ['qwen/qwen4-35b-a3b-uncensored']);
  assert.equal(inf.extraBody && inf.extraBody.thinking && inf.extraBody.thinking.type, 'disabled');
  for (const task of ['chat', 'words', 'practice', 'troubleshoot', 'reasoning']) assert.equal(inf.taskModels[task], 'qwen/qwen4-35b-a3b-uncensored');
  /* Keyed failover is strictly sequential (hedge:false, <=15 s each) so the task model is honoured and no request races three keys. */
  for (const [name, p] of [['kitani', kit], ['xevo', xevo], ['inferway', inf]]) {
    assert.equal(p.hedge, false, name + ' must not be hedged/raced');
    assert.ok(Number(p.timeoutMs) > 0 && Number(p.timeoutMs) <= 15000, name + ' timeout fits the 45 s deadline');
  }
  /* Order by live latency: Kitani 10 → Xevo 20 → Inferway 30 → Bariska 40 → Groq 50 … */
  assert.ok(kit.priority < xevo.priority && xevo.priority < inf.priority && inf.priority < byId('bariska').priority && byId('bariska').priority < byId('groq').priority, 'priority order');
  for (const r of ['chat', 'fast']) {
    assert.deepEqual(ROUTES[r].slice(0, 4), ['kitani', 'xevo', 'inferway', 'bariska'], 'ROUTES.' + r + ' order');
    for (const id of ['bariska', 'kitani', 'xevo', 'inferway']) assert.ok(ROUTES[r].indexOf(id) >= 0, id + ' in ROUTES.' + r);
  }
  assert.equal(ROUTES.chat.indexOf('inferway') < ROUTES.chat.indexOf('openrouter'), true);
  /* Keys come from env only; none is embedded in the catalogue source. */
  const keys = envKeys(PROVIDERS, { KITANI_API_KEY: 'test-kitani-key-0001', XEVO_API_KEY: 'test-xevo-key-0002', INFERWAY_API_KEY: 'test-inferway-key-0003' });
  assert.deepEqual(Object.keys(keys).sort(), ['inferway', 'kitani', 'xevo']);
});

test('sanitiser: invisible watermark chars are stripped and guard banners detected', () => {
  assert.equal(stripInvisibles('Hello' + WATERMARK + ' learner' + '\u200B'), 'Hello learner');
  assert.equal(detectGuard('PATTERN WATCHER: you are under watch'), true);
  assert.equal(detectGuard('PENGUMUMAN DARI ADMIN: promo'), true);
  assert.equal(detectGuard('BARISKA_GUARD_ESCALATED'), true);
  assert.equal(detectGuard('Respons dari upstream kosong'), true);
  assert.equal(detectGuard('Hello! I am your British English tutor.'), false);
  assert.equal(extractCompletionText('{"choices":[{"message":{"content":"hi"}}]}').text, 'hi');
  assert.equal(extractCompletionText('<html>oops</html>').error, 'bad_json');
  assert.equal(extractSseText('data: {"choices":[{"delta":{"content":"Hel').error, 'bad_sse');
  assert.equal(extractSseText('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n').text, 'Hi');
  const norm = normaliseChatBody(JSON.stringify({ choices: [{ message: { content: 'Clean reply' + WATERMARK } }] }), 'application/json', 'glm-5.3-flash');
  assert.equal(norm.clean, 'Clean reply');
  assert.equal(JSON.parse(norm.text).choices[0].message.content, 'Clean reply');
  assert.equal(normaliseChatBody(JSON.stringify({ choices: [{ message: { content: 'PATTERN WATCHER says hi' } }] }), 'application/json', 'm').error, 'guard_banner');
});

test('env secret key: Bariska is usable without a vault entry; the raw key never leaves the proxy', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, auth: init.headers.authorization || '' });
    return okJson('Hello learner.' + WATERMARK, 'glm-5.3-flash');
  };
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest(), routes });
  const health = await (await req(app, 'GET', '/health')).text();
  assert.equal(health.includes(BARISKA_KEY), false);
  assert.equal(health.includes(FALLBACK_KEY), false);
  const hb = JSON.parse(health);
  assert.equal(hb.defaultProvider, 'bariska');
  assert.equal(hb.providers.find(p => p.id === 'bariska').hasKey, true);
  assert.equal(hb.providers.find(p => p.id === 'bariska').usable, true);

  const adm = await (await req(app, 'GET', '/api/admin/providers', undefined, { 'x-admin-token': ENV.ADMIN_TOKEN })).text();
  assert.equal(adm.includes(BARISKA_KEY), false);
  const ab = JSON.parse(adm);
  assert.equal(ab.keySources.bariska.env, 1);
  assert.equal(ab.masked.bariska.length, 1);
  assert.match(ab.masked.bariska[0], /^brk-…/);
  assert.deepEqual(ab.envKeyProviders.sort(), ['bariska', 'fallback']);

  const res = await req(app, 'POST', '/api/chat', chatBody('Say hello'));
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(text.includes(BARISKA_KEY), false);
  assert.equal(res.headers.get('x-pool-provider'), 'bariska');
  assert.equal(res.headers.get('x-pool-model'), 'glm-5.3-flash');
  assert.equal(JSON.parse(text).choices[0].message.content, 'Hello learner.');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, 'Bearer ' + BARISKA_KEY);
  assert.match(calls[0].url, /^https:\/\/api\.bariska\.cloud\/v1\/chat\/completions$/);
});

test('task routing picks the verified default model for each task', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push(body.model);
    assert.equal(body.stream, false, 'Buffered providers must not request SSE');
    return okJson('ok', body.model);
  };
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest(), routes });
  for (const [task, model] of [['chat', 'glm-5.3-flash'], ['words', 'glm-5.3-flash'], ['practice', 'glm-5.3-flash'], ['troubleshoot', 'gpt-6-luna'], ['reasoning', 'deepseek-v4.1-flash']]) {
    const res = await req(app, 'POST', '/api/chat', chatBody('hello', { task }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-pool-model'), model, task);
    assert.equal(res.headers.get('x-pool-task'), task);
  }
  assert.deepEqual(seen, ['glm-5.3-flash', 'glm-5.3-flash', 'glm-5.3-flash', 'gpt-6-luna', 'deepseek-v4.1-flash']);
});

test('guard banner from Bariska is treated as a failure and fails over without leaking the banner', async () => {
  let bariskaCalls = 0, fallbackCalls = 0;
  const fetchImpl = async (url) => {
    if (url.indexOf('bariska') >= 0) { bariskaCalls++; return okJson('PATTERN WATCHER: stop probing, you are being watched.'); }
    fallbackCalls++;
    return okJson('Fallback answer.');
  };
  const kv = memoryKV();
  const app = createApp({ env: ENV, kv, fetchImpl, providers: providersForTest(), routes });
  const res = await req(app, 'POST', '/api/chat', chatBody('hi'));
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-pool-provider'), 'fallback');
  assert.equal(text.includes('PATTERN'), false);
  assert.equal(JSON.parse(text).choices[0].message.content, 'Fallback answer.');
  assert.equal(bariskaCalls, 1, 'after a guard banner the breaker opens: sibling Bariska models are not tried');
  assert.equal(fallbackCalls, 1);
  const st = JSON.parse(await kv.get('pool:state'));
  assert.ok(st.providers.bariska.openUntil > Date.now());
  /* Next request inside the open window goes straight to the fallback. */
  const res2 = await req(app, 'POST', '/api/chat', chatBody('hi again'));
  assert.equal(res2.status, 200);
  assert.equal(res2.headers.get('x-pool-provider'), 'fallback');
  assert.equal(bariskaCalls, 1);
});

const failureCases = [
  ['401 bad key', async () => new Response('{"error":"invalid api key"}', { status: 401 }), 401],
  ['402 out of credits', async () => new Response('{"error":"insufficient_credits"}', { status: 402 }), 402],
  ['403 forbidden', async () => new Response('forbidden', { status: 403 }), 403],
  ['404 unknown model', async () => new Response('no such model', { status: 404 }), 404],
  ['429 rate limited', async () => new Response('slow down', { status: 429, headers: { 'retry-after': '30' } }), 429],
  ['500 server error', async () => new Response('boom', { status: 500 }), 500],
  ['503 paused', async () => new Response('{"error":"service_paused"}', { status: 503 }), 503],
  ['timeout', async (url, init) => new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('aborted'))); }), 0],
  ['bad JSON body', async () => new Response('<html>gateway</html>', { status: 200, headers: { 'content-type': 'text/html' } }), 502],
  ['cut-off SSE', async () => new Response('data: {"choices":[{"delta":{"content":"Hel', { status: 200, headers: { 'content-type': 'text/event-stream' } }), 502],
  ['empty reply', async () => okJson('   '), 502]
];

for (const [name, bariskaReply] of failureCases) {
  test('failover on ' + name + ' → fallback answers', async () => {
    let fallbackCalls = 0;
    const fetchImpl = async (url, init) => {
      if (url.indexOf('bariska') >= 0) return bariskaReply(url, init);
      fallbackCalls++;
      return okJson('Fallback after ' + name + '.');
    };
    const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest({ minIntervalMs: 0 }), routes });
    const res = await req(app, 'POST', '/api/chat', chatBody('hello'));
    const text = await res.text();
    assert.equal(res.status, 200, name);
    assert.equal(res.headers.get('x-pool-provider'), 'fallback', name);
    assert.equal(JSON.parse(text).choices[0].message.content, 'Fallback after ' + name + '.');
    assert.equal(fallbackCalls, 1);
    assert.equal(text.includes('boom'), false);
  });
}

test('when every provider fails the proxy answers 503 with a sanitised attempts summary (no upstream bodies, no keys)', async () => {
  const fetchImpl = async (url) => {
    if (url.indexOf('bariska') >= 0) return new Response('secret-ish upstream detail', { status: 500 });
    return new Response('fallback down too', { status: 500 });
  };
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest({ minIntervalMs: 0 }), routes });
  const res = await req(app, 'POST', '/api/chat', chatBody('hello'));
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.equal(text.includes('secret-ish'), false);
  assert.equal(text.includes(BARISKA_KEY), false);
  const body = JSON.parse(text);
  assert.equal(body.error, 'pool_exhausted');
  assert.ok(Array.isArray(body.attempts) && body.attempts.length >= 2);
  assert.ok(body.attempts.every(a => Object.keys(a).sort().join(',') === 'provider,status'));
});

test('paced provider: consecutive requests wait for the slot instead of skipping or racing Bariska', async () => {
  const stamps = [];
  let fallbackCalls = 0;
  const fetchImpl = async (url, init) => {
    if (url.indexOf('bariska') >= 0) {
      stamps.push(Date.now());
      await new Promise(r => setTimeout(r, 15));
      return okJson('ok ' + stamps.length);
    }
    fallbackCalls++;
    return okJson('fallback');
  };
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest({ minIntervalMs: 90 }), routes });
  const r1 = await req(app, 'POST', '/api/chat', chatBody('one'));
  assert.equal(r1.headers.get('x-pool-provider'), 'bariska');
  const r2 = await req(app, 'POST', '/api/chat', chatBody('two'));
  assert.equal(r2.headers.get('x-pool-provider'), 'bariska');
  assert.equal(fallbackCalls, 0);
  assert.equal(stamps.length, 2);
  const gap = stamps[1] - stamps[0];
  assert.ok(gap >= 85, 'expected ≥ ~90 ms between Bariska calls, got ' + gap + ' ms');
});

test('no hedging: a slow Bariska reply is never raced with the fallback provider', async () => {
  let fallbackCalls = 0;
  const fetchImpl = async (url) => {
    if (url.indexOf('bariska') >= 0) { await new Promise(r => setTimeout(r, 120)); return okJson('slow but fine'); }
    fallbackCalls++;
    return okJson('fallback');
  };
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest({ minIntervalMs: 0 }), routes });
  const res = await req(app, 'POST', '/api/chat', chatBody('hello', { stream: true }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-pool-provider'), 'bariska');
  assert.equal(res.headers.get('x-pool-streamed'), '0', 'buffered provider returns sanitised JSON, not raw SSE');
  assert.equal(fallbackCalls, 0);
  assert.equal(JSON.parse(await res.text()).choices[0].message.content, 'slow but fine');
});

test('SSE upstream body is still accepted, sanitised and returned as clean JSON', async () => {
  const fetchImpl = async (url) => (url.indexOf('bariska') >= 0 ? okSse('Streamed answer.' + WATERMARK) : okJson('fallback'));
  const app = createApp({ env: ENV, kv: memoryKV(), fetchImpl, providers: providersForTest({ minIntervalMs: 0 }), routes });
  const res = await req(app, 'POST', '/api/chat', chatBody('hello', { stream: true }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-pool-provider'), 'bariska');
  const body = JSON.parse(await res.text());
  assert.equal(body.choices[0].message.content, 'Streamed answer.');
  assert.equal(body._sdp.sanitised, true);
});

test('401 cools the Bariska key so later requests skip it; admin can delete a vault key', async () => {
  let bariskaCalls = 0;
  const fetchImpl = async (url, init) => {
    if (url.endsWith('/models')) return new Response('{"data":[{"id":"glm-5.3-flash"},{"id":"gpt-6-luna"}]}', { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.indexOf('bariska') >= 0) { bariskaCalls++; return new Response('unauthorised', { status: 401 }); }
    return okJson('fallback ok');
  };
  const kv = memoryKV();
  const app = createApp({ env: Object.assign({}, ENV, { BARISKA_API_KEY: '' }), kv, fetchImpl, providers: providersForTest({ minIntervalMs: 0 }), routes });
  /* no env key → save one through the vault (validated with GET /models) */
  const put = await req(app, 'PUT', '/api/admin/providers/bariska/keys', { key: BARISKA_KEY }, { 'x-admin-token': ENV.ADMIN_TOKEN });
  assert.equal(put.status, 200);
  const putBody = await put.json();
  assert.equal(putBody.status, 'saved');
  assert.equal(JSON.stringify(putBody).includes(BARISKA_KEY), false);
  const vaultRaw = await kv.get('vault:keys');
  assert.equal(String(vaultRaw).includes(BARISKA_KEY), false, 'vault blob must be encrypted');
  const r1 = await req(app, 'POST', '/api/chat', chatBody('hi'));
  assert.equal(r1.headers.get('x-pool-provider'), 'fallback');
  assert.equal(bariskaCalls, 1);
  const r2 = await req(app, 'POST', '/api/chat', chatBody('again'));
  assert.equal(r2.headers.get('x-pool-provider'), 'fallback');
  assert.equal(bariskaCalls, 1, 'key is cooling down after 401');
  const del = await req(app, 'DELETE', '/api/admin/providers/bariska/keys', undefined, { 'x-admin-token': ENV.ADMIN_TOKEN });
  assert.equal(del.status, 200);
  assert.equal((await del.json()).status, 'deleted');
});

test('admin: rejecting an invalid Bariska key never echoes it; models refresh stores live list', async () => {
  let mode = 'invalid';
  const fetchImpl = async (url, init) => {
    if (url.endsWith('/models')) {
      if (mode === 'invalid') return new Response('{"error":"bad key"}', { status: 401 });
      return new Response('{"data":[{"id":"glm-5.3-flash"},{"id":"gpt-6-luna"},{"id":"deepseek-v4.1-flash"}]}', { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return okJson('x');
  };
  const kv = memoryKV();
  const app = createApp({ env: Object.assign({}, ENV, { BARISKA_API_KEY: '' }), kv, fetchImpl, providers: providersForTest(), routes });
  const badKey = 'sk-this-key-is-invalid-1234567890';
  const bad = await req(app, 'PUT', '/api/admin/providers/bariska/keys', { key: badKey }, { 'x-admin-token': ENV.ADMIN_TOKEN });
  assert.equal(bad.status, 422);
  const badText = await bad.text();
  assert.equal(badText.includes(badKey), false);
  assert.equal(JSON.parse(badText).status, 'invalid');
  const v = await APPmasked(app);
  assert.deepEqual(v.masked.bariska, []);
  mode = 'ok';
  const good = await req(app, 'PUT', '/api/admin/providers/bariska/keys', { key: BARISKA_KEY }, { 'x-admin-token': ENV.ADMIN_TOKEN });
  assert.equal(good.status, 200);
  const ref = await req(app, 'POST', '/api/admin/providers/bariska/models/refresh', {}, { 'x-admin-token': ENV.ADMIN_TOKEN });
  assert.equal(ref.status, 200);
  const rb = await ref.json();
  assert.equal(rb.models.length, 3);
  assert.equal(JSON.stringify(rb).includes(BARISKA_KEY), false);
  const audit = await (await req(app, 'GET', '/api/admin/audit', undefined, { 'x-admin-token': ENV.ADMIN_TOKEN })).text();
  assert.equal(audit.includes(BARISKA_KEY), false, 'audit log must never contain a key');
  assert.equal(audit.includes(badKey), false);
});

async function APPmasked(app) {
  const r = await req(app, 'GET', '/api/admin/providers', undefined, { 'x-admin-token': ENV.ADMIN_TOKEN });
  return r.json();
}
