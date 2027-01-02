/* Failover pool core — provider chain, hedging, circuit breaker, key cooldown.
 *
 * Design notes:
 *  - No configuration or keys are trusted from the browser. Callers pass only
 *    sanitised chat/TTS bodies; the model and provider are chosen here.
 *  - Circuit breaker / cooldown / pacing state is serialisable (lives in KV).
 *  - TTS is never hedged: a parallel TTS call would spend credits twice.
 *  - Providers marked `hedge: false` (Bariska) are never raced: a second call to
 *    the same provider is only started after the first settles AND after
 *    `minIntervalMs` has passed (rapid parallel calls trip Bariska's IP guard).
 *  - Every OK chat body is normalised: invisible watermark characters are
 *    stripped and guard/admin banners are treated as failures, so the pool
 *    fails over instead of showing them to a learner (src/sanitise.mjs).
 *  - 401/402/403/429 cool the KEY; 5xx/timeout/bad body open the PROVIDER
 *    breaker; 404 retires that MODEL for a while.
 */

import { PROVIDERS, ROUTES, DEFAULT_TIMEOUTS, DEFAULT_BREAKER, providerById } from './providers.mjs';
import { normaliseChatBody, stripInvisibles, detectGuard } from './sanitise.mjs';

export class PoolError extends Error {
  constructor(message, attempts, code) {
    super(message);
    this.name = 'PoolError';
    this.attempts = attempts || [];
    this.code = code || 'pool_exhausted';
  }
}

function emptyState() {
  return { providers: {}, keys: {}, deadModels: {}, savedAt: 0 };
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s || emptyState()));
}

function jitter(ms) { return Math.round(ms * (0.9 + Math.random() * 0.2)); }

function getProviderState(state, id) {
  if (!state.providers[id]) {
    state.providers[id] = { failures: 0, openUntil: 0, openMs: 0, lastError: '', lastErrorAt: 0, lastOkAt: 0, lastStatus: 0, probeUntil: 0, nextSlotAt: 0 };
  }
  if (!state.providers[id].nextSlotAt) state.providers[id].nextSlotAt = 0;
  return state.providers[id];
}

export class Pool {
  constructor(opts = {}) {
    this.providers = opts.providers || PROVIDERS;
    this.routes = opts.routes || ROUTES;
    this.timeouts = Object.assign({}, DEFAULT_TIMEOUTS, opts.timeouts || {});
    this.breaker = Object.assign({}, DEFAULT_BREAKER, opts.breaker || {});
    this.state = cloneState(opts.state);
    this.fetchImpl = opts.fetchImpl || ((...a) => fetch(...a));
    this.keys = opts.keys || {};              // { providerId: [{ fp, value }] }
    this.overrides = opts.overrides || {};    // { providerId: { enabled, priority, models } }
    this.log = opts.log || function () {};
    this.inflight = {};                        // providerId -> running attempts (this request)
  }

  exportState() { const s = cloneState(this.state); s.savedAt = Date.now(); return s; }

  providerConfig(id) {
    const base = this.providers.find(p => p.id === id) || providerById(id);
    if (!base) return null;
    const o = this.overrides[id] || {};
    return Object.assign({}, base, {
      enabled: o.enabled !== undefined ? !!o.enabled : base.enabled !== false,
      priority: o.priority !== undefined ? o.priority : base.priority,
      models: Array.isArray(o.models) && o.models.length ? o.models : base.models
    }, o.enabled === undefined && base.enabled === undefined ? { enabled: true } : {});
  }

  keysFor(id) {
    const cfg = this.providerConfig(id);
    if (!cfg) return [];
    if (cfg.auth === 'none') return [{ fp: 'keyless', value: '', cooldownUntil: 0 }];
    const list = this.keys[id] || [];
    const out = [];
    const now = Date.now();
    for (const k of list) {
      const ks = this.state.keys[k.fp];
      out.push({ fp: k.fp, value: k.value, cooldownUntil: ks && ks.cooldownUntil > now ? ks.cooldownUntil : 0 });
    }
    return out;
  }

