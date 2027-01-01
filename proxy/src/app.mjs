/* Framework-neutral request handler for the Smart Dictation AI proxy.
 * Runs unchanged on Cloudflare Workers and on Node 18+ (proxy/dev-server.mjs).
 *
 * Endpoints
 *   GET  /health
 *   GET  /api/models
 *   POST /api/chat            (streaming or JSON)
 *   POST /api/tts
 *   GET  /api/admin/providers (admin token)
 *   PUT  /api/admin/providers/:id/keys
 *   DELETE /api/admin/providers/:id/keys
 *   POST /api/admin/providers/:id/test
 *   POST /api/admin/providers/:id/models/refresh
 *   PATCH /api/admin/providers/:id
 *   GET  /api/admin/audit
 */

import { PROVIDERS, ROUTES, CATALOGUE_VERSION, providerById, envKeys } from './providers.mjs';
import { Pool, PoolError } from './pool.mjs';
import { sanitiseChatBody, sanitiseTtsBody, LIMITS } from './guard.mjs';
import { encryptJson, decryptJson, sha256hex, timingSafeEqual, maskKey } from './crypto.mjs';

const SERVICE_VERSION = '3.0.0';
const DEFAULT_ORIGINS = ['https://dictationb1.github.io', 'https://dictationb1.web.app', 'https://dictationb1.firebaseapp.com'];

export function memoryKV() {
  const m = new Map();
  return {
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    _map: m
  };
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, extra)
  });
}

function corsHeaders(origin, env) {
  const configured = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const allowAll = env.ALLOW_LOCAL_DEV === '1';
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '');
  const allowed = configured.length ? configured : DEFAULT_ORIGINS;
  if (!origin) return { 'access-control-allow-origin': '*' };
  if (allowed.indexOf(origin) >= 0 || (allowAll && local)) {
    return {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'content-type, x-admin-token, x-sdp-device',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-max-age': '600',
      vary: 'Origin'
    };
  }
  return null;
}

