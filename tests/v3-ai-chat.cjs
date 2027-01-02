#!/usr/bin/env node
'use strict';
/* G-V3 — real Chromium regression gate for the AI upgrade v3.0.0:
 * redesigned AI Chat (send, streaming render, stop, regenerate, clear + undo),
 * the 12-check health monitor, the emoji→SVG icon decorator, the Studio
 * provider panel placement (below the PIN gate) and responsive layout laws at
 * 360 / 390 / 768 / 1024 / 1440. No real provider is ever called: every
 * external request is answered locally with a mock SSE stream or aborted. */
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const serverChromium = require('@sparticuz/chromium');
require('./chromium-env.cjs').ensureChromiumLibs();
const { start } = require('./static-server.cjs');

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail).slice(0, 400) });
  return ok;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SSE = 'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\ndata: {"choices":[{"delta":{"content":"from the mock tutor."}}]}\n\ndata: [DONE]\n\n';

async function launch() {
  const executablePath = process.env.SDP_BROWSER_BIN || await serverChromium.executablePath();
  const args = serverChromium.args.filter((a) => ![
    '--single-process', '--disable-web-security', '--allow-running-insecure-content', '--disable-site-isolation-trials'
  ].includes(a));
  return chromium.launch({ headless: true, executablePath, args });
}

async function openApp(browser, origin, viewport, slow) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    window.__SDP_NO_LIVE__ = true;
    try { localStorage.setItem('sdp.guide_seen', '0.0.6.z'); localStorage.setItem('sdp.settings', JSON.stringify({ briefingSeen: '0.0.6.z' })); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  await context.route('**/*', async (route) => {
    const req = route.request(), url = req.url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    if (req.method() === 'POST' && /pollinations|apillmfree|openai|bariska|inferway|kitani|groq|cerebras|openrouter|generativelanguage|xevopay|workers\.dev|text\.pollinations/i.test(url)) {
      if (slow) await sleep(1800);
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: SSE }).catch(() => {});
    }
    if (req.method() !== 'GET' || !/\.(mp3|wav)$/i.test(url)) return route.abort();
    return route.abort();
  });
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  await sleep(700);
  return { context, page, errors };
}

async function openChat(page) {
  const tp = page.locator('#tab-practice');
  if (await tp.isVisible().catch(() => false)) await tp.click({ force: true });
  else await page.locator('#rail-practice').click({ force: true });
  await sleep(450);
}