  /* Models for a task: the provider's taskModels preference first. */
  modelsForTask(cfg, task) {
    const models = (cfg.models || []).slice();
    const pref = cfg.taskModels && task && cfg.taskModels[task];
    if (pref && models.indexOf(pref) > 0) return [pref].concat(models.filter(m => m !== pref));
    return models;
  }

  usableCandidates(routeName, task) {
    const now = Date.now();
    let chain = (this.routes[routeName] || []).slice();
    /* Route order = provider priority (Studio can change priority), then chain order. */
    const prio = {};
    for (const id of chain) { const c0 = this.providerConfig(id); prio[id] = c0 ? Number(c0.priority) : 999; }
    chain = chain.map((id, i) => ({ id, i })).sort((a, b) => (prio[a.id] - prio[b.id]) || (a.i - b.i)).map(x => x.id);
    const out = [];
    for (const providerId of chain) {
      const cfg = this.providerConfig(providerId);
      if (!cfg || !cfg.enabled) continue;
      if ((cfg.capabilities || []).indexOf(routeName === 'chat' || routeName === 'fast' ? 'chat' : routeName) < 0) continue;
      const ps = getProviderState(this.state, providerId);
      if (ps.openUntil > now) continue;
      const keys = this.keysFor(providerId).filter(k => !k.cooldownUntil);
      if (!keys.length) continue;
      const models = this.modelsForTask(cfg, task);
      for (const model of models) {
        const dead = this.state.deadModels[providerId + '|' + model];
        if (dead && dead > now) continue;
        out.push({ providerId, cfg, model, key: keys[0] });
      }
    }
    return out;
  }

  markKeyCooldown(fp, status, retryAfterSec) {
    let ms = 0;
    if (status === 401) ms = this.breaker.cooldownOn401Ms;
    else if (status === 403) ms = this.breaker.cooldownOn403Ms;
    else if (status === 402) ms = this.breaker.cooldownOn402Ms;
    if (status === 429) ms = retryAfterSec ? Math.min(retryAfterSec * 1000, 3600000) : this.breaker.cooldownOn429Ms;
    if (!ms) return;
    const until = Date.now() + ms;
    const prev = this.state.keys[fp];
    if (!prev || prev.cooldownUntil < until) this.state.keys[fp] = { cooldownUntil: until, reason: String(status), at: Date.now() };
  }

  markProviderFailure(providerId, status, error) {
    const ps = getProviderState(this.state, providerId);
    ps.lastStatus = status || 0;
    ps.lastError = String(error || '').slice(0, 200);
    ps.lastErrorAt = Date.now();
    if (status === 401 || status === 402 || status === 403 || status === 429) return; // key-level only
    if (status === 404) return; // model-level only
    ps.failures += 1;
    if (ps.failures >= this.breaker.failureThreshold) {
      ps.openMs = ps.openMs ? Math.min(ps.openMs * this.breaker.backoffFactor, this.breaker.maxOpenMs) : this.breaker.openMs;
      ps.openUntil = Date.now() + jitter(ps.openMs);
    }
  }

  markProviderSuccess(providerId, status) {
    const ps = getProviderState(this.state, providerId);
    ps.failures = 0; ps.openUntil = 0; ps.openMs = 0; ps.lastOkAt = Date.now(); ps.lastStatus = status || 200; ps.lastError = '';
  }

  markModelDead(providerId, model) {
    this.state.deadModels[providerId + '|' + model] = Date.now() + this.breaker.cooldownOn404Ms;
  }

  authHeaders(cfg, keyValue) {
    const h = { 'content-type': 'application/json' };
    if (cfg.auth === 'bearer' && keyValue) h.authorization = 'Bearer ' + keyValue;
    else if (cfg.auth === 'xi-api-key' && keyValue) h['xi-api-key'] = keyValue;
    return h;
  }

  /* Reserve a pacing slot for this provider (called right before the fetch). */
  reserveSlot(cfg) {
    const ps = getProviderState(this.state, cfg.id);
    const gap = Number(cfg.minIntervalMs) || 0;
    ps.nextSlotAt = Math.max(Date.now(), ps.nextSlotAt || 0) + gap;
    return ps.nextSlotAt;
  }