export function createApp(opts = {}) {
  const env = opts.env || {};
  const store = opts.kv || memoryKV();
  const fetchImpl = opts.fetchImpl || ((...a) => fetch(...a));
  const catalogue = opts.providers || PROVIDERS;
  const routes = opts.routes || ROUTES;
  const now = opts.now || (() => Date.now());

  function providerCfg(id) { return catalogue.find(p => p.id === id) || providerById(id); }
  function adminToken() { return env.ADMIN_TOKEN || ''; }
  function vaultSecret() { return env.SESSION_ENC_KEY || ''; }

  async function readJson(req, limit) {
    const cl = Number(req.headers.get('content-length') || 0);
    if (cl && cl > limit) return { error: 'body_too_large', status: 413 };
    let text;
    try { text = await req.text(); } catch (e) { return { error: 'body_unreadable', status: 400 }; }
    if (text.length > limit) return { error: 'body_too_large', status: 413 };
    try {
      const obj = JSON.parse(text || '{}');
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { error: 'invalid_json', status: 400 };
      return { obj };
    } catch (e) { return { error: 'invalid_json', status: 400 }; }
  }

  async function loadVaultKeys() {
    const raw = await store.get('vault:keys');
    if (!raw) return {};
    if (!vaultSecret()) throw new Error('vault_unconfigured');
    return await decryptJson(vaultSecret(), JSON.parse(raw));
  }

  async function saveVaultKeys(obj) {
    if (!vaultSecret()) throw new Error('vault_unconfigured');
    const blob = await encryptJson(vaultSecret(), obj);
    await store.put('vault:keys', JSON.stringify(blob));
  }

  async function loadState() {
    const raw = await store.get('pool:state');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  async function saveState(state) {
    try { await store.put('pool:state', JSON.stringify(state)); } catch (e) {}
  }
  async function loadOverrides() {
    const raw = await store.get('config:overrides');
    if (!raw) return {};
    try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
  }

  async function makePool() {
    const vault = await loadVaultKeys();
    const fromEnv = envKeys(catalogue, env);
    const keys = {};
    const ids = Object.keys(vault).concat(Object.keys(fromEnv)).filter((v, i, a) => a.indexOf(v) === i);
    for (const pid of ids) {
      const list = (Array.isArray(vault[pid]) ? vault[pid] : []).slice();
      for (const ek of (fromEnv[pid] || [])) if (list.indexOf(ek) < 0) list.push(ek);
      keys[pid] = [];
      for (const k of list) keys[pid].push({ fp: (await sha256hex(k)).slice(0, 24), value: k });
    }
    return new Pool({
      providers: catalogue, routes, fetchImpl,
      keys, state: await loadState(), overrides: await loadOverrides(),
      log: (ev) => { if (env.DEBUG === '1') console.log(JSON.stringify(ev)); }
    });
  }

  async function audit(action, detail) {
    try {
      const raw = await store.get('audit');
      let list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      list.unshift(Object.assign({ at: new Date(now()).toISOString(), action }, detail || {}));
      await store.put('audit', JSON.stringify(list.slice(0, 80)));
    } catch (e) {}
  }

  function isAdmin(req) {
    const token = adminToken();
    if (!token) return false;
    return timingSafeEqual(req.headers.get('x-admin-token') || '', token);
  }

  async function validateKey(id, key) {
    const cfg = providerCfg(id);
    if (!cfg) return { status: 'unknown_provider' };
    const headers = {};
    if (cfg.auth === 'bearer') headers.authorization = 'Bearer ' + key;
    else if (cfg.auth === 'xi-api-key') headers['xi-api-key'] = key;
    const started = now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('timeout'), 8000);
    try {
      const res = await fetchImpl(cfg.baseUrl + '/models', { method: 'GET', headers, signal: ctrl.signal });
      clearTimeout(timer);
      const ms = now() - started;
      if (res.ok) {
        let models = [];
        try {
          const data = await res.json();
          const arr = Array.isArray(data && data.data) ? data.data : (Array.isArray(data) ? data : []);
          models = arr.map(m => m && (m.id || m.name)).filter(Boolean).slice(0, 60);
        } catch (e) {}
        return { status: 'valid', ms, models };
      }
      if (res.status === 401 || res.status === 403) return { status: 'invalid', httpStatus: res.status, ms };
      return { status: 'unreachable', httpStatus: res.status, ms };
    } catch (e) {
      clearTimeout(timer);
      return { status: 'unreachable', httpStatus: 0, ms: now() - started, error: String(e && e.message || 'network').slice(0, 80) };
    }
  }

  async function rateLimit(request, kind) {
    const limits = {
      chat: { rpm: Number(env.RATE_CHAT_RPM || 12), day: Number(env.RATE_CHAT_DAY || 240) },
      tts: { rpm: Number(env.RATE_TTS_RPM || 6), day: Number(env.RATE_TTS_DAY || 60) }
    }[kind];
    const deviceRaw = (request.headers.get('x-sdp-device') || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64) || 'anon';
    const ip = request.headers.get('cf-connecting-ip') || '';
    const who = (await sha256hex(deviceRaw + '|' + ip)).slice(0, 24);
    const minute = Math.floor(now() / 60000);
    const day = new Date(now()).toISOString().slice(0, 10);
    const mk = 'rl:m:' + who + ':' + minute;
    const dk = 'rl:d:' + who + ':' + day;
    const m = Number(await store.get(mk)) || 0;
    const d = Number(await store.get(dk)) || 0;
    if (m >= limits.rpm || d >= limits.day) return { ok: false, retryAfter: 60, scope: m >= limits.rpm ? 'minute' : 'day' };
    await store.put(mk, String(m + 1));
    await store.put(dk, String(d + 1));
    return { ok: true };
  }

  async function handleChat(request, baseHeaders) {
    const limited = await rateLimit(request, 'chat');
    if (!limited.ok) {
      return json({ error: 'rate_limited', scope: limited.scope, retryAfter: limited.retryAfter }, 429, Object.assign({ 'retry-after': String(limited.retryAfter) }, baseHeaders));
    }
    const parsed = await readJson(request, LIMITS.maxBodyBytes);
    if (parsed.error) return json({ error: parsed.error }, parsed.status, baseHeaders);
    const clean = sanitiseChatBody(parsed.obj);
    if (clean.error) return json({ error: clean.error }, 400, baseHeaders);
    let pool;
    try { pool = await makePool(); } catch (e) { return json({ error: 'vault_unconfigured', message: 'The proxy vault secret is not set.' }, 503, baseHeaders); }
    try {
      const result = await pool.chat(clean.body, { route: clean.route, task: clean.task });
      await saveState(pool.exportState());
      const headers = Object.assign({
        'x-pool-provider': result.providerId,
        'x-pool-model': result.model,
        'x-pool-streamed': result.streamed ? '1' : '0',
        'x-pool-task': clean.task || 'chat',
        'cache-control': 'no-store'
      }, baseHeaders);
      if (result.streamed) {
        headers['content-type'] = result.response.headers.get('content-type') || 'text/event-stream; charset=utf-8';
        return new Response(result.response.body, { status: 200, headers });
      }
      headers['content-type'] = result.contentType || 'application/json; charset=utf-8';
      return new Response(result.text, { status: 200, headers });
    } catch (e) {
      await saveState(pool.exportState());
      const attempts = (e instanceof PoolError && e.attempts) ? e.attempts.map(a => ({ provider: a.provider, status: a.status })) : [];
      return json({ error: e.code || 'ai_unavailable', message: 'No AI provider could answer. Check provider keys in Studio or try again shortly.', attempts }, 503, baseHeaders);
    }
  }

  async function handleTts(request, baseHeaders) {
    const limited = await rateLimit(request, 'tts');
    if (!limited.ok) return json({ error: 'rate_limited', retryAfter: limited.retryAfter }, 429, Object.assign({ 'retry-after': String(limited.retryAfter) }, baseHeaders));
    const parsed = await readJson(request, 4096);
    if (parsed.error) return json({ error: parsed.error }, parsed.status, baseHeaders);
    const clean = sanitiseTtsBody(parsed.obj);
    if (clean.error) return json({ error: clean.error }, 400, baseHeaders);
    let pool;
    try { pool = await makePool(); } catch (e) { return json({ error: 'vault_unconfigured' }, 503, baseHeaders); }
    try {
      const result = await pool.tts({ text: clean.text }, { voice: clean.voice });
      await saveState(pool.exportState());
      const buf = await result.response.arrayBuffer();
      return new Response(buf, {
        status: 200,
        headers: Object.assign({
          'content-type': 'audio/mpeg',
          'x-pool-provider': result.providerId,
          'x-pool-model': result.model,
          'x-pool-voice': String(result.voice || ''),
          'cache-control': 'no-store'
        }, baseHeaders)
      });
    } catch (e) {
      await saveState(pool.exportState());
      return json({ error: 'tts_unavailable', message: 'No TTS provider is configured. Falling back to browser British speech.' }, 503, baseHeaders);
    }
  }

  async function handleAdmin(request, url, baseHeaders) {
    if (!isAdmin(request)) return json({ error: 'unauthorised' }, 401, baseHeaders);
    const path = url.pathname.replace(/^\/api\/admin/, '');
    const method = request.method.toUpperCase();

    if (method === 'GET' && path === '/providers') {
      let pool;
      try { pool = await makePool(); } catch (e) { return json({ error: 'vault_unconfigured', message: 'Set SESSION_ENC_KEY before storing keys.' }, 503, baseHeaders); }
      const vault = await loadVaultKeys().catch(() => ({}));
      const status = pool.status();
      const masked = {};
      const keySources = {};
      const fromEnv = envKeys(catalogue, env);
      for (const p of status.providers) {
        const vk = (vault[p.id] || []).map(k => maskKey(k));
        const ek = (fromEnv[p.id] || []).map(k => maskKey(k));
        masked[p.id] = vk.concat(ek);
        keySources[p.id] = { vault: vk.length, env: ek.length, masked: masked[p.id].map(m => (m && m.mask ? m.mask : m)) };
      }
      const auditRaw = await store.get('audit');
      let auditList = [];
      try { auditList = auditRaw ? JSON.parse(auditRaw) : []; } catch (e) {}
      return json({ ok: true, version: SERVICE_VERSION, catalogue: CATALOGUE_VERSION, defaultProvider: (routes.chat || [])[0] || '', providers: status.providers, masked, keySources, routes: status.routes, overrides: await loadOverrides(), audit: auditList, vaultConfigured: !!vaultSecret(), envKeyProviders: Object.keys(envKeys(catalogue, env)) }, 200, baseHeaders);
    }

    if (method === 'GET' && path === '/audit') {
      const auditRaw = await store.get('audit');
      let auditList = [];
      try { auditList = auditRaw ? JSON.parse(auditRaw) : []; } catch (e) {}
      return json({ ok: true, audit: auditList }, 200, baseHeaders);
    }

    let m = /^\/(providers)\/([a-z0-9_]+)\/(keys|test|models\/refresh)$/.exec(path);
    let p = null;
    if (m) p = providerCfg(m[2]);
    if (m && !p) return json({ error: 'unknown_provider' }, 404, baseHeaders);

    if (m && m[3] === 'keys' && method === 'PUT') {
      if (p.auth === 'none') return json({ error: 'keyless_provider' }, 400, baseHeaders);
      if (!vaultSecret()) return json({ error: 'vault_unconfigured', message: 'SESSION_ENC_KEY is not set on the proxy.' }, 503, baseHeaders);
      const parsed = await readJson(request, 8192);
      if (parsed.error) return json({ error: parsed.error }, parsed.status, baseHeaders);
      let keys = parsed.obj.keys !== undefined ? parsed.obj.keys : (parsed.obj.key !== undefined ? [parsed.obj.key] : []);
      if (!Array.isArray(keys)) keys = [keys];
      keys = keys.map(k => String(k || '').trim()).filter(Boolean);
      if (!keys.length) return json({ error: 'key_required' }, 400, baseHeaders);
      if (keys.length > 5) return json({ error: 'too_many_keys' }, 400, baseHeaders);
      if (keys.some(k => k.length < 8 || k.length > 400 || /[\s\u0000-\u001f]/.test(k))) return json({ status: 'invalid', error: 'malformed_key' }, 422, baseHeaders);
      const checks = [];
      for (const k of keys) checks.push(await validateKey(p.id, k));
      const bad = checks.find(c => c.status !== 'valid');
      if (bad) {
        await audit('key_save_rejected', { provider: p.id, status: bad.status });
        return json({ status: bad.status, error: bad.status === 'invalid' ? 'provider_rejected_key' : 'provider_unreachable', httpStatus: bad.httpStatus || 0, ms: bad.ms || 0 }, bad.status === 'invalid' ? 422 : 502, baseHeaders);
      }
      const vault = await loadVaultKeys();
      vault[p.id] = keys;
      await saveVaultKeys(vault);
      await audit('key_saved', { provider: p.id, count: keys.length, result: 'valid' });
      if (checks[0].models && checks[0].models.length) await store.put('models:' + p.id, JSON.stringify(checks[0].models));
      return json({ status: 'saved', provider: p.id, masked: keys.map(maskKey), ms: checks[0].ms || 0 }, 200, baseHeaders);
    }

    if (m && m[3] === 'keys' && method === 'DELETE') {
      if (!vaultSecret()) return json({ error: 'vault_unconfigured' }, 503, baseHeaders);
      const vault = await loadVaultKeys();
      delete vault[p.id];
      await saveVaultKeys(vault);
      await audit('key_deleted', { provider: p.id, result: 'deleted' });
      return json({ status: 'deleted', provider: p.id }, 200, baseHeaders);
    }

    if (m && m[3] === 'test' && method === 'POST') {
      let key = '';
      try { const b = await readJson(request, 4096); if (b.obj && b.obj.key) key = String(b.obj.key); } catch (e) {}
      if (!key) {
        if (!vaultSecret()) return json({ error: 'vault_unconfigured' }, 503, baseHeaders);
        const vault = await loadVaultKeys();
        key = (vault[p.id] || [])[0] || '';
      }
      if (!key) return json({ status: 'no_key' }, 400, baseHeaders);
      const result = await validateKey(p.id, key);
      return json(Object.assign({ provider: p.id, hasModels: !!(result.models && result.models.length) }, result), result.status === 'valid' ? 200 : (result.status === 'invalid' ? 422 : 502), baseHeaders);
    }

    if (m && m[3] === 'models/refresh' && method === 'POST') {
      if (!vaultSecret()) return json({ error: 'vault_unconfigured' }, 503, baseHeaders);
      const vault = await loadVaultKeys();
      const key = (vault[p.id] || [])[0];
      if (!key) return json({ error: 'no_key' }, 400, baseHeaders);
      const result = await validateKey(p.id, key);
      if (result.status !== 'valid') return json(result, result.status === 'invalid' ? 422 : 502, baseHeaders);
      await store.put('models:' + p.id, JSON.stringify(result.models || []));
      await audit('models_refreshed', { provider: p.id, count: (result.models || []).length });
      return json({ status: 'refreshed', provider: p.id, models: result.models || [] }, 200, baseHeaders);
    }

    m = /^\/providers\/([a-z0-9_]+)$/.exec(path);
    if (m && method === 'PATCH') {
      const cfg = providerCfg(m[1]);
      if (!cfg) return json({ error: 'unknown_provider' }, 404, baseHeaders);
      const parsed = await readJson(request, 4096);
      if (parsed.error) return json({ error: parsed.error }, parsed.status, baseHeaders);
      const overrides = await loadOverrides();
      const cur = overrides[cfg.id] || {};
      if (parsed.obj.enabled !== undefined) cur.enabled = !!parsed.obj.enabled;
      if (parsed.obj.priority !== undefined) cur.priority = Math.max(0, Math.min(999, Number(parsed.obj.priority) || 0));
      if (Array.isArray(parsed.obj.models)) cur.models = parsed.obj.models.map(String).filter(s => /^[\w.\/:-]{1,80}$/.test(s)).slice(0, 12);
      overrides[cfg.id] = cur;
      await store.put('config:overrides', JSON.stringify(overrides));
      await audit('provider_updated', { provider: cfg.id, result: 'updated' });
      return json({ status: 'updated', provider: cfg.id, override: cur }, 200, baseHeaders);
    }

    return json({ error: 'not_found' }, 404, baseHeaders);
  }

  async function handle(request) {
    const url = new URL(request.url, 'http://proxy.local');
    const origin = request.headers.get('origin') || '';
    const cors = corsHeaders(origin, env);
    const preflight = request.method.toUpperCase() === 'OPTIONS';
    if (!cors && origin) return json({ error: 'origin_not_allowed' }, 403);
    if (preflight) return new Response(null, { status: 204, headers: cors || {} });
    const baseHeaders = cors || {};
    const method = request.method.toUpperCase();

    if (method === 'GET' && url.pathname === '/health') {
      let providerStatus = [];
      let poolConfigured = true;
      let pool = null;
      try {
        pool = await makePool();
        providerStatus = pool.status().providers.map(p => ({
          id: p.id, label: p.label, enabled: p.enabled, hasKey: p.hasKey, usable: p.usable,
          circuitOpen: p.circuitOpen, keysCooling: p.keysCooling, lastStatus: p.lastStatus, lastOkAt: p.lastOkAt, noHedge: p.noHedge
        }));
      } catch (e) { poolConfigured = !!vaultSecret(); }
      return json({
        ok: true, service: 'sdp-ai-proxy', version: SERVICE_VERSION, catalogue: CATALOGUE_VERSION,
        defaultProvider: (pool && pool.status().routes ? (pool.status().routes.chat || [])[0] : '') || (routes.chat || [])[0] || '',
        vaultConfigured: !!vaultSecret(), adminConfigured: !!adminToken(), poolConfigured,
        providers: providerStatus, at: new Date(now()).toISOString()
      }, 200, baseHeaders);
    }

    if (method === 'GET' && url.pathname === '/api/models') {
      const out = {};
      for (const p of catalogue) {
        let live = null;
        try { const raw = await store.get('models:' + p.id); if (raw) live = JSON.parse(raw); } catch (e) {}
        out[p.id] = { label: p.label, capabilities: p.capabilities, models: p.models, taskModels: p.taskModels || null, pacing: { minIntervalMs: p.minIntervalMs || 0, hedge: p.hedge !== false }, liveModels: live || undefined, auth: p.auth, envKey: !!p.envKey };
      }
      return json({ ok: true, catalogue: CATALOGUE_VERSION, defaultProvider: (routes.chat || [])[0] || '', providers: out, routes }, 200, baseHeaders);
    }

    if (method === 'POST' && url.pathname === '/api/chat') return handleChat(request, baseHeaders);
    if (method === 'POST' && url.pathname === '/api/tts') return handleTts(request, baseHeaders);

    if (url.pathname.indexOf('/api/admin') === 0) return handleAdmin(request, url, baseHeaders);

    return json({ error: 'not_found' }, 404, baseHeaders);
  }

  return {
    handle,
    fetch: handle,
    /* test hooks */
    _store: store,
    _validateKey: validateKey
  };
}
