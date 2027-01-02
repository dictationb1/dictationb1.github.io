'use strict';
/* Real-browser verification of the AI upgrade (AI Chat, tutor streaming, word sets,
   voice cache/fallback, diagnostics + gated fixes, Studio AI Providers, old-words-never-return).
   Uses a real Chromium via playwright-core + @sparticuz/chromium and the repo's static server. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { chromium } = require(path.join(ROOT, 'tests/node_modules/playwright-core'));
const serverChromium = require(path.join(ROOT, 'tests/node_modules/@sparticuz/chromium'));
require(path.join(ROOT, 'tests/chromium-env.cjs')).ensureChromiumLibs();
const { start } = require(path.join(ROOT, 'tests/static-server.cjs'));

/* Output folders (override with AI_SHOTS / AI_LOGS); default sits beside the repo. */
const SHOTS = process.env.AI_SHOTS || path.join(ROOT, '..', 'evidence', 'screenshots');
const LOGDIR = process.env.AI_LOGS || path.join(ROOT, '..', 'evidence', 'logs');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(LOGDIR, { recursive: true });

const results = [];
function check(name, pass, detail) {
  const r = { name, status: pass ? 'PASS' : 'FAIL', detail: detail === undefined ? '' : String(detail).slice(0, 400) };
  results.push(r);
  console.log((pass ? 'PASS  ' : 'FAIL  ') + name + (detail !== undefined && !pass ? '  [' + r.detail + ']' : ''));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 2-second silent WAV so Chromium can decode + play it headlessly */
function wav(seconds, rate) {
  const n = Math.floor((seconds || 2) * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  return buf;
}
const WAV = wav(2.0, 8000);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' };
function sseReply(parts, extraHeaders) {
  let body = '';
  for (const p of parts) body += 'data: ' + JSON.stringify({ choices: [{ delta: { content: p } }] }) + '\n\n';
  body += 'data: [DONE]\n\n';
  return { status: 200, headers: Object.assign({ 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, CORS, extraHeaders || {}), body };
}
function maskKey(k) { return k.slice(0, 4) + '…' + k.slice(-4); }

const wordSet = [
  { w: 'colour', p: '/ˈkʌl.ər/', pos: 'n.', m: 'The quality of light that makes things look red, blue, green and so on.', si: 'වර්ණය', s: 'Blue is a calm colour.', trap: 'British spelling: colour, not color.' },
  { w: 'practise', p: '/ˈpræk.tɪs/', pos: 'v.', m: 'To do something regularly to become better at it.', si: 'පුහුණු වෙනවා', s: 'I practise the piano every day.', trap: 'Verb practise with an s; noun practice with a c.' },
  { w: 'color', p: 'kʌl.ə.fəl', pos: 'adj', m: 'Full of bright colors.', si: 'වර්ණවත්', s: 'She wore a colorful dress.' }
];
const wordSetReply = 'Here is a British English B1 set about food and everyday life.\n\n```sdp-words\n' + JSON.stringify(wordSet) + '\n```\n\nTap Cambridge or Madura on each card to verify before class.';

(async () => {
  const srv = await start({ root: ROOT });
  const origin = srv.origin;
  const exe = await serverChromium.executablePath();
  const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_FAILED|ERR_ABORTED|ERR_INTERNET_DISCONNECTED|net::ERR/.test(t) && !/^Failed to load resource: the server responded with a status of/.test(t)) pageErrors.push('console: ' + t.slice(0, 200)); } });

  /* ── mutable mock state ── */
  const modes = { apillmfree: 'ok', pollinations: 'ok', proxy: 'ok' };
  let publishedMode = 'off'; /* off | new | stale */
  const adminState = { keys: [], puts: 0, deletes: 0, patches: [], tests: 0, refreshes: 0, lastPutBody: null };

  const NEWREV = 1798800999999;
  const realVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/version.json'), 'utf8'));
  const realSession = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/session.json'), 'utf8'));
  const realConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/config.json'), 'utf8'));
  const newVersion = Object.assign({}, realVersion, { session: '23', title: 'New Topic', updatedAt: '2027-01-02T09:00:00.000Z', syncRev: NEWREV, payloadFiles: ['data/session.json', 'data/config.json', 'data/version.json'] });
  const newWords = ['alpha', 'bravo', 'charlie', 'delta', 'echo'].map((w) => ({ w, p: '/' + w + '/', pos: 'n.', m: 'Mock word ' + w + '.', si: 'වචනය', s: 'Say ' + w + ' now.', audio: '' }));
  const newSession = JSON.parse(JSON.stringify(realSession));
  newSession.syncRev = NEWREV; newSession.updatedAt = '2027-01-02T09:00:00.000Z';
  newSession.words = newWords; newSession.wordCount = 5;
  newSession.session = Object.assign({}, newSession.session, { no: '23', title: 'New Topic', wordCount: 5 });
  if (Array.isArray(newSession.lists)) for (const l of newSession.lists) { l.words = newWords; }
  const newConfig = Object.assign({}, realConfig, { updatedAt: '2027-01-02T09:00:00.000Z', syncRev: NEWREV });

  async function handleOpenAI(route, req, which) {
    const mode = modes[which];
    if (mode === 'fail') return route.fulfill({ status: 500, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: '{"error":"mock_fail"}' });
    if (mode === 'slow') { await sleep(1500); try { return await route.fulfill(Object.assign(sseReply(['This reply was too slow.']), {})); } catch (e) { return; } }
    let body = {};
    try { body = req.postDataJSON() || {}; } catch (e) { console.log('POSTDATA ERR', String(e && e.message).slice(0, 160), 'raw=', String(req.postData() || '').slice(0, 200)); }
    const msgs = body.messages || [];
    let last = '';
    for (let i = msgs.length - 1; i >= 0; i--) { if (msgs[i] && String(msgs[i].content || '').trim()) { last = String(msgs[i].content); break; } }
    if (process.env.AIDBG) console.log('MOCK', which, 'keys', Object.keys(body), 'n', msgs.length, 'roles', msgs.map((m) => m.role).join(','), 'last', JSON.stringify(last).slice(0, 80), 'sizes', msgs.map((m) => String(m.content || '').length).join(','));
    if (which === 'pollinations') {
      const reply = /Slow/.test(last) ? 'pollinations slow' : (/Generate .* words/i.test(last) ? 'Pollinations word reply' : 'Pollinations fallback reply.');
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ choices: [{ message: { content: reply } }] }) });
    }
    let reply;
    if (/Generate .* words/i.test(last)) reply = wordSetReply;
    else if (/Regenerate please/i.test(last)) reply = 'Regenerated answer from the keyless tutor.';
    else if (/Hello tutor/i.test(last)) reply = 'Hello from the keyless tutor.';
    else reply = 'Tutor reply: ' + last.slice(0, 40);
    const mid = Math.max(1, Math.floor(reply.length / 2));
    return route.fulfill(sseReply([reply.slice(0, mid), reply.slice(mid)]));
  }

  async function handleProxy(route, req) {
    const url = new URL(req.url());
    const p = url.pathname;
    const method = req.method();
    if (p === '/api/chat') {
      if (modes.proxy === 'fail') return route.fulfill({ status: 503, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: '{"error":"ai_unavailable","message":"No AI provider could answer."}' });
      return route.fulfill(sseReply(['Hello ', 'from the proxy.'], { 'x-pool-provider': 'inferway', 'access-control-expose-headers': 'x-pool-provider' }));
    }
    if (p === '/api/tts') return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'audio/wav', 'x-pool-provider': 'elevenlabs', 'access-control-expose-headers': 'x-pool-provider' }, CORS), body: WAV });
    if (p === '/api/admin/providers' && method === 'GET') {
      const provs = [
        { id: 'inferway', label: 'Inferway', enabled: true, priority: 10, capabilities: ['chat'], auth: 'bearer', hasKey: adminState.keys.length > 0, keyCount: adminState.keys.length, keysCooling: 0, circuitOpen: false, failures: 0, lastStatus: 'ok', lastError: '', lastOkAt: Date.now(), usable: adminState.keys.length > 0, models: ['deepseek/deepseek-v4.1-flash-1214'] },
        { id: 'apillmfree', label: 'apillmfree (keyless)', enabled: true, priority: 900, capabilities: ['chat'], auth: 'none', hasKey: true, keyCount: 0, keysCooling: 0, circuitOpen: false, failures: 0, lastStatus: '', lastError: '', lastOkAt: 0, usable: true, models: ['free-ai'] }
      ];
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ ok: true, version: '2.0.0', catalogue: '2.0.0-cloud', providers: provs, masked: { inferway: adminState.keys.map(maskKey) }, routes: { chat: ['inferway', 'apillmfree'] }, overrides: {}, audit: [], vaultConfigured: true }) });
    }
    if (/\/api\/admin\/providers\/[a-z0-9_]+\/keys$/.test(p) && method === 'PUT') {
      adminState.puts += 1;
      let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
      adminState.lastPutBody = body;
      const keys = body.keys || [];
      const k = String(keys[0] || '');
      if (k.indexOf('BADKEY') >= 0) return route.fulfill({ status: 422, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ status: 'invalid', error: 'provider_rejected_key' }) });
      adminState.keys = [k];
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ status: 'saved', provider: 'inferway', masked: [maskKey(k)], ms: 42 }) });
    }
    if (/\/api\/admin\/providers\/[a-z0-9_]+\/keys$/.test(p) && method === 'DELETE') {
      adminState.deletes += 1; adminState.keys = [];
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ status: 'deleted', provider: 'inferway' }) });
    }
    if (/\/api\/admin\/providers\/[a-z0-9_]+\/test$/.test(p) && method === 'POST') {
      adminState.tests += 1;
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ provider: 'inferway', status: 'valid', ms: 30, hasModels: true }) });
    }
    if (/\/api\/admin\/providers\/[a-z0-9_]+\/models\/refresh$/.test(p) && method === 'POST') {
      adminState.refreshes += 1;
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ status: 'refreshed', provider: 'inferway', models: ['deepseek/deepseek-v4.1-flash-1214', 'anthropic/claude-haiku-5.5'] }) });
    }
    if (/\/api\/admin\/providers\/[a-z0-9_]+$/.test(p) && method === 'PATCH') {
      let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
      adminState.patches.push(body);
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ status: 'updated', provider: 'inferway', override: body }) });
    }
    return route.fulfill({ status: 404, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: '{"error":"not_found"}' });
  }

  const routeHandler = async (route, req) => {
    try {
      const url = req.url(); const method = req.method();
      if (method === 'OPTIONS') return await route.fulfill({ status: 204, headers: CORS, body: '' });
      if (url.includes('api.apillmfree.com')) return await handleOpenAI(route, req, 'apillmfree');
      if (url.includes('text.pollinations.ai')) return await handleOpenAI(route, req, 'pollinations');
      if (url.includes('dict.youdao.com')) return await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' }, body: WAV });
      if (url.startsWith('https://proxy.example.test')) return await handleProxy(route, req);
      if (url.includes('raw.githubusercontent.com')) return await route.fulfill({ status: 404, headers: CORS, body: 'not found' });
      if (url.startsWith(origin)) {
        if (publishedMode !== 'off' && /\/data\/version\.json(\?|$)/.test(url)) return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(newVersion) });
        if (publishedMode === 'new' && /\/data\/session\.json(\?|$)/.test(url)) return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(newSession) });
        if (publishedMode === 'new' && /\/data\/config\.json(\?|$)/.test(url)) return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(newConfig) });
        return await route.continue();
      }
      return await route.abort();
    } catch (e) { /* route may already be handled after an abort */ }
  };
  await page.route('**/*', routeHandler);

  const dismiss = async () => page.evaluate(() => {
    ['guideModal', 'studioGuideModal', 'sdpFeedbackDrawer', 'briefingModal', 'onboardingModal'].forEach((id) => { const g = document.getElementById(id); if (g) { g.hidden = true; g.setAttribute('aria-hidden', 'true'); } });
  });
  const openSettings = async () => page.evaluate(() => { const p = document.getElementById('aiSettingsPanel'); if (p && p.hidden) document.getElementById('aiSettingsBtn').click(); const p2 = document.getElementById('aiSettingsPanel'); if (p2 && p2.scrollIntoView) { try { p2.scrollIntoView({ block: 'start' }); } catch (e) {} } });
  const waitFn = async (fn, arg, timeout) => {
    try { return await page.waitForFunction(fn, arg, { timeout: timeout || 10000 }); }
    catch (e) {
      try {
        const st = await page.evaluate(() => ({ sync: { ready: !!(window.SDP && SDP.Sync && SDP.Sync.isReady && SDP.Sync.isReady()), n: (window.SDP && SDP.Sync && SDP.Sync.wordCount) ? SDP.Sync.wordCount() : -1, title: window.SDP && SDP.Sync && SDP.Sync.sessionTitle ? SDP.Sync.sessionTitle() : '' }, busy: SDP.AI.state.busy, errors: SDP.AI.state.errors, msgs: SDP.AI.state.messages.map((m) => ({ role: m.role, engine: m.engine, stopped: m.stopped, content: String(m.content || '').slice(0, 160) })), pill: (document.getElementById('aiEnginePill') || {}).textContent, msgText: (document.getElementById('aiMessages') || {}).innerText ? document.getElementById('aiMessages').innerText.slice(0, 400) : '' }));
        console.log('WAIT TIMEOUT DUMP ' + JSON.stringify(st) + '\n  fn=' + String(fn).slice(0, 220));
      } catch (e2) {}
      throw e;
    }
  };

  await page.goto(origin + '/', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2600);
  await dismiss();
  await waitFn(() => !!(window.SDP && window.SDP.AI && window.SDP.AI.__mounted && window.SDP.Sync && window.SDP.Sync.isReady && window.SDP.Sync.isReady() && window.SDP.Sync.wordCount() > 0), null, 15000);

  /* runtime-only verifier for the test PIN 246813 (never shipped) */
  await page.evaluate(async () => {
    const v = await SDP.Sync.Vault.computePinVerifier('246813');
    SDP.Sync.config().pinVerifier = v;
    SDP.Sync.Vault.resetLock();
  });

  /* ══ 1. mount + labels ══ */
  await page.locator('#tab-practice').tap();
  await page.waitForTimeout(500);
  check('B1.1 Practice tab now shows the AI Chat screen (real tap)', await page.evaluate(() => !!document.querySelector('#screen-practice.active') && !!document.querySelector('#aiChatApp') && getComputedStyle(document.getElementById('aiChatApp')).display !== 'none'));
  check('B1.2 Tab labels renamed to AI Chat (mobile + rail)', await page.evaluate(() => document.getElementById('tab-practice').textContent.trim() === 'AI Chat' && document.getElementById('rail-practice').textContent.trim() === 'AI Chat' && !document.querySelector('#tab-practice [data-i18n="tabPractice"]')));
  const toolsClosed0 = await page.evaluate(() => { const d = document.getElementById('aiPracticeTools'); const b = document.getElementById('aiPracticeToggle'); const body = document.getElementById('aiPracticeBody'); const st = document.getElementById('pracStage'); return { ok: !!d && d.tagName === 'DIV' && !!b && b.tagName === 'BUTTON' && b.getAttribute('aria-expanded') === 'false' && b.getAttribute('aria-controls') === 'aiPracticeBody' && !!body && body.hidden === true && !!st && !!document.querySelector('[data-prac="quiz"]'), label: b ? b.textContent : '' }; });
  await page.locator('#aiPracticeToggle').tap();
  await page.waitForTimeout(250);
  const toolsOpen = await page.evaluate(() => { const b = document.getElementById('aiPracticeToggle'); const body = document.getElementById('aiPracticeBody'); const st = document.getElementById('pracStage'); return { expanded: b.getAttribute('aria-expanded') === 'true', hidden: body.hidden, visible: !!st && st.offsetHeight > 0 }; });
  await page.locator('#aiPracticeToggle').tap();
  await page.waitForTimeout(200);
  const toolsClosed1 = await page.evaluate(() => ({ expanded: document.getElementById('aiPracticeToggle').getAttribute('aria-expanded') === 'false', hidden: document.getElementById('aiPracticeBody').hidden }));
  check('B1.3 Old troubleshooting Practice UI is a secondary Study tools disclosure (tap opens + closes)', toolsClosed0.ok && /Study tools/.test(toolsClosed0.label) && toolsOpen.expanded && toolsOpen.hidden === false && toolsOpen.visible && toolsClosed1.expanded && toolsClosed1.hidden === true, JSON.stringify({ toolsClosed0, toolsOpen, toolsClosed1 }));
  check('B1.4 Floating feedback FAB retired on AI Chat screen (no overlap)', await page.locator('#sdpFeedbackFab:visible').count() === 0);
  check('B1.5 Composer + Send disabled until text is typed', await page.evaluate(() => document.getElementById('aiSend').disabled === true && !!document.getElementById('aiInput')));
  await page.screenshot({ path: path.join(SHOTS, 'ai_chat_390.png') });

  /* ══ 2. word-set generation via real tap (streaming SSE, keyless engine) ══ */
  await page.locator('#aiChips .ai-chip', { hasText: '10 B1 words about food' }).tap();
  await waitFn(() => document.querySelectorAll('#aiMessages .ai-row.assistant .ai-word').length === 3, null, 12000);
  const vis = await page.evaluate(() => { const m = document.querySelectorAll('#aiMessages .ai-row'); const last = m[m.length - 1].getBoundingClientRect(); const c = document.querySelector('#aiChatApp .ai-composer').getBoundingClientRect(); const h = document.getElementById('aiMessages').getBoundingClientRect(); return { msgBottom: Math.round(last.bottom), compTop: Math.round(c.top), hostBottom: Math.round(h.bottom), scrollY: Math.round(window.scrollY), docH: document.documentElement.scrollHeight, trace: SDP.AI.__test.scrollTrace().slice(-3) }; });
  check('B2.6b Latest reply ends above the sticky composer (not hidden behind the input box)', vis.msgBottom <= vis.compTop + 1 && vis.msgBottom > vis.compTop - 120, JSON.stringify(vis));
  await page.waitForTimeout(300);
  const gen = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#aiMessages .ai-word'));
    const first = cards[0];
    const links = first ? Array.from(first.querySelectorAll('.ai-links a')).map((a) => a.getAttribute('href')) : [];
    return {
      cards: cards.length,
      flags: Array.from(document.querySelectorAll('#aiMessages .ai-flag')).map((n) => n.textContent),
      links,
      pill: document.getElementById('aiEnginePill').textContent,
      pillState: document.getElementById('aiEnginePill').getAttribute('data-state'),
      saved: (JSON.parse(localStorage.getItem('sdp.ai.chat.v1') || '[]') || []).length,
      userMsg: (document.querySelector('#aiMessages .ai-row.user .ai-msg-text') || {}).textContent || '',
      firstWord: first ? first.querySelector('h4').textContent : ''
    };
  });
  check('B2.1 Word set renders 3 structured cards from the streamed reply', gen.cards === 3 && gen.firstWord === 'colour', JSON.stringify(gen.cards));
  check('B2.2 Local British check flags US spelling and missing IPA slashes', gen.flags.some((f) => /American spelling: color/.test(f)) && gen.flags.some((f) => /IPA should be in/.test(f)), gen.flags.join(' | '));
  check('B2.3 Verify links point at Cambridge Dictionary and Madura Online', gen.links.length === 2 && /dictionary\.cambridge\.org\/dictionary\/english\/colour/.test(gen.links[0]) && /maduraonline\.com/.test(gen.links[1]), gen.links.join(','));
  check('B2.4 Engine pill reports the keyless engine honestly', /keyless AI \(apillmfree\)/.test(gen.pill) && gen.pillState === 'ok', gen.pill + '/' + gen.pillState);
  check('B2.5 Conversation saved locally; user prompt stored', gen.saved >= 2 && /Generate 10 British English B1 dictation words about food/.test(gen.userMsg), gen.saved);
  check('B2.6 Raw sdp-words block is not shown to the learner', await page.evaluate(() => { const t = document.querySelector('#aiMessages .ai-row.assistant .ai-msg-text').innerText; return !/sdp-words/.test(t) && !/"w":/.test(t) && /Here is a British English B1 set/.test(t) && /verify before class/.test(t); }));
  await page.screenshot({ path: path.join(SHOTS, 'ai_words_390.png'), fullPage: false });

  /* copy button */
  await page.locator('#aiMessages .ai-row.assistant .ai-msg-actions button', { hasText: /^Copy$/ }).last().tap();
  await page.waitForTimeout(300);
  check('B2.7 Copy button responds without error', pageErrors.length === 0, pageErrors.join(' | '));

  /* ══ 3. voice: dictionary fallback, then proxy TTS new clip, cache reuse, controls ══ */
  const playButtons = page.locator('#aiMessages .ai-word button', { hasText: 'Play' });
  await playButtons.nth(0).tap();
  await waitFn(() => /dictionary audio/i.test((document.getElementById('aiPlayerStatus') || {}).textContent || ''), null, 8000);
  const v1 = await page.evaluate(() => ({ status: document.getElementById('aiPlayerStatus').textContent, reused: SDP.AI.state.audio.reused, visible: !document.getElementById('aiPlayer').hidden, text: document.getElementById('aiPlayerText').textContent }));
  check('B3.1 Play on a word card speaks via the British dictionary fallback when no proxy is set', /British dictionary audio \(free fallback\)/.test(v1.status) && v1.reused === false && v1.visible && v1.text === 'colour', JSON.stringify(v1));
  await sleep(200);
  await page.locator('#aiPlayerToggle').tap();
  await page.waitForTimeout(150);
  const paused = await page.evaluate(() => document.getElementById('aiPlayerStatus').textContent);
  check('B3.2 Player pause works (status changes)', /Paused/i.test(paused), paused);
  await page.locator('#aiPlayerRepeat').tap();
  await page.locator('#aiPlayerRate').tap();
  const ctrl = await page.evaluate(() => ({ rep: document.getElementById('aiPlayerRepeat').getAttribute('aria-pressed'), rate: document.getElementById('aiPlayerRate').textContent, loop: SDP.AI.state.audio.repeat }));
  check('B3.3 Repeat toggle + speed control respond', ctrl.rep === 'true' && ctrl.rate === '0.8×' && ctrl.loop === true, JSON.stringify(ctrl));
  await page.locator('#aiPlayerRate').tap(); await page.locator('#aiPlayerRate').tap();
  const rateBack = await page.locator('#aiPlayerRate').textContent();
  check('B3.4 Speed cycles 0.8× → 1.2× → 1×', rateBack === '1×', rateBack);
  await page.locator('#aiPlayerClose').tap();
  check('B3.5 Close button stops playback and hides the player', await page.evaluate(() => document.getElementById('aiPlayer').hidden === true));
  await page.screenshot({ path: path.join(SHOTS, 'ai_player_390.png') });

  /* configure the proxy URL through the real AI settings UI */
  await openSettings();
  await page.locator('#aiProxyBase').fill('https://proxy.example.test');
  await page.locator('#aiProxySave').tap();
  await page.waitForTimeout(300);
  check('B3.6 Proxy URL saves from AI settings', await page.evaluate(() => JSON.parse(localStorage.getItem('sdp.ai.settings.v1')).proxyBase === 'https://proxy.example.test' && !document.getElementById('aiSettingsPanel').hidden));

  await playButtons.nth(1).tap();
  await waitFn(() => /New clip generated/.test((document.getElementById('aiPlayerStatus') || {}).textContent || ''), null, 8000);
  const v2 = await page.evaluate(() => ({ status: document.getElementById('aiPlayerStatus').textContent, reused: SDP.AI.state.audio.reused, text: SDP.AI.state.audio.text }));
  check('B3.7 New clip is generated via proxy TTS and labelled as new', /New clip generated — saved to cache for reuse/.test(v2.status) && v2.reused === false && v2.text === 'practise', JSON.stringify(v2));
  await page.waitForTimeout(2400);
  await page.locator('#aiPlayerClose').tap();
  await playButtons.nth(1).tap();
  await waitFn(() => /Reused cached clip/.test((document.getElementById('aiPlayerStatus') || {}).textContent || ''), null, 8000);
  const v3 = await page.evaluate(() => ({ status: document.getElementById('aiPlayerStatus').textContent, reused: SDP.AI.state.audio.reused }));
  check('B3.8 Same clip is reused from cache (no second TTS call, honest label)', /Reused cached clip — no credits spent/.test(v3.status) && v3.reused === true, JSON.stringify(v3));
  await page.locator('#aiPlayerClose').tap();

  /* ══ 4. chat engines: proxy, fallback, stop, regenerate, total failure, clear ══ */
  await page.locator('#aiInput').fill('Hello tutor, who are you?');
  await page.locator('#aiSend').tap();
  await waitFn(() => /Hello from the proxy\./.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 10000);
  const px = await page.evaluate(() => ({ pill: document.getElementById('aiEnginePill').textContent, last: document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text').textContent }));
  check('B4.1 Proxy engine answers and shows the provider that served it', /Hello from the proxy\./.test(px.last) && /Smart Dictation AI proxy · inferway/.test(px.pill), JSON.stringify(px));

  modes.proxy = 'fail';
  await page.locator('#aiInput').fill('Fallback question please');
  await page.locator('#aiSend').tap();
  await waitFn(() => /Tutor reply: Fallback question/.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 10000);
  const fb = await page.evaluate(() => ({ pill: document.getElementById('aiEnginePill').textContent, last: document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text').textContent }));
  check('B4.2 Proxy 503 fails over to the free keyless engine', /keyless AI \(apillmfree\)/.test(fb.pill) && /Tutor reply: Fallback question/.test(fb.last), JSON.stringify(fb));
  modes.proxy = 'ok';

  /* stop while streaming */
  await openSettings();
  await page.locator('#aiProxyBase').fill('');
  await page.locator('#aiProxySave').tap();
  await page.waitForTimeout(200);
  modes.apillmfree = 'slow';
  await page.locator('#aiInput').fill('Slow question that will be stopped');
  await page.locator('#aiSend').tap();
  await page.waitForTimeout(350);
  const stopVisible = await page.locator('#aiStop:visible').count();
  await page.locator('#aiStop').tap();
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => ({ busy: SDP.AI.state.busy, meta: (document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-meta') || {}).textContent || '', stopHidden: document.getElementById('aiStop').hidden, lastRole: (document.querySelector('#aiMessages .ai-row.assistant:last-child') || {}).className }));
  check('B4.3 Stop button is visible while generating and cancels the reply', stopVisible === 1 && st.busy === false && /Stopped by you\./.test(st.meta) && st.stopHidden === true, JSON.stringify(st));
  modes.apillmfree = 'ok';

  /* regenerate */
  await page.locator('#aiInput').fill('Regenerate please');
  await page.locator('#aiSend').tap();
  await waitFn(() => /Regenerated answer/.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 10000);
  const beforeRegen = await page.locator('#aiMessages .ai-row').count();
  await page.locator('#aiRegen').tap();
  await waitFn(() => /Regenerated answer/.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 10000);
  await page.waitForTimeout(300);
  const afterRegen = await page.locator('#aiMessages .ai-row').count();
  check('B4.4 Regenerate replaces the last reply instead of appending', afterRegen === beforeRegen, beforeRegen + ' -> ' + afterRegen);

  /* total failure */
  modes.apillmfree = 'fail'; modes.pollinations = 'fail';
  await page.locator('#aiInput').fill('Nobody is home');
  await page.locator('#aiSend').tap();
  await waitFn(() => !!document.querySelector('#aiMessages .ai-row.error'), null, 10000);
  const errTxt = await page.evaluate(() => document.querySelector('#aiMessages .ai-row.error').textContent);
  check('B4.5 With every engine down the agent explains honestly and offers offline tools', /could not reach an AI engine/.test(errTxt) && /Study tools below/.test(errTxt) && /proxy URL/.test(errTxt), errTxt.slice(0, 140));
  modes.apillmfree = 'ok'; modes.pollinations = 'ok';

  /* clear chat via confirm */
  await page.locator('#aiClearBtn').tap();
  await page.waitForSelector('#aiConfirmModal', { timeout: 4000 });
  await page.locator('#aiConfOk').tap();
  await page.waitForTimeout(300);
  check('B4.6 Clear chat (confirmed) empties the conversation', await page.evaluate(() => document.querySelectorAll('#aiMessages .ai-row').length === 0 && SDP.AI.state.messages.length === 0));

  /* ══ 5. diagnostics + safe fixes ══ */
  await page.locator('#aiChips .ai-chip', { hasText: 'Check the app for problems' }).tap();
  await waitFn(() => document.querySelectorAll('#aiMessages .ai-diag .ai-kv').length >= 8, null, 10000);
  const diag = await page.evaluate(() => ({ kvs: Array.from(document.querySelectorAll('#aiMessages .ai-diag .ai-kv')).map((n) => n.textContent), fixes: Array.from(document.querySelectorAll('#aiMessages .ai-fixrow button')).map((b) => b.textContent), audit: SDP.AI.auditList().map((a) => a.action) }));
  check('B5.1 Diagnostics reads real app state (30 words, voices, SW, caches, engine)', diag.kvs.some((k) => /Words loaded/.test(k) && /30 words/.test(k)) && diag.kvs.some((k) => /Voice coverage/.test(k)) && diag.kvs.some((k) => /Service worker/.test(k)) && diag.kvs.some((k) => /AI engine/.test(k)), diag.kvs.join(' | ').slice(0, 300));
  check('B5.2 One-tap fix buttons are rendered and audit log records the diagnosis', diag.fixes.length === 6 && diag.fixes.some((f) => /Clear stale cache/.test(f)) && diag.audit.indexOf('tool_diagnose_app') >= 0, diag.fixes.join(','));
  await page.screenshot({ path: path.join(SHOTS, 'ai_diag_390.png') });

  await page.locator('#aiMessages .ai-fixrow button', { hasText: 'Clear stale cache' }).tap();
  await page.waitForSelector('#aiConfirmModal', { timeout: 4000 });
  const confTitle = await page.locator('#aiConfTitle').textContent();
  await page.locator('#aiConfOk').tap();
  await waitFn(() => /Cleared \d+ stale app cache|no stale app caches/i.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 8000);
  const cacheMsg = await page.locator('#aiMessages .ai-row.assistant:last-child .ai-msg-text').textContent();
  check('B5.3 Clear stale cache asks for confirmation first, then reports what changed', /Clear stale app caches\?/.test(confTitle) && /caches/i.test(cacheMsg) && /kept/.test(cacheMsg), confTitle + ' :: ' + cacheMsg);
  check('B5.4 Audit log recorded the cache-clearing tool run', await page.evaluate(() => SDP.AI.auditList().some((a) => a.action === 'tool_clear_stale_cache' && a.result === 'ok')));

  await ctx.setOffline(true);
  await page.waitForTimeout(200);
  await page.locator('#aiMessages .ai-fixrow button', { hasText: 'Resync session' }).tap();
  await page.waitForSelector('#aiConfirmModal', { timeout: 4000 });
  await page.locator('#aiConfOk').tap();
  await waitFn(() => /offline/i.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 8000);
  const offMsg = await page.locator('#aiMessages .ai-row.assistant:last-child .ai-msg-text').textContent();
  check('B5.5 Resync while offline refuses honestly and changes nothing', /You are offline/.test(offMsg) && /unchanged/.test(offMsg), offMsg);
  await ctx.setOffline(false);

  /* ══ 6. PIN gate, wrong PIN, admin session countdown + expiry ══ */
  await page.locator('#aiMessages .ai-fixrow button', { hasText: 'Repair word metadata' }).tap();
  await page.waitForSelector('#aiPinModal', { timeout: 4000 });
  const pinMeta = await page.evaluate(() => ({ type: document.getElementById('aiPinInput').type, label: document.getElementById('aiPinTitle').textContent, body: document.querySelector('#aiPinModal p').textContent }));
  check('B6.1 Privileged fix opens a secure PIN prompt explaining why', pinMeta.type === 'password' && /Lecturer PIN required/.test(pinMeta.label) && /never shown or stored/.test(pinMeta.body), JSON.stringify(pinMeta));
  const msgCountBefore = await page.evaluate(() => SDP.AI.state.messages.length);
  await page.locator('#aiPinInput').fill('000000');
  await page.locator('#aiPinOk').tap();
  await waitFn(() => /Wrong PIN/.test((document.getElementById('aiPinErr') || {}).textContent || ''), null, 6000);
  const wrong = await page.evaluate(() => ({ err: document.getElementById('aiPinErr').textContent, active: SDP.AI.isAdminActive(), msgs: SDP.AI.state.messages.length, audit: SDP.AI.auditList().map((a) => a.action), modal: !!document.getElementById('aiPinModal') }));
  check('B6.2 Wrong PIN: no action taken, clear error, no admin session, audit entry', /Wrong PIN — nothing was changed/.test(wrong.err) && wrong.active === false && wrong.msgs === msgCountBefore && wrong.modal === true && wrong.audit.indexOf('admin_pin_wrong') >= 0, JSON.stringify(wrong));
  await page.screenshot({ path: path.join(SHOTS, 'ai_pin_modal_390.png') });
  await page.locator('#aiPinInput').fill('246813');
  await page.locator('#aiPinOk').tap();
  await waitFn(() => SDP.AI.isAdminActive() === true, null, 8000);
  await waitFn(() => /metadata is already clean|Repaired/.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, 8000);
  const adm = await page.evaluate(() => ({ pill: document.getElementById('aiAdminPill').textContent, hidden: document.getElementById('aiAdminPill').hidden, repair: document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text').textContent, audit: SDP.AI.auditList().map((a) => a.action) }));
  check('B6.3 Correct PIN unlocks a temporary admin session with visible countdown', /Admin session: \d+s/.test(adm.pill) && adm.hidden === false && adm.audit.indexOf('admin_session_started') >= 0, JSON.stringify(adm));
  check('B6.4 Privileged repair runs only after the PIN and is audit-logged', /metadata is already clean|Repaired/.test(adm.repair) && adm.audit.indexOf('tool_repair_word_metadata') >= 0, adm.repair);
  await page.evaluate(() => { SDP.AI.state.admin.until = Date.now() + 400; });
  await page.waitForTimeout(900);
  const exp = await page.evaluate(() => ({ active: SDP.AI.isAdminActive(), pillHidden: document.getElementById('aiAdminPill').hidden, ended: SDP.AI.auditList().filter((a) => a.action === 'admin_session_ended').length }));
  check('B6.5 Admin session expires automatically and hides the countdown', exp.active === false && exp.pillHidden === true && exp.ended >= 1, JSON.stringify(exp));
  await page.locator('#aiMessages .ai-fixrow button', { hasText: 'Repair word metadata' }).tap();
  await page.waitForSelector('#aiPinModal', { timeout: 4000 });
  await page.locator('#aiPinCancel').tap();
  await page.waitForTimeout(200);
  check('B6.6 After expiry the same action asks for the PIN again; Cancel does nothing', await page.evaluate(() => !document.getElementById('aiPinModal') && SDP.AI.isAdminActive() === false && SDP.AI.auditList().some((a) => a.action === 'admin_pin_cancelled')));

  /* visibility hide clears admin + secrets */
  await page.locator('#aiMessages .ai-fixrow button', { hasText: 'Repair word metadata' }).tap();
  await page.waitForSelector('#aiPinModal', { timeout: 4000 });
  await page.locator('#aiPinInput').fill('246813');
  await page.locator('#aiPinOk').tap();
  await waitFn(() => SDP.AI.isAdminActive() === true, null, 8000);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(200);
  const hid = await page.evaluate(() => ({ active: SDP.AI.isAdminActive(), pin: SDP.AI.state.vaultPin }));
  check('B6.7 Hiding the tab locks the admin session immediately and clears the PIN from memory', hid.active === false && !hid.pin, JSON.stringify(hid));
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });

  /* ══ 7. Studio → AI Providers ══ */
  await page.locator('#tab-studio').tap();
  await page.waitForTimeout(500);
  await dismiss();
  check('B7.1 Studio screen has the AI Providers panel', await page.locator('#aiStudioPanel:visible').count() === 1);
  check('B7.2 AI Providers is locked until the Lecturer PIN is entered', await page.locator('#aiStudioUnlockBtn:visible').count() === 1 && await page.locator('#aiProxyBaseStudio').count() === 0);
  await page.locator('#aiStudioUnlockBtn').tap();
  await page.waitForSelector('#aiPinModal', { timeout: 4000 });
  await page.locator('#aiPinInput').fill('246813');
  await page.locator('#aiPinOk').tap();
  await waitFn(() => !!document.getElementById('aiProxyBaseStudio'), null, 8000);
  check('B7.3 Correct PIN reveals the provider controls', await page.evaluate(() => !!document.getElementById('aiAdminTokenInput') === false && !!document.getElementById('aiDeviceVault') && /Proxy not configured/.test(document.getElementById('aiStudioStatePill').textContent)));

  /* device vault (experimental) */
  await page.locator('#aiDeviceVault summary').tap();
  await page.selectOption('#aiVaultProvider', 'inferway');
  await page.locator('#aiVaultKeyInput').fill('sk-device-test-1234567890');
  await page.locator('#aiVaultSaveBtn').tap();
  await waitFn(() => /Saved on this device as sk-d…7890/.test((document.getElementById('aiVaultStatus') || {}).textContent || ''), null, 8000);
  const vault = await page.evaluate(() => {
    const rawLS = localStorage.getItem('sdp.ai.vault.v1') || '';
    const ent = (JSON.parse(rawLS).entries || {}).inferway || {};
    return { plaintextInLS: rawLS.indexOf('sk-device-test-1234567890') >= 0, hasCt: !!ent.ct && !!ent.iv && !!ent.salt, mask: ent.mask, listText: document.getElementById('aiVaultList').textContent };
  });
  check('B7.4 Device vault encrypts the key (no plaintext in localStorage) and masks it', vault.plaintextInLS === false && vault.hasCt === true && vault.mask === 'sk-d…7890' && /sk-d…7890/.test(vault.listText), JSON.stringify(vault));
  const dec = await page.evaluate(async () => { try { const k = await SDP.AI.__test.deviceVaultGet('inferway', '246813'); return { ok: k === 'sk-device-test-1234567890' }; } catch (e) { return { ok: false, err: String(e.message) }; } });
  check('B7.5 Device vault decrypts only with the correct PIN', dec.ok === true, JSON.stringify(dec));

  /* proxy URL + admin token + providers list (mocked proxy admin API) */
  await page.locator('#aiProxyBaseStudio').fill('https://proxy.example.test');
  await page.locator('#aiProxySaveBtn').tap();
  await waitFn(() => !!document.getElementById('aiAdminTokenInput'), null, 6000);
  await page.locator('#aiAdminTokenInput').fill('test-admin-token');
  await waitFn(() => document.querySelectorAll('#aiProvidersList .ai-provrow').length === 2, null, 6000);
  const tok = await page.evaluate(() => ({ sess: sessionStorage.getItem('sdp.ai.adminToken'), ls: (localStorage.getItem('sdp.ai.settings.v1') || '') + (localStorage.getItem('sdp.ai.vault.v1') || '') + (localStorage.getItem('sdp.ai.chat.v1') || '') }));
  check('B7.6 Admin token lives in sessionStorage only, never in localStorage', tok.sess === 'test-admin-token' && tok.ls.indexOf('test-admin-token') < 0, JSON.stringify(tok.sess));
  const rows = await page.evaluate(() => Array.from(document.querySelectorAll('#aiProvidersList .ai-provrow')).map((r) => ({ id: r.getAttribute('data-provider'), text: r.textContent })));
  check('B7.7 Providers list shows status, keyless notice and masked-only key hints', rows.length === 2 && /keyless — no key needed/.test(rows[1].text) && /No key saved yet/.test(rows[0].text), JSON.stringify(rows).slice(0, 260));
  await page.screenshot({ path: path.join(SHOTS, 'ai_studio_panel_390.png'), fullPage: true });

  const row = page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"]');
  const keyIn = row.locator('.ai-key-input');
  await keyIn.fill('bad');
  await page.waitForTimeout(150);
  const inv1 = await row.locator('.ai-sstatus').textContent();
  check('B7.8 Too-short key is rejected locally as Invalid before any request', /Invalid — check the key/.test(inv1) && adminState.puts === 0, inv1);
  await keyIn.fill('sk-BADKEY-000000');
  await waitFn(() => { const s = document.querySelector('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-sstatus'); return s && /provider rejected this key/.test(s.textContent); }, null, 6000);
  check('B7.9 Auto-save after pause: provider-rejected key shows Invalid (422)', adminState.puts === 1 && /Invalid — the provider rejected this key/.test(await row.locator('.ai-sstatus').textContent()));
  await keyIn.fill('');
  await keyIn.fill('sk-GOODKEY-1234567890');
  await waitFn(() => { const s = document.querySelector('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-sstatus'); return s && /Saved and verified in 42 ms/.test(s.textContent); }, null, 6000);
  check('B7.10 Valid key: pause → Saving… → Saved and verified with live verification time (no separate save button)', adminState.puts === 2 && /Saved and verified in 42 ms/.test(await row.locator('.ai-sstatus').textContent()));
  await waitFn(() => /sk-G…7890/.test((document.querySelector('#aiProvidersList .ai-provrow[data-provider="inferway"]') || {}).textContent || ''), null, 6000);
  const maskedRow = await page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"]').textContent();
  check('B7.11 Saved key is shown masked only and the input is cleared', /sk-G…7890/.test(maskedRow) && (await page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-key-input').inputValue()) === '', maskedRow.slice(0, 160));

  const row2 = page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"]');
  await row2.locator('button', { hasText: 'Test connection' }).tap();
  await waitFn(() => /Connection OK · 30 ms/.test((document.querySelector('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-sstatus') || {}).textContent || ''), null, 6000);
  check('B7.12 Test connection reports the live result', adminState.tests === 1, String(adminState.tests));

  await page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"] button', { hasText: 'Refresh models' }).tap();
  await waitFn(() => /Models refreshed: 2 available/.test((document.querySelector('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-sstatus') || {}).textContent || ''), null, 6000);
  check('B7.13 Refresh models shows the refreshed model count', adminState.refreshes === 1, String(adminState.refreshes));

  await page.waitForTimeout(700);
  const prio = page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"] .ai-prio');
  await prio.fill('5');
  await prio.dispatchEvent('change');
  await page.waitForTimeout(500);
  check('B7.14 Route priority change is sent to the proxy', adminState.patches.some((p) => p.priority === 5), JSON.stringify(adminState.patches));

  await page.waitForTimeout(500);
  const enCb = page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"] input[type=checkbox]');
  await enCb.click();
  await page.waitForTimeout(500);
  check('B7.15 Enable/disable toggle is sent to the proxy', adminState.patches.some((p) => p.enabled === false), JSON.stringify(adminState.patches));

  await page.waitForTimeout(500);
  await page.locator('#aiProvidersList .ai-provrow[data-provider="inferway"] button', { hasText: 'Delete vault keys' }).tap();
  await page.waitForSelector('#aiConfirmModal', { timeout: 4000 });
  check('B7.16 Delete key asks for explicit confirmation naming the provider', /Delete the Inferway keys from the vault\?/.test(await page.locator('#aiConfTitle').textContent()));
  await page.locator('#aiConfOk').tap();
  await page.waitForTimeout(700);
  check('B7.17 Confirmed delete removes the key on the proxy', adminState.deletes === 1 && await page.evaluate(() => SDP.AI.auditList().some((a) => a.action === 'provider_key_deleted')));

  /* device vault delete */
  await page.waitForTimeout(300);
  const dvOpen = await page.evaluate(() => document.getElementById('aiDeviceVault').open);
  if (!dvOpen) await page.locator('#aiDeviceVault summary').tap();
  await page.locator('#aiVaultList button', { hasText: 'Delete' }).tap();
  await page.waitForSelector('#aiConfirmModal', { timeout: 4000 });
  await page.locator('#aiConfOk').tap();
  await page.waitForTimeout(300);
  check('B7.18 Device vault entry can be deleted (with confirmation)', await page.evaluate(() => !JSON.parse(localStorage.getItem('sdp.ai.vault.v1')).entries.inferway && /No device-vault keys/.test(document.getElementById('aiVaultList').textContent)));

  /* admin session expiry locks the panel and clears the admin token */
  await page.evaluate(() => { SDP.AI.state.admin.until = Date.now() + 400; });
  await page.waitForTimeout(900);
  const locked = await page.evaluate(() => ({ btn: !!document.getElementById('aiStudioUnlockBtn'), tok: sessionStorage.getItem('sdp.ai.adminToken'), active: SDP.AI.isAdminActive() }));
  check('B7.19 Expiry re-locks the Studio AI panel and clears the admin token', locked.btn === true && !locked.tok && locked.active === false, JSON.stringify(locked));

  /* ══ 8. lecturer update: new words replace old words; stale snapshots blocked ══ */
  await page.evaluate(() => SDP.AI.__test.snapshotLastGood());
  const beforePub = await page.evaluate(() => ({ words: SDP.Sync.words().map((w) => w.w), rev: SDP.Sync.version().syncRev, snapRev: SDP.AI.__test.storeGet('sdp.ai.lastGood.v1', {}).syncRev }));
  publishedMode = 'new';
  const upd = await page.evaluate(() => new Promise((resolve) => { SDP.Sync.checkForUpdates((e, r) => resolve({ err: e ? String(e.message || e) : '', r: r || null })); }));
  await page.waitForTimeout(500);
  const afterPub = await page.evaluate(() => ({ words: SDP.Sync.words().map((w) => w.w), title: SDP.Sync.sessionTitle(), rev: SDP.Sync.version().syncRev }));
  check('B8.1 Lecturer publish propagates: 5 new words replace the 30 old words', afterPub.words.length === 5 && afterPub.words[0] === 'alpha' && afterPub.title === 'New Topic' && afterPub.words.indexOf('ingredients') < 0, JSON.stringify({ upd: upd.r && { ok: upd.r.ok, changed: upd.r.changed }, after: afterPub }));
  check('B8.2 Snapshot taken before the publish is older than the live revision', beforePub.snapRev < afterPub.rev && beforePub.rev < afterPub.rev, beforePub.rev + ' < ' + afterPub.rev);

  const restoreBlocked = await page.evaluate(() => SDP.AI.__test.tools.restore());
  check('B8.3 Restoring the old snapshot is refused while a newer update is published (old words never return)', /blocked on purpose/.test(restoreBlocked.summary) && await page.evaluate(() => SDP.Sync.wordCount() === 5 && SDP.Sync.words()[0].w === 'alpha'), restoreBlocked.summary);

  await page.evaluate(() => SDP.Sync.checkForUpdates(() => {}));
  publishedMode = 'stale';
  const stale = await page.evaluate(() => SDP.AI.__test.tools.resync());
  check('B8.4 Resync refuses a stale session payload (rev older than the pointer)', /Resync stopped/.test(stale.summary) && await page.evaluate(() => SDP.Sync.wordCount() === 5 && SDP.Sync.words()[0].w === 'alpha'), stale.summary);

  /* returning device: reload keeps the newest session, old words stay gone */
  publishedMode = 'new';
  await page.reload({ waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2600);
  await dismiss();
  await waitFn(() => !!(window.SDP && window.SDP.Sync && window.SDP.Sync.isReady && window.SDP.Sync.isReady() && window.SDP.Sync.wordCount() > 0), null, 15000);
  const reloaded = await page.evaluate(() => ({ words: SDP.Sync.words().map((w) => w.w), title: SDP.Sync.sessionTitle(), aiMounted: !!(window.SDP.AI && window.SDP.AI.__mounted), chatKept: SDP.AI.state.messages.length, sesTitle: (SDP.Sync.session() || {}).session ? SDP.Sync.session().session.title : '' }));
  check('B8.5 Returning device reloads straight into the newest session (no hard refresh, no old words) and the AI agent re-mounts', reloaded.words.length === 5 && reloaded.words[0] === 'alpha' && reloaded.title === 'New Topic' && reloaded.sesTitle === 'New Topic' && reloaded.aiMounted === true, JSON.stringify(reloaded));

  /* CDN lag on reload: pointer is new but session.json leg still serves the old file.
     The cockpit must still boot with words (never a 0-word screen) and recover on the next update. */
  publishedMode = 'stale';
  await page.reload({ waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2800);
  await dismiss();
  await page.waitForTimeout(600);
  const staleBoot = await page.evaluate(() => ({ ready: !!(window.SDP && SDP.Sync.isReady && SDP.Sync.isReady()), n: SDP.Sync.wordCount(), title: SDP.Sync.sessionTitle(), body: document.body.innerText.slice(0, 120) }));
  check('B8.6 Reload during CDN lag (pointer new, session leg stale) still boots with a word list — never a 0-word screen', staleBoot.ready === true && staleBoot.n > 0, JSON.stringify(staleBoot));
  publishedMode = 'new';
  await page.locator('#tab-practice').tap().catch(() => {});
  await page.waitForTimeout(300);
  await page.evaluate(() => SDP.AI.__test.tools.refresh());
  await page.waitForTimeout(2500);
  const recovered = await page.evaluate(() => ({ words: SDP.Sync.words().map((w) => w.w), title: SDP.Sync.sessionTitle(), n: SDP.Sync.wordCount() }));
  check('B8.7 Next update check recovers the newest session (old baseline words never stay)', recovered.n === 5 && recovered.words[0] === 'alpha' && recovered.title === 'New Topic', JSON.stringify(recovered));

  /* ══ 9. accessibility + responsive screenshots ══ */
  await page.locator('#tab-practice').tap();
  await page.waitForTimeout(400);
  const axeSource = fs.readFileSync(path.join(ROOT, 'tests/node_modules/axe-core/axe.min.js'), 'utf8');
  await page.evaluate(axeSource);
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document.getElementById('aiChatApp'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0] && v.nodes[0].target }));
  });
  check('B9.1 axe-core WCAG 2 A/AA: no violations in the AI Chat app', axe.length === 0, JSON.stringify(axe).slice(0, 400));

  const sizes = [[360, 800, 'ai_chat_360.png'], [390, 844, 'ai_chat_390.png'], [768, 1024, 'ai_chat_768.png'], [1280, 800, 'ai_chat_1280.png']];
  for (const [w, h, name] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name) });
  }
  check('B9.2 Screenshots captured at 360 / 390 / 768 / 1280 widths', sizes.every(([, , n]) => fs.existsSync(path.join(SHOTS, n))));

  /* horizontal overflow check at 360px */
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, winW: window.innerWidth }));
  check('B9.3 No horizontal overflow at 360px on AI Chat', overflow.docW <= overflow.winW + 1, JSON.stringify(overflow));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const comp = await page.evaluate(() => { const s = document.getElementById('aiSend').getBoundingClientRect(); const t = document.getElementById('tabbar').getBoundingClientRect(); const i = document.getElementById('aiInput').getBoundingClientRect(); return { sendBottom: Math.round(s.bottom), inputTop: Math.round(i.top), tabTop: Math.round(t.top) }; });
  check('B9.3b Composer (input + Send) sits fully above the bottom tab bar on a 390px phone', comp.sendBottom <= comp.tabTop && comp.inputTop >= 0, JSON.stringify(comp));

  /* keyboard: genuine non-touch desktop context — type, Send enables, Enter sends */
  const desktopErrors = [];
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false, serviceWorkers: 'block' });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => desktopErrors.push(String(e.message).slice(0, 200)));
  page2.on('console', (m) => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_FAILED|ERR_ABORTED|ERR_INTERNET_DISCONNECTED|net::ERR/.test(t) && !/^Failed to load resource: the server responded with a status of/.test(t)) desktopErrors.push('console: ' + t.slice(0, 200)); } });
  await page2.route('**/*', routeHandler);
  await page2.goto(origin + '/', { waitUntil: 'load', timeout: 60000 });
  await page2.waitForTimeout(2600);
  await page2.evaluate(() => { ['guideModal', 'studioGuideModal', 'sdpFeedbackDrawer'].forEach((id) => { const g = document.getElementById(id); if (g) { g.hidden = true; g.setAttribute('aria-hidden', 'true'); } }); });
  await page2.waitForFunction(() => !!(window.SDP && SDP.AI && SDP.AI.__mounted && SDP.Sync.isReady && SDP.Sync.isReady() && SDP.Sync.wordCount() > 0), null, { timeout: 15000 });
  await page2.locator('#rail-practice').click();
  await page2.waitForTimeout(400);
  check('B9.4 Desktop (1280px, non-touch): AI Chat opens with a real click and desktop layout', await page2.evaluate(() => !!document.querySelector('#screen-practice.active') && !!document.querySelector('#aiChatApp') && document.getElementById('aiChatTitle').textContent === 'AI Chat'));
  await page2.locator('#aiInput').click();
  await page2.keyboard.type('Keyboard question please');
  const sendEnabled = await page2.evaluate(() => document.getElementById('aiSend').disabled === false);
  await page2.keyboard.press('Enter');
  await page2.waitForFunction(() => /Tutor reply: Keyboard question/.test((document.querySelector('#aiMessages .ai-row.assistant:last-child .ai-msg-text') || {}).textContent || ''), null, { timeout: 10000 });
  const kb = await page2.evaluate(() => ({ cleared: document.getElementById('aiInput').value === '', typed: (document.querySelector('#aiMessages .ai-row.user:last-of-type .ai-msg-text') || {}).textContent || '' }));
  check('B9.5 Keyboard on desktop: typing enables Send, Enter sends, composer clears', sendEnabled === true && kb.cleared === true);
  await page2.screenshot({ path: path.join(SHOTS, 'ai_chat_desktop_1280.png') });
  await ctx2.close();

  /* secret hygiene in browser storage */
  const secrets = await page.evaluate(() => {
    const all = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all.push(k + '=' + localStorage.getItem(k)); }
    const blob = all.join('\n');
    return { hasMockAdminToken: blob.indexOf('test-admin-token') >= 0, hasDeviceKey: blob.indexOf('sk-device-test-1234567890') >= 0, hasGoodKey: blob.indexOf('sk-GOODKEY-1234567890') >= 0, hasBadKey: blob.indexOf('sk-BADKEY-000000') >= 0, keys: all.length };
  });
  check('B9.6 No pasted API keys or admin token are stored in localStorage', secrets.hasMockAdminToken === false && secrets.hasDeviceKey === false && secrets.hasGoodKey === false && secrets.hasBadKey === false, JSON.stringify(secrets));
  check('B9.7 Zero uncaught page errors during the whole run (mobile + desktop contexts)', pageErrors.length === 0 && desktopErrors.length === 0, pageErrors.concat(desktopErrors).slice(0, 6).join(' | '));

  fs.writeFileSync(path.join(LOGDIR, 'ai-browser-results.json'), JSON.stringify({ at: new Date().toISOString(), origin, results }, null, 2));
  const fails = results.filter((r) => r.status === 'FAIL');
  console.log('\nAI BROWSER TEST — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
  await browser.close();
  await srv.close();
  if (fails.length) process.exitCode = 1;
})().catch((e) => { console.error('AI BROWSER TEST CRASH', e && e.stack || e); try { fs.writeFileSync(path.join(LOGDIR, 'ai-browser-crash.txt'), String(e && e.stack || e)); } catch (e2) {} process.exit(1); });