  async attemptChat(candidate, body, stream, timeoutMs, outer) {
    const cfg = candidate.cfg;
    const providerId = candidate.providerId;
    const url = cfg.baseUrl + (cfg.chatPath || '/chat/completions');
    const buffered = cfg.bufferStream === true;
    const wantStream = stream && cfg.streaming !== false && !buffered;
    /* Provider-specific request options (e.g. Inferway needs thinking disabled) are
     * applied first so the guarded request body always wins on core fields. */
    const payload = Object.assign({}, cfg.extraBody || {}, body, { model: candidate.model, stream: wantStream });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort('timeout'), Math.min(timeoutMs, Number(cfg.timeoutMs) || timeoutMs));
    if (outer && outer.addEventListener) outer.addEventListener('abort', () => { try { controller.abort('loser'); } catch (e) {} }, { once: true });
    this.reserveSlot(cfg);
    this.inflight[providerId] = (this.inflight[providerId] || 0) + 1;
    try {
      const res = await this.fetchImpl(url, {
        method: 'POST',
        headers: this.authHeaders(cfg, candidate.key.value),
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (!res.ok) {
        let text = '';
        try { text = stripInvisibles(await res.text()).slice(0, 300); } catch (e) {}
        clearTimeout(timer);
        return { ok: false, status: res.status, retryAfter: Number(res.headers.get('retry-after')) || 0, error: text, aborted: false };
      }
      const upstreamCt = res.headers.get('content-type') || 'application/json';
      if (wantStream && res.body) {
        clearTimeout(timer);
        return { ok: true, status: res.status, response: res, streamed: true };
      }
      const raw = await res.text();
      clearTimeout(timer);
      if (cfg.sanitise === false) {
        return { ok: true, status: res.status, text: raw, contentType: upstreamCt, streamed: false };
      }
      const norm = normaliseChatBody(raw, upstreamCt, candidate.model);
      if (norm.error) {
        return { ok: false, status: 502, error: norm.error === 'guard_banner' ? 'guard_banner' : ('bad_upstream_body:' + norm.error), aborted: false };
      }
      return { ok: true, status: res.status, text: norm.text, contentType: 'application/json; charset=utf-8', streamed: false, sanitised: true };
    } catch (e) {
      clearTimeout(timer);
      const aborted = controller.signal.aborted;
      return { ok: false, status: 0, error: aborted ? 'timeout' : (e && e.message) || 'network', aborted };
    } finally {
      this.inflight[providerId] = Math.max(0, (this.inflight[providerId] || 1) - 1);
    }
  }

  recordFailure(candidate, r) {
    if (r.status === 404) this.markModelDead(candidate.providerId, candidate.model);
    if (r.status === 401 || r.status === 402 || r.status === 403 || r.status === 429) {
      if (candidate.key.fp !== 'keyless') this.markKeyCooldown(candidate.key.fp, r.status, r.retryAfter);
    }
    this.markProviderFailure(candidate.providerId, r.status, r.error);
    /* A guard/admin banner means the provider is unusable right now: open its
     * breaker immediately so the pool moves to another provider, not a sibling model. */
    if (r.error === 'guard_banner') {
      const ps = getProviderState(this.state, candidate.providerId);
      ps.failures = Math.max(ps.failures, this.breaker.failureThreshold);
      ps.openUntil = Date.now() + this.breaker.openMs;
      ps.openMs = this.breaker.openMs;
    }
    this.log({ event: 'provider_attempt_failed', provider: candidate.providerId, model: candidate.model, status: r.status, error: String(r.error || '').slice(0, 80) });
  }

  /* Resolve a chat request with hedging. Returns { response | text, providerId, model, attempts, streamed }. */
  async chat(body, opts = {}) {
    const routeName = opts.route === 'fast' ? 'fast' : 'chat';
    const task = opts.task || 'chat';
    const stream = !!body.stream;
    const queue = this.usableCandidates(routeName, task);
    const attempts = [];
    if (!queue.length) throw new PoolError('no usable provider is configured', attempts, 'no_provider');
    const fetchImpl = this.fetchImpl;
    const maxParallel = Math.max(1, this.timeouts.maxParallel || 3);
    const hedgeDelay = opts.hedgeDelayMs !== undefined ? opts.hedgeDelayMs : this.timeouts.hedgeDelayMs;
    const totalMs = opts.totalMs || this.timeouts.totalMs;
    const timeoutMs = opts.timeoutMs || this.timeouts.totalMs;

    const self = this;
    return new Promise((resolve, reject) => {
      const running = new Map();
      let finished = false;
      let seq = 0;
      const hedgeTimer = setInterval(launch, hedgeDelay > 0 ? Math.min(hedgeDelay, 1000) : 600);
      const totalTimer = setTimeout(() => {
        if (finished) return;
        failAll('pool_timeout');
      }, totalMs);

      function cleanup() {
        clearInterval(hedgeTimer);
        clearTimeout(totalTimer);
        for (const r of running.values()) { try { r.controller.abort('loser'); } catch (e) {} }
      }
      function finish(result) {
        if (finished) return;
        finished = true;
        cleanup();
        resolve(result);
      }
      function failAll(code) {
        if (finished) return;
        finished = true;
        cleanup();
        const summary = attempts.map(a => a.provider + ':' + a.status).join(', ');
        reject(new PoolError('all providers failed (' + summary + ')', attempts, code));
      }
      function providerBusy(providerId) {
        for (const r of running.values()) if (r.providerId === providerId) return true;
        return false;
      }
      function classify(c, now) {
        const ps = getProviderState(self.state, c.providerId);
        const gap = Number(c.cfg.minIntervalMs) || 0;
        const maxC = Number(c.cfg.maxConcurrent) || 0;
        const pacing = (gap && ps.nextSlotAt && ps.nextSlotAt > now) || (maxC && (self.inflight[c.providerId] || 0) >= maxC);
        if (pacing) return gap ? 'wait' : 'busy';
        if (c.cfg.hedge === false && providerBusy(c.providerId)) return 'busy';
        return 'ready';
      }
      /* While a non-hedged provider (Bariska) is in flight we never race it with
       * another provider: its own timeout/failure decides when the chain moves on.
       * A paced provider at the head of the chain is WAITED for (up to the total
       * deadline), never skipped in favour of a lower-priority provider. */
      function nonHedgedRunning() {
        for (const r of running.values()) {
          const c0 = self.providerConfig(r.providerId);
          if (c0 && c0.hedge === false) return true;
        }
        return false;
      }
      function launch() {
        if (finished) return;
        if (nonHedgedRunning()) return;
        const now = Date.now();
        let scanned = 0;
        const limit = queue.length;
        while (running.size < maxParallel && queue.length && scanned < limit) {
          scanned++;
          const c = queue.shift();
          const ps = getProviderState(self.state, c.providerId);
          if (ps.openUntil > now) continue; /* breaker opened mid-flight: drop this provider's models */
          if (c.key.fp !== 'keyless') {
            const ks = self.state.keys[c.key.fp];
            if (ks && ks.cooldownUntil > now) continue; /* key cooled mid-flight: drop its candidates */
          }
          const state0 = classify(c, now);
          if (state0 === 'wait') { queue.unshift(c); break; }
          if (state0 === 'busy') { queue.push(c); continue; }
          const id = ++seq;
          const started = Date.now();
          const outerCtrl = new AbortController();
          const p = self.attemptChat(c, body, stream, timeoutMs, outerCtrl.signal).then(r => {
            running.delete(id);
            attempts.push({ provider: c.providerId, model: c.model, status: r.status, ms: Date.now() - started, error: r.error || undefined });
            if (finished) return;
            if (r.ok) {
              self.markProviderSuccess(c.providerId, r.status);
              if (r.streamed) return finish({ response: r.response, providerId: c.providerId, model: c.model, attempts, streamed: true });
              return finish({ text: r.text, contentType: r.contentType, providerId: c.providerId, model: c.model, attempts, streamed: false });
            }
            self.recordFailure(c, r);
            if (!queue.length && running.size === 0) return failAll('pool_exhausted');
            launch();
          }).catch(e => {
            running.delete(id);
            if (finished) return;
            self.markProviderFailure(c.providerId, 0, e && e.message);
            attempts.push({ provider: c.providerId, model: c.model, status: 0, ms: Date.now() - started });
            if (!queue.length && running.size === 0) return failAll('pool_exhausted');
            launch();
          });
          running.set(id, { providerId: c.providerId, controller: outerCtrl });
          void p;
          if (nonHedgedRunning()) break;
          if (opts.hedgeDelayMs === Infinity) break;
        }
      }
      launch();
    });
  }

  /* TTS is sequential and never hedged: a parallel call would spend credits twice. */
  async tts(input, opts = {}) {
    const self = this;
    const routeName = 'tts';
    const attempts = [];
    const chain = this.routes[routeName] || [];
    const now = Date.now();
    for (const providerId of chain) {
      const cfg = this.providerConfig(providerId);
      if (!cfg || !cfg.enabled || !cfg.tts) continue;
      const ps = getProviderState(this.state, providerId);
      if (ps.openUntil > now) continue;
      const keys = this.keysFor(providerId).filter(k => !k.cooldownUntil);
      for (const k of keys) {
        const voice = opts.voice && cfg.id === 'elevenlabs' ? opts.voice : (cfg.tts.voice || '');
        const model = (cfg.tts.model || (cfg.models && cfg.models[0]) || '');
        let url, payload, headers = this.authHeaders(cfg, k.value);
        if (cfg.id === 'elevenlabs') {
          url = cfg.baseUrl + (cfg.tts.path || '/text-to-speech/{voice}').replace('{voice}', encodeURIComponent(voice)) + (cfg.tts.query || '');
          payload = { text: input.text, model_id: model };
        } else {
          url = cfg.baseUrl + (cfg.tts.path || '/audio/speech');
          payload = { model, voice, input: input.text, response_format: 'mp3' };
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort('timeout'), opts.timeoutMs || this.timeouts.ttsTotalMs);
        const started = Date.now();
        try {
          const res = await this.fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.indexOf('audio') === 0) {
            clearTimeout(timer);
            self.markProviderSuccess(providerId, res.status);
            attempts.push({ provider: providerId, status: res.status, ms: Date.now() - started });
            return { response: res, providerId, model, voice, attempts };
          }
          const errText = await res.text().catch(() => '');
          clearTimeout(timer);
          const r = { ok: false, status: res.status, error: errText.slice(0, 200), retryAfter: Number(res.headers.get('retry-after')) || 0 };
          self.recordFailure({ providerId, model, key: k }, r);
          attempts.push({ provider: providerId, status: res.status, ms: Date.now() - started });
        } catch (e) {
          clearTimeout(timer);
          const r = { ok: false, status: 0, error: controller.signal.aborted ? 'timeout' : (e && e.message) || 'network' };
          self.recordFailure({ providerId, model, key: k }, r);
          attempts.push({ provider: providerId, status: 0, ms: Date.now() - started });
        }
        break; // next provider; alternate keys are tried on later requests
      }
    }
    throw new PoolError('no TTS provider available', attempts, 'tts_unavailable');
  }