(async () => {
  const server = await start({ root: ROOT });
  const origin = server.origin;
  const browser = await launch();
  try {
    /* ── 1. mobile 390: chat mounts, streaming reply, clear + undo ─────── */
    {
      const { context, page, errors } = await openApp(browser, origin, { width: 390, height: 844 }, false);
      await openChat(page);
      const mounted = await page.evaluate(() => {
        const q = (s) => document.querySelector(s);
        const app = q('#aiChatApp'), ta = q('#aiInput'), send = q('#aiSend');
        const r = (e) => e ? e.getBoundingClientRect() : null;
        const tb = q('#tabbar'); const tbTop = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect().top : window.innerHeight;
        return {
          active: !!q('#screen-practice.active'), hasApp: !!app, ta: !!ta, sendH: r(send) ? Math.round(r(send).height) : 0,
          composerBottom: r(q('.ai-composer')) ? Math.round(r(q('.ai-composer')).bottom) : 0, tbTop: Math.round(tbTop),
          chips: document.querySelectorAll('#aiChips .ai-chip').length, health: q('#aiHealthBar') ? q('#aiHealthBar').children.length : 0,
          emj: document.querySelectorAll('.sdp-emj').length, overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
        };
      });
      check('V3a mobile 390: AI Chat mounts in #screen-practice with composer, chips and health bar', mounted.active && mounted.hasApp && mounted.ta && mounted.chips >= 4 && mounted.health >= 10, JSON.stringify(mounted));
      check('V3b mobile 390: send button is a ≥40px control and the composer clears the tab bar', mounted.sendH >= 40 && mounted.composerBottom <= mounted.tbTop + 1, JSON.stringify(mounted));
      check('V3c mobile 390: no horizontal overflow on AI Chat', mounted.overflowX === 0, mounted.overflowX);
      check('V3d iconify decorator replaced legacy emoji with inline SVG spans', mounted.emj >= 10, mounted.emj);

      await page.fill('#aiInput', 'Hello tutor');
      await page.locator('#aiSend').click();
      let rows = 0, reply = '';
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        const st = await page.evaluate(() => ({ n: document.querySelectorAll('#aiMessages .ai-row').length, t: Array.from(document.querySelectorAll('#aiMessages .ai-msg-text')).map((e) => e.textContent).join(' | ') }));
        rows = st.n; reply = st.t;
        if (rows >= 2 && /mock tutor/.test(st.t)) break;
      }
      check('V3e sending a message renders the user bubble and the streamed tutor bubble', rows >= 2 && /Hello tutor/.test(reply) && /Hello from the mock tutor\./.test(reply), reply);
      const acts = await page.evaluate(() => {
        const b = document.querySelector('#aiMessages .ai-row.assistant');
        return b ? Array.from(b.querySelectorAll('.ai-act')).map((x) => x.textContent.trim()).join('|') : '';
      });
      check('V3f assistant bubble exposes Listen, Copy and Regenerate actions', /Listen/.test(acts) && /Copy/.test(acts) && /Regenerate/.test(acts), acts);

      await page.locator('#aiClearBtn').click({ force: true });
      await sleep(300);
      const modal = await page.locator('#aiConfirmModal').isVisible().catch(() => false);
      check('V3g Clear chat asks for confirmation first', modal, modal);
      await page.locator('#aiConfOk').click({ force: true });
      await sleep(400);
      const cleared = await page.evaluate(() => ({ rows: document.querySelectorAll('#aiMessages .ai-row').length, undo: !!document.querySelector('#aiUndoBar') && !document.querySelector('#aiUndoBar').hidden }));
      check('V3h confirming Clear empties the messages and shows the Undo bar', cleared.rows === 0 && cleared.undo, JSON.stringify(cleared));
      await page.locator('#aiUndoBtn').click({ force: true });
      await sleep(400);
      const undone = await page.evaluate(() => ({ rows: document.querySelectorAll('#aiMessages .ai-row').length, undoHidden: !!document.querySelector('#aiUndoBar').hidden }));
      check('V3i Undo restores the cleared conversation', undone.rows >= 2 && undone.undoHidden, JSON.stringify(undone));
      check('V3j mobile 390: no page errors during chat flows', errors.length === 0, errors.join(' | '));
      await context.close();
    }

    /* ── 2. Stop while streaming (slow mock) ───────────────────────────── */
    {
      const { context, page, errors } = await openApp(browser, origin, { width: 390, height: 844 }, true);
      await openChat(page);
      await page.fill('#aiInput', 'Slow question');
      await page.locator('#aiSend').click();
      await sleep(350);
      const busy = await page.evaluate(() => ({ stopVisible: !!document.querySelector('#aiStop') && !document.querySelector('#aiStop').hidden, sendDisabled: !!document.querySelector('#aiSend') && document.querySelector('#aiSend').disabled, busy: !!(window.SDP && SDP.AI && SDP.AI.isBusy && SDP.AI.isBusy()) }));
      check('V3k while streaming: Stop is visible, Send disabled and the agent reports busy', busy.stopVisible && busy.sendDisabled && busy.busy, JSON.stringify(busy));
      await page.locator('#aiStop').click({ force: true });
      await sleep(500);
      const stopped = await page.evaluate(() => ({ stopHidden: !!document.querySelector('#aiStop').hidden, busy: !!(window.SDP && SDP.AI && SDP.AI.isBusy && SDP.AI.isBusy()), rows: document.querySelectorAll('#aiMessages .ai-row').length }));
      check('V3l Stop cancels the in-flight reply and re-enables the composer', stopped.stopHidden && !stopped.busy && stopped.rows >= 2, JSON.stringify(stopped));
      check('V3m stop flow: no page errors', errors.length === 0, errors.join(' | '));
      await context.close();
    }

    /* ── 3. Health monitor + Studio gate ordering (mobile) ─────────────── */
    {
      const { context, page, errors } = await openApp(browser, origin, { width: 390, height: 844 }, false);
      await openChat(page);
      const health = await page.evaluate(() => {
        const bar = document.querySelector('#aiHealthBar'); if (!bar) return null;
        const first = bar.querySelector('.ai-hchip, button, span');
        if (first && first.click) first.click();
        const panel = document.querySelector('#aiHealthPanel');
        return { kids: bar.children.length, text: bar.textContent.replace(/\s+/g, ' ').slice(0, 220), open: !!panel && !panel.hidden, rows: panel ? panel.querySelectorAll('.ai-hrow').length : 0 };
      });
      check('V3n health bar lists at least 10 named checks', !!health && health.kids >= 10 && /Session/.test(health.text) && /Voice/.test(health.text), JSON.stringify(health));
      const healthAfter = await page.evaluate(() => { const p = document.querySelector('#aiHealthPanel'); return { open: !!p && !p.hidden, rows: p ? p.querySelectorAll('.ai-hrow').length : 0 }; });
      check('V3o tapping the health bar opens the details panel with one row per check', healthAfter.open && healthAfter.rows >= 10, JSON.stringify(healthAfter));

      await page.locator('#tab-studio').click({ force: true });
      await sleep(450);
      const studio = await page.evaluate(() => {
        const gate = document.querySelector('#studioGate'), panel = document.querySelector('#aiStudioPanel');
        let order = 'missing';
        if (gate && panel) order = (gate.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING) ? 'gate-first' : 'panel-first';
        return { order, gate: !!gate, panel: !!panel, panelHidden: !!panel && (panel.hidden || panel.offsetParent === null) };
      });
      check('V3p locked Studio shows the PIN gate before the AI Providers card', studio.order === 'gate-first' && studio.gate && studio.panel, JSON.stringify(studio));
      check('V3q Studio + health flow: no page errors', errors.length === 0, errors.join(' | '));
      await context.close();
    }

    /* ── 3b. Word-block parsing: fenced, bare-label, truncated, garbage ─── */
    {
      const { context, page, errors } = await openApp(browser, origin, { width: 390, height: 844 }, false);
      await openChat(page);
      const p = await page.evaluate(() => {
        const ps = window.SDP && SDP.AI && SDP.AI.__test && SDP.AI.__test.parseStructured;
        if (!ps) return { missing: true };
        const W = Array.from({ length: 10 }, (_, i) => ({ w: 'word' + i, p: '/wɜːd/', pos: 'n', m: 'meaning', si: 'අර්ථය', s: 'A word' + i + ' in a sentence.' }));
        const J = JSON.stringify(W);
        const fenced = ps('Intro\n```sdp-words\n' + J + '\n```\nOutro');
        const bare = ps('Here are 10 B1 food words: sdp-words ' + J);
        const bareFenceOpen = ps('Here you go:\n```sdp-words\n' + J.slice(0, 200));
        const cut = ps('So: sdp-words ' + J.slice(0, J.length - 40));
        const prose = ps('Hello! Just a normal answer.');
        const garbage = ps('sdp-words [ not json at all');
        const action = ps('x\n```sdp-action\n{"tool":"diagnose_app"}\n```');
        /* Exact defect seen live from the free keyless model on 2027-01-02 (run 5):
           a fenced sdp-words array where an object is missing its closing } and has a stray
           quote after the value: ..."trap":"stress: recipe (not RE-ci-pe)"),\n  {"w":"boil"... */
        const liveMalformed = '```sdp-words\n[\n  {"w":"ingredients","p":"/ɪnˈɡriːdiənts/","pos":"n","m":"food items needed for cooking","si":"අමුද්‍රව්‍ය","s":"Please check the ingredients first.","trap":"spelling: ingredients (not \'ingrediants\')"},\n  {"w":"recipe","p":"/ˈres.əpi/","pos":"n","m":"instructions for preparing a dish","si":"වට්ටෝරුව","s":"My grandmother\'s recipe makes the best cake.","trap":"stress: recipe (not RE-ci-pe)"),\n  {"w":"boil","p":"/bɔɪl/","pos":"v","m":"heat liquid until bubbles form","si":"තම්බන්න","s":"Boil the water before adding the pasta.","trap":"pronunciation: boil (not \'boil\')"}\n]\n```';
        const malformed = ps(liveMalformed);
        /* An unescaped double quote inside a value ("He said "hi", then left.") */
        const innerQuotes = ps('```sdp-words\n[{"w":"menu","p":"/ˈmenjuː/","pos":"n","m":"a list of dishes","si":"මෙනුව","s":"He said "hi", then left.","trap":"spelling: use "quotation" marks"}]\n```');
        /* Exact defect seen live from the free keyless model on 2027-01-02 (run 6 / dbg-live-b2):
           a fenced sdp-words array where values use the invalid JSON escape \' and the last object
           misses its closing } before a stray ]: ..."trap":"written as two words, not \'jetlag\'"]\n] */
        const liveEscape = "```sdp-words\n[\n  {\"w\":\"itinerary\",\"p\":\"/a\u026a\u02c8t\u026a\u0270.\u0259r.\u0259r.i/\",\"pos\":\"noun\",\"m\":\"a plan of a journey\",\"si\":\"\u0dc3\u0dd0\u0dbd\u0dc3\u0dd4\u0db8\",\"s\":\"We changed our itinerary at the last minute.\",\"trap\":\"often misspelled as \\'itenerary\\'\"},\n  {\"w\":\"jet lag\",\"p\":\"/\u02c8d\u0292et l\u00e6\u0261/\",\"pos\":\"noun phrase\",\"m\":\"tiredness after a long flight\",\"si\":\"\u0db8\u0d82\u0daf\u0dcf\u0dc0\",\"s\":\"It took me two days to recover from jet lag.\",\"trap\":\"written as two words, not \\'jetlag\\'\"]\n]\n```";
        const escaped = ps(liveEscape);
        /* Valid JSON escapes (\n, \u00e9, \") must be preserved untouched by the escape sanitiser. */
        const validEsc = ps("```sdp-words\n[{\"w\":\"caf\u00e9\",\"p\":\"/\u02c8k\u00e6fe\u026a/\",\"pos\":\"n\",\"m\":\"a coffee shop\",\"si\":\"\u0d9a\u0dd9\u0dcf\u0db1\",\"s\":\"Line1\\nLine2 \\\"quoted\\\"\",\"trap\":\"use \u00e9\"}]\n```");
        /* Hardening classes: objects separated by newlines with no commas; a trailing comma before ]; a raw line break inside a value. */
        const wA = '{"w":"alpha","p":"/ˈælfə/","pos":"n","m":"first letter","si":"අ","s":"Alpha is first.","trap":"spell: a-l-p-h-a"}';
        const wB = '{"w":"beta","p":"/ˈbiːtə/","pos":"n","m":"second letter","si":"බ","s":"Beta comes next.","trap":""}';
        const noCommas = ps('```sdp-words\n[' + wA + '\n' + wB + ']\n```');
        const trailComma = ps('```sdp-words\n[' + wA + ',]\n```');
        const rawNewline = ps('```sdp-words\n[{"w":"gamma","p":"/ɡ/","pos":"n","m":"third\nletter","si":"x","s":"line1\nline2","trap":""}]\n```');
        /* Live defect (run 7): a fenced block whose value misses its closing quote, followed by a second block cut off by the token limit with no closing fence. */
        const wDelta = '{"w":"delta","p":"/ˈdeltə/","pos":"n","m":"fourth letter","si":"ඩ","s":"Delta is fourth.","trap":""}';
        const brokenObj = '{"w":"alpha","p":"/ˈælfə/","pos":"n","m":"first letter","si":"අ","s":"Alpha is first.","trap":"not (a) first)},';
        const multiBlock = ps('```sdp-words\n[\n  ' + brokenObj + '\n  ' + wB + '\n]\n```\n\n```sdp-words\n[\n  {"w":"gamma","p":"/ɡ/","pos":"n","m":"truncated');
        /* Fence tag and array on the same line: ```sdp-words [ {...} ] */
        const sameLine = ps('Intro\n```sdp-words [ ' + wB + ', ' + wDelta + ' ]\n```\nOutro');
        /* The history sent back to the model must not contain a visible "[structured block omitted]" marker. */
        const st = window.SDP.AI.state;
        const keep = st.messages.slice();
        st.messages.length = 0;
        st.messages.push({ id: 'h1', role: 'user', content: 'Generate 10 B1 words about food.' });
        st.messages.push({ id: 'h2', role: 'assistant', content: '```sdp-words\n' + J + '\n```', engine: 'pollinations' });
        st.messages.push({ id: 'h3', role: 'assistant', content: 'Here are your words.\n```sdp-words\n' + J + '\n```\nTap a card to listen.' });
        const hist = window.SDP.AI.__test.historyForApi();
        st.messages.length = 0; for (const k of keep) st.messages.push(k);
        return {
          fenced: [fenced.words.length, fenced.display],
          bare: [bare.words.length, bare.display],
          bareFenceOpen: [bareFenceOpen.words.length, bareFenceOpen.display],
          cut: [cut.words.length, cut.display],
          prose: [prose.words.length, prose.display, prose.wordsError],
          garbage: [garbage.words.length, garbage.wordsError],
          action: [action.actions.length, action.display],
          malformed: [malformed.words.length, malformed.wordsError, malformed.display, malformed.words.map((w) => w.w).join(','), (malformed.words[1] || {}).trap || ''],
          innerQuotes: [innerQuotes.words.length, innerQuotes.wordsError, (innerQuotes.words[0] || {}).s || ''],
          hist: hist.map((h) => h.role + ':' + h.content.slice(0, 40)),
          escaped: [escaped.words.length, escaped.wordsError, escaped.display, escaped.words.map((w) => w.w).join('|'), (escaped.words[0] || {}).trap || '', (escaped.words[1] || {}).trap || ''],
          validEsc: [validEsc.words.length, validEsc.wordsError, (validEsc.words[0] || {}).s || '', (validEsc.words[0] || {}).w || ''],
          noCommas: [noCommas.words.length, noCommas.wordsError, noCommas.words.map((w) => w.w).join('|')],
          trailComma: [trailComma.words.length, trailComma.wordsError, trailComma.words.map((w) => w.w).join('|')],
          rawNewline: [rawNewline.words.length, rawNewline.wordsError, (rawNewline.words[0] || {}).s || ''],
          multiBlock: [multiBlock.words.length, multiBlock.wordsError, multiBlock.display, multiBlock.words.map((w) => w.w).join('|')],
          sameLine: [sameLine.words.length, sameLine.wordsError, sameLine.display, sameLine.words.map((w) => w.w).join('|')]
        };
      });
      check('V3t fenced sdp-words block still parses and is hidden from the display text', !p.missing && p.fenced[0] === 10 && p.fenced[1] === 'Intro\n\nOutro', JSON.stringify(p));
      check('V3u bare "sdp-words [ ... ]" reply (no fences) is salvaged into 10 words and hidden from display', !p.missing && p.bare[0] === 10 && !/sdp-words|"w"/.test(p.bare[1]), JSON.stringify(p.bare));
      check('V3v a reply cut off mid-array still yields the complete words (truncation repair)', !p.missing && p.cut[0] >= 8 && p.cut[0] <= 10 && !/sdp-words/.test(p.cut[1]), JSON.stringify(p.cut));
      check('V3w an unfenced fence opener + truncated array yields the complete words', !p.missing && p.bareFenceOpen[0] >= 1 && !/sdp-words|```/.test(p.bareFenceOpen[1]), JSON.stringify(p.bareFenceOpen));
      check('V3x plain prose is untouched and produces no words or error', !p.missing && p.prose[0] === 0 && p.prose[1] === 'Hello! Just a normal answer.' && p.prose[2] === '', JSON.stringify(p.prose));
      check('V3y an unreadable sdp-words block reports an error instead of rendering raw JSON as cards', !p.missing && p.garbage[0] === 0 && /valid JSON/.test(p.garbage[1]), JSON.stringify(p.garbage));
      check('V3z fenced sdp-action allowlisted tool block still parses and is hidden', !p.missing && p.action[0] === 1 && p.action[1] === 'x', JSON.stringify(p.action));
      check('V3zb a fenced sdp-words array with a missing } and a stray quote (the exact live defect) is repaired into 3 word cards with no error',
        !p.missing && p.malformed[0] === 3 && p.malformed[1] === '' && p.malformed[2] === '' && p.malformed[3] === 'ingredients,recipe,boil',
        JSON.stringify(p.malformed));
      check('V3zc unescaped double quotes inside a word value are escaped, not dropped or truncated',
        !p.missing && p.innerQuotes[0] === 1 && p.innerQuotes[1] === '' && /He said "hi", then left\./.test(p.innerQuotes[2]),
        JSON.stringify(p.innerQuotes));
      check('V3zd history sent to the model drops block-only turns and never contains the parrot-bait "[structured block omitted]" marker',
        !p.missing && p.hist.length === 2 && /^user:/.test(p.hist[0]) && /^assistant:Here are your words\./.test(p.hist[1]) && !p.hist.some((h) => /omitted|sdp-words|```/.test(h)),
        JSON.stringify(p.hist));
      check('V3zi live defect (run 6): invalid backslash-apostrophe escapes and a last object missing its } before a stray ] are repaired; apostrophes kept inside trap values',
        !p.missing && p.escaped[0] === 2 && p.escaped[1] === '' && p.escaped[2] === '' && p.escaped[3] === 'itinerary|jet lag' && p.escaped[4] === "often misspelled as 'itenerary'" && p.escaped[5] === "written as two words, not 'jetlag'",
        JSON.stringify(p.escaped));
      check('V3zj valid JSON escapes (newline, unicode, double quote) survive the repair path unchanged',
        !p.missing && p.validEsc[0] === 1 && p.validEsc[1] === '' && p.validEsc[2] === 'Line1\nLine2 "quoted"' && p.validEsc[3] === 'caf\u00e9',
        JSON.stringify(p.validEsc));
      check('V3zk objects separated only by newlines (missing commas) are joined and parsed into both word cards',
        !p.missing && p.noCommas[0] === 2 && p.noCommas[1] === '' && p.noCommas[2] === 'alpha|beta',
        JSON.stringify(p.noCommas));
      check('V3zl a trailing comma before ] is dropped and a raw line break inside a value is kept as a newline',
        !p.missing && p.trailComma[0] === 1 && p.trailComma[1] === '' && p.trailComma[2] === 'alpha' && p.rawNewline[0] === 1 && p.rawNewline[1] === '' && p.rawNewline[2] === 'line1\nline2',
        JSON.stringify([p.trailComma, p.rawNewline]));
      check('V3zm a missing closing quote in the first fenced block plus a trailing unclosed truncated block still yields the first block\'s word cards with both blocks hidden',
        !p.missing && p.multiBlock[0] >= 1 && p.multiBlock[1] === '' && p.multiBlock[2] === '' && p.multiBlock[3] === 'alpha',
        JSON.stringify(p.multiBlock));
      check('V3zn a fence tag on the same line as its array (```sdp-words [ ...) is parsed into both word cards and hidden from display',
        !p.missing && p.sameLine[0] === 2 && p.sameLine[1] === '' && p.sameLine[2] === 'Intro\n\nOutro' && p.sameLine[3] === 'beta|delta',
        JSON.stringify(p.sameLine));
      check('V3za word-block parser flow: no page errors', errors.length === 0, errors.join(' | '));
      /* ── 3b-2. Device-vault provider catalogue: live-verified keyed providers, no embedded keys ── */
      const agentSrc = fs.readFileSync(path.join(ROOT, 'data', 'sdp-ai-agent.js'), 'utf8');
      const cpBlock = (/var CLIENT_PROVIDERS = \{([\s\S]*?)\n \};/.exec(agentSrc) || ['', ''])[1];
      const entry = (id) => { const m = new RegExp(id + ": \\{([^\\n]+)").exec(cpBlock); if (!m) return null; const b = /base: '([^']+)'/.exec(m[1]), md = /model: '([^']+)'/.exec(m[1]); return { base: b && b[1], model: md && md[1], rest: m[1] }; };
      const eKit = entry('kitani'), eXe = entry('xevo'), eInf = entry('inferway');
      check('V3ze device vault offers Kitani, Xevo and Inferway with their live-verified base URLs and models',
        !!(eKit && eXe && eInf) && eKit.base === 'https://api.kitani.ai/v1' && eKit.model === 'qwen/qwen4-35b-a3b' &&
        eXe.base === 'https://api.xevopay.ru/v1' && eXe.model === 'gpt-6.1-sol' &&
        eInf.base === 'https://api.inferway.ai/v1' && eInf.model === 'qwen/qwen4-35b-a3b-uncensored' && /extra:\s*\{\s*thinking:\s*\{\s*type:\s*'disabled'\s*\}\s*\}/.test(eInf.rest),
        JSON.stringify({ eKit, eXe, eInf }));
      check('V3zf device-vault failover order prefers Kitani → Xevo → Inferway and provider extra options are merged into the request body',
        /var CLIENT_ORDER = \['kitani', 'xevo', 'inferway',/.test(agentSrc) &&
        /for \(i = 0; i < CLIENT_ORDER\.length; i\+\+\)/.test(agentSrc) &&
        /var payload = \{ model: prov\.model, messages: msgs, stream: true, max_tokens: 700, temperature: 0\.4 \}, ex = prov\.extra/.test(agentSrc) &&
        /payload\[pk\] = ex\[pk\]/.test(agentSrc) && /JSON\.stringify\(payload\)/.test(agentSrc),
        'order/merge wiring');
      check('V3zg no live provider key material is embedded in the public app script or the proxy catalogue',
        !/sk_kitani_[A-Za-z0-9_\-]{8,}/.test(agentSrc) && !/inferway_live_[A-Za-z0-9_\-]{8,}/.test(agentSrc) && !/sk-xevo-[A-Za-z0-9_\-]{6,}/.test(agentSrc) &&
        !/sk_kitani_[A-Za-z0-9_\-]{8,}|inferway_live_[A-Za-z0-9_\-]{8,}|sk-xevo-[A-Za-z0-9_\-]{6,}/.test(fs.readFileSync(path.join(ROOT, 'proxy', 'src', 'providers.mjs'), 'utf8')),
        'key pattern found in public source');
      /* The Studio device-vault <select> is built from CLIENT_PROVIDERS, so the three providers are selectable. */
      const selectOrder = Array.from(agentSrc.matchAll(/^  ([a-z_]+): \{ label:/gm)).map((m) => m[1]);
      const uiCss = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'sdp-ui.css'), 'utf8');
      check('V3zo narrow phones (max 380 px) retire the floating Feedback launcher on the Dict and Settings screens so it cannot cover their controls, while Player and Studio stay retired',
        /@media \(max-width: 380px\) \{[\s\S]{0,300}body:has\(#screen-dict\.active\) #sdpFeedbackFab,\s*body:has\(#screen-settings\.active\) #sdpFeedbackFab \{ display: none; \}/.test(uiCss) &&
        /body:has\(#screen-player\.active\) #sdpFeedbackFab \{ display: none; \}/.test(uiCss) &&
        /body:has\(#screen-studio\.active\) #sdpFeedbackFab[\s\S]{0,80}display: none !important/.test(uiCss),
        'css rule missing');
      check('V3zh device-vault provider select order starts with Kitani, Xevo, Inferway (then Groq, Cerebras, OpenRouter, OpenAI, Gemini)',
        selectOrder.slice(0, 8).join(',') === 'kitani,xevo,inferway,groq,cerebras,openrouter,openai,google_gemini', selectOrder.join(','));
      await context.close();
    }

    /* ── 3c. UI: an unfenced keyless reply renders word cards, not raw JSON ─ */
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await context.addInitScript(() => {
        window.__SDP_NO_LIVE__ = true;
        try { localStorage.setItem('sdp.guide_seen', '0.0.6.z'); localStorage.setItem('sdp.settings', JSON.stringify({ briefingSeen: '0.0.6.z' })); } catch (e) {}
      });
      const page = await context.newPage();
      const errs2 = [];
      page.on('pageerror', (e) => errs2.push(String(e && e.message || e)));
      const mockWords = [
        { w: 'ingredients', p: '/ɪnˈɡriː.di.ənts/', pos: 'n', m: 'food items used in cooking', si: 'අමුද්‍රව්‍ය', s: 'Please check the ingredients before you start cooking.' },
        { w: 'kitchen', p: '/ˈkɪtʃ.ɪn/', pos: 'n', m: 'room where food is prepared', si: 'මුළුතැන්ගෙය', s: 'She is washing up in the kitchen.' },
        { w: 'menu', p: '/ˈmen.juː/', pos: 'n', m: 'list of dishes in a restaurant', si: 'කෑම ලැයිස්තුව', s: 'The waiter handed us the menu.' }
      ];
      const bareReply = 'Here are 3 B1 food words: sdp-words ' + JSON.stringify(mockWords);
      await context.route('**/*', async (route) => {
        const req = route.request(), url = req.url();
        if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
        if (req.method() === 'POST' && /apillmfree/i.test(url)) return route.fulfill({ status: 503, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{"error":"down"}' }).catch(() => {});
        if (req.method() === 'POST' && /pollinations/i.test(url)) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: bareReply } }] }) }).catch(() => {});
        if (req.method() !== 'GET' || !/\.(mp3|wav)$/i.test(url)) return route.abort();
        return route.abort();
      });
      await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
      await sleep(700);
      await openChat(page);
      const chip = page.locator('#aiChips .ai-chip', { hasText: '10 B1 words about food' }).first();
      await chip.click({ force: true });
      let st = null;
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        st = await page.evaluate(() => {
          const rows = document.querySelectorAll('#aiMessages .ai-row');
          const last = rows[rows.length - 1];
          return {
            rows: rows.length,
            cards: last ? last.querySelectorAll('.ai-word').length : 0,
            ipa: last ? Array.from(last.querySelectorAll('.ai-ipa')).map((e) => e.textContent) : [],
            si: last ? last.querySelectorAll('.ai-si').length : 0,
            ex: last ? last.querySelectorAll('.ai-ex').length : 0,
            text: last ? last.textContent : ''
          };
        });
        if (st.cards >= 3) break;
      }
      check('V3zb unfenced keyless reply renders 3 word cards (IPA in slashes + Sinhala + example)', st && st.cards === 3 && st.si === 3 && st.ex === 3 && st.ipa.every((x) => /^\/.*\/ ·/.test(x)), JSON.stringify(st).slice(0, 500));
      check('V3zc raw sdp-words JSON is not shown in the rendered tutor bubble', st && !/sdp-words|"w":/.test(st.text), st ? st.text.slice(0, 300) : 'no state');
      check('V3zd unfenced word-card flow: no page errors', errs2.length === 0, errs2.join(' | '));
      await context.close();
    }

    /* ── 4. Responsive layout sweep: no page-level horizontal overflow ──── */
    for (const vp of [{ w: 360, h: 740 }, { w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1024, h: 768 }, { w: 1440, h: 900 }]) {
      const { context, page, errors } = await openApp(browser, origin, { width: vp.w, height: vp.h }, false);
      const seen = {};
      for (const name of ['home', 'practice', 'dict', 'settings', 'studio']) {
        const tab = page.locator('#tab-' + name);
        if (await tab.isVisible().catch(() => false)) await tab.click({ force: true });
        else { const rail = page.locator('#rail-' + name); if (await rail.count()) await rail.click({ force: true }); }
        await sleep(250);
        seen[name] = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
      }
      const bad = Object.keys(seen).filter((k) => seen[k] > 1);
      check('V3r ' + vp.w + 'x' + vp.h + ': no horizontal overflow on Home, AI Chat, Words, Settings, Studio', bad.length === 0, JSON.stringify(seen));
      check('V3s ' + vp.w + 'x' + vp.h + ': no page errors', errors.length === 0, errors.join(' | '));
      await context.close();
    }
  } finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
  }
  const fails = results.filter((r) => r.status === 'FAIL');
  console.log('\nV3-GATE v3-ai-chat.cjs — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
  results.forEach((r) => console.log((r.status === 'PASS' ? 'PASS  ' : 'FAIL  ') + r.test + (r.detail ? '  [' + r.detail + ']' : '')));
  if (fails.length) process.exitCode = 1;
})().catch((e) => { console.error('V3-GATE CRASH', e); process.exitCode = 1; });