  status() {
    const now = Date.now();
    const out = [];
    for (const cfg0 of this.providers) {
      const cfg = this.providerConfig(cfg0.id);
      const ps = getProviderState(this.state, cfg.id);
      const keys = this.keysFor(cfg.id);
      const hasKey = cfg.auth === 'none' ? true : (this.keys[cfg.id] || []).length > 0;
      out.push({
        id: cfg.id, label: cfg.label, enabled: cfg.enabled, priority: cfg.priority,
        capabilities: cfg.capabilities, hasKey, keyCount: (this.keys[cfg.id] || []).length,
        keysCooling: keys.filter(k => k.cooldownUntil > now).length,
        circuitOpen: ps.openUntil > now, circuitOpenUntil: ps.openUntil > now ? ps.openUntil : 0,
        pacingUntil: ps.nextSlotAt > now ? ps.nextSlotAt : 0,
        noHedge: cfg.hedge === false, minIntervalMs: Number(cfg.minIntervalMs) || 0,
        failures: ps.failures, lastStatus: ps.lastStatus, lastError: ps.lastError,
        lastOkAt: ps.lastOkAt, usable: cfg.enabled && hasKey && ps.openUntil <= now && keys.some(k => !k.cooldownUntil),
        models: cfg.models, taskModels: cfg.taskModels || null
      });
    }
    return { providers: out, routes: this.routes, at: now };
  }
}
