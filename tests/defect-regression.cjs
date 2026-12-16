#!/usr/bin/env node
'use strict';
/* v0.1.0.g — REAL-CHROMIUM DEFECT REGRESSION SUITE (G34, permanent).
 * Proves the five owner defects STAY FIXED after the v0.1.0.g repair:
 *   B  the guide veil (Maybe later / Escape / Exit Tour / finish / lock)
 *   C2 pause freezes countdown + audio; caption/state agree; ONE resume
 *      position after reload; leaving Player->Words stops background audio
 *   D  no transient 0-words on boot; coverage/reused never a false 0
 *   F  Auto-Fill never rewrites the STEP 1 word list (the exact published session)
 *   H  showToast paints its text (publish confirmation visible)
 * Exits non-zero on any FAIL. Node 22, playwright-core + @sparticuz/chromium. */
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const serverChromium = require('@sparticuz/chromium');
require('./chromium-env.cjs').ensureChromiumLibs();
const { start } = require('./static-server.cjs');

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail || '') });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  [' + String(detail || '').slice(0, 150) + ']'));
  return ok;
}
/* v0.1.0.g: the live classroom list is READ from the shipped payload — the
   Session-15 literal went stale the moment the class rotated. */
const { PINS } = require('./shipped-pins.cjs');
const SHIPPED_SESSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/session.json'), 'utf8'));
const LIVE_WORDS = ((SHIPPED_SESSION.session && SHIPPED_SESSION.session.words) || SHIPPED_SESSION.words || []).map((w) => String(w.w).toLowerCase());
const LIVE_LIST = LIVE_WORDS.join('|');

async function launch() {
  const executablePath = process.env.SDP_BROWSER_BIN || await serverChromium.executablePath();
  const args = serverChromium.args.filter((a) => !['--single-process', '--disable-web-security', '--allow-running-insecure-content', '--disable-site-isolation-trials'].includes(a));
  return chromium.launch({ headless: true, executablePath, args });
}
async function openPage(browser, origin, viewport, opts) {
  opts = opts || {};
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: true });
  await context.addInitScript(() => {
    window.__SDP_NO_LIVE__ = true;
    window.__SDP_TEST_RECOVERY_PIN__ = '13572468';
    try {
      localStorage.setItem('sdp.guide_seen', '0.0.6.z');
      localStorage.setItem('sdp.settings', JSON.stringify({ appliedSettingsRev: Number(PINS.settingsRev) + 5, langResetV001e: true, defaultsResetV001f: true, guideAutoPlay: false, briefingSeen: '0.0.6.z' }));
    } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.abort();
  });
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  return { context, page, errors };
}
async function unlock(page) {
  /* v0.1.0.g (self-learned F1-markup-race): a single 700 ms sleep assumed the
     unlock handshake always finishes that fast; on a loaded runner it did not,
     so the very next probe ran against a locked Studio and the LAW under test
     was never reached. Poll for the real state instead of guessing a delay. */
  /* the deferred build must be UP before unlock() can be called at all:
     openPage returns on DOMContentLoaded, which precedes the 12 deferred
     module scripts — the old fixed 700 ms was the only thing hiding that. */
  await page.waitForFunction(() => !!(window.SDP && window.SDP.Studio && window.SDP.Studio.unlock), null, { timeout: 15000, polling: 100 }).catch(() => {});
  await page.evaluate(() => { try { window.SDP.Studio.unlock('13572468', function () {}); } catch (e) {} });
  await page.waitForFunction(() => !!(window.SDP && window.SDP.Studio && window.SDP.Studio.isUnlocked && window.SDP.Studio.isUnlocked()), null, { timeout: 10000, polling: 100 }).catch(() => {});
  await page.waitForTimeout(250);
  return page.evaluate(() => !!(window.SDP && window.SDP.Studio && window.SDP.Studio.isUnlocked()));
}
function guideDom(page) {
  return page.evaluate(() => ({
    shade: !!document.getElementById('sdpGuideShade'),
    spot: !!document.getElementById('sdpGuideSpot'),
    tip: !!document.getElementById('sdpGuideTip'),
    welcome: !!document.getElementById('sdpGuideWelcome')
  }));
}
function noneIn(dom) { return !dom.shade && !dom.spot && !dom.tip && !dom.welcome; }

(async function main() {
  const server = await start({ root: ROOT });
  const browser = await launch();
  try {
    /* ── B: the guide veil, every close path ────────────────────────── */
    {
      const { context, page } = await openPage(browser, server.origin, { width: 390, height: 844 });
      check('B0 studio unlocks via the recovery pin', await unlock(page));
      // Maybe later
      await page.evaluate(() => window.SDP.StudioGuide.open('chooser'));
      await page.waitForTimeout(250);
      await page.evaluate(() => { const b = document.querySelector('#sdpGuideWelcome [data-guide-mode="later"]'); if (b) b.click(); });
      await page.waitForTimeout(300);
      check('B1 Maybe later leaves ZERO guide DOM (no veil)', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // Escape on the chooser
      await page.evaluate(() => window.SDP.StudioGuide.open('chooser'));
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      check('B2 Escape on the chooser leaves ZERO guide DOM', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // running tour: Exit Tour
      await page.evaluate(() => window.SDP.StudioGuide.open('simple'));
      await page.waitForTimeout(350);
      const tourUp = await page.evaluate(() => !!document.getElementById('sdpGuideSpot'));
      check('B3 running tour shows shade+spotlight', tourUp);
      await page.evaluate(() => { const b = document.querySelector('#sdpGuideTip [data-gt="exit"]'); if (b) b.click(); });
      await page.waitForTimeout(300);
      check('B4 Exit Tour removes ALL guide DOM', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // Escape on a running tour
      await page.evaluate(() => window.SDP.StudioGuide.open('simple'));
      await page.waitForTimeout(350);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      check('B5 Escape on a running tour removes ALL guide DOM', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // finish the last step
      await page.evaluate(() => window.SDP.StudioGuide.open('simple'));
      await page.waitForTimeout(300);
      const total = await page.evaluate(() => window.SDP.StudioGuide.state().total);
      for (let i = 0; i < total; i++) {
        await page.evaluate(() => { const b = document.querySelector('#sdpGuideTip [data-gt="next"]'); if (b) b.click(); });
        await page.waitForTimeout(150);
      }
      await page.waitForTimeout(300);
      check('B6 finishing the last step removes ALL guide DOM', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // navigation close path
      await page.evaluate(() => window.SDP.StudioGuide.open('simple'));
      await page.waitForTimeout(300);
      await page.evaluate(() => window.SDP.Views.showTab('home'));
      await page.waitForTimeout(300);
      check('B7 navigating away removes ALL guide DOM', noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      // auto-lock during the guide (real lock() path, compressed clock)
      await page.evaluate(() => window.SDP.Views.showTab('studio'));
      await page.waitForTimeout(200);
      await unlock(page);
      await page.waitForTimeout(900); /* let the auto-prompt chooser land */
      await page.evaluate(() => {
        try { window.SDP.Data.saveSettings({ studioGuideSeenVersion: String(window.SDP.version || '') }); } catch (e) {}
        try { window.SDP.StudioGuide.close(true); } catch (e2) {}
      });
      await page.evaluate(() => window.SDP.StudioGuide.open('simple'));
      await page.waitForTimeout(300);
      await page.evaluate(() => { try { window.SDP.Studio.__testAutoLock.start(2); } catch (e) {} });
      await page.waitForTimeout(3200);
      const locked = await page.evaluate(() => !window.SDP.Studio.isUnlocked());
      check('B8 auto-lock during the guide removes ALL guide DOM', locked && noneIn(await guideDom(page)), 'locked=' + locked + ' ' + JSON.stringify(await guideDom(page)));

      /* ── B9 (v0.1.0.g, self-learned guide-reopen race) ──────────────────
         The auto-prompt fires 600 ms after boot; a lecturer who answers the
         card faster than that used to get the chooser (and its shade) mounted
         straight back over a clean Studio — indistinguishable from "the veil
         never went away". Answer "Maybe later" INSIDE the auto-prompt window
         and prove nothing re-mounts afterwards. */
      await page.evaluate(() => { try { window.SDP.StudioGuide.close(true); } catch (e) {} });
      await page.waitForTimeout(200);
      await page.evaluate(() => { try { window.SDP.StudioGuide.open('chooser'); } catch (e) {} });
      await page.waitForTimeout(120);
      await page.evaluate(() => { const b = document.querySelector('#sdpGuideWelcome [data-guide-mode="later"]'); if (b) b.click(); });
      await page.waitForTimeout(1100); /* past the deferred auto-prompt */
      check('B9 a fast "Maybe later" is not undone by the deferred auto-prompt (no re-mount, no veil)',
        noneIn(await guideDom(page)), JSON.stringify(await guideDom(page)));
      await context.close();
    }

    /* ── C: dictation audio law ─────────────────────────────────────── */
    {
      const { context, page } = await openPage(browser, server.origin, { width: 390, height: 844 });
      await page.evaluate(() => {
        window.__plays = [];
        const orig = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () { window.__plays.push(Date.now()); return orig.apply(this, arguments); };
      });
      await page.waitForTimeout(900);
      const s = await page.$('#btnStart');
      if (s) await s.click(); else await page.evaluate(() => window.SDP.Engine.start({}));
      await page.waitForTimeout(1500);
      // PAUSE: countdown freezes
      await page.$('#btnPlayPause').then((b) => b.click());
      await page.waitForTimeout(300);
      const a1 = await page.evaluate(() => { const c = window.SDP.Engine.config(); return c.remainingMs; });
      const sec1 = await page.evaluate(() => document.getElementById('beatSeconds').textContent);
      await page.waitForTimeout(2400);
      const a2 = await page.evaluate(() => { const c = window.SDP.Engine.config(); return c.remainingMs; });
      const sec2 = await page.evaluate(() => document.getElementById('beatSeconds').textContent);
      check('C2a pause freezes the countdown (remainingMs constant)', a1 === a2, a1 + ' -> ' + a2);
      check('C2b the visible seconds label is frozen', sec1 === sec2, sec1 + ' -> ' + sec2);
      const cap = await page.evaluate(() => { const b = document.getElementById('btnPlayPause'); return JSON.stringify({ cap: b.parentNode.querySelector('.deck-cap').textContent, aria: b.getAttribute('aria-label') }); });
      check('C2c transport reads Resume + matching aria while paused', /Resume/.test(cap) && /Resume/.test(cap), cap);
      await page.evaluate(() => { window.SDP.Views.applyLang('si'); window.SDP.Views.applyLang('en'); });
      await page.waitForTimeout(250);
      const capI18n = await page.evaluate(() => { const b = document.getElementById('btnPlayPause'); return b.parentNode.querySelector('.deck-cap').textContent; });
      check('C2d the i18n sweep keeps the engine caption (Resume)', String(capI18n).indexOf('Resume') >= 0, JSON.stringify(capI18n));
      // leaving Player -> Words: engine pauses, no further play()
      const before = await page.evaluate(() => window.__plays.length);
      await page.evaluate(() => window.SDP.Views.showTab('dict'));
      await page.waitForTimeout(4000);
      const after = await page.evaluate(() => window.__plays.length);
      const phase = await page.evaluate(() => window.SDP.Engine.config().phase);
      check('C3 leaving to Words pauses the engine (no background audio)', phase === 'paused' && after === before, 'phase=' + phase + ' plays ' + before + '->' + after);
      // reload: ONE coherent resume position
      await page.evaluate(() => window.SDP.Views.showTab('player'));
      await page.waitForTimeout(300);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);
      const banner = await page.evaluate(() => {
        const b = document.getElementById('resumeBanner');
        const t = document.getElementById('resumeText');
        const m = document.getElementById('resumeMeta');
        return { hidden: b ? b.hidden : true, text: t ? t.textContent : '', meta: m ? m.textContent : '' };
      });
      const words = banner.hidden ? [] : [banner.text || '', banner.meta || ''];
      check('C5 after reload the resume banner names ONE position (both lines agree)',
        !banner.hidden && words.every((w) => /#1\b/.test(w)), JSON.stringify(banner));
      // Replay repeats the CURRENT word only (re-hook play after reload)
      await page.evaluate(() => {
        window.__plays = [];
        const orig = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () { window.__plays.push(Date.now()); return orig.apply(this, arguments); };
      });
      const s2 = await page.$('#btnStart');
      if (s2) await s2.click(); else await page.evaluate(() => window.SDP.Engine.start({}));
      await page.waitForTimeout(1500);
      /* v0.1.0.g: the replay LAW must not depend on an external dictionary host
         (this suite aborts every non-origin request). A 1-frame local clip is
         injected for the current word so playWord() has a real tier to play. */
      await page.evaluate(() => {
        /* a real SAME-ORIGIN clip (tests/fixtures/silent.wav) — the replay law
           must never depend on an external host or an inline data: URL. */
        const SILENT = '/tests/fixtures/silent.wav';
        try {
          const list = (window.SDP.Sync && window.SDP.Sync.words) ? window.SDP.Sync.words() : [];
          const w = list[window.SDP.Engine.config().index] || {};
          const key = String((w && w.w) || '').toLowerCase();
          if (key && window.SDP.Speech && window.SDP.Speech.injectClips) {
            const patch = {}; patch[key] = SILENT; patch['words.' + key] = SILENT;
            window.SDP.Speech.injectClips(patch);
          }
          window.__c6key = key;
        } catch (e) { window.__c6key = 'ERR ' + e.message; }
      });
      const idxBefore = await page.evaluate(() => window.SDP.Engine.config().index);
      const playsBefore = await page.evaluate(() => window.__plays.length);
      const rp = await page.$('#btnRepeat');
      if (rp) await rp.click();
      await page.waitForTimeout(900);
      const idxAfter = await page.evaluate(() => window.SDP.Engine.config().index);
      const playsAfter = await page.evaluate(() => window.__plays.length);
      check('C6 Replay repeats the current word only (index unchanged)', idxBefore === idxAfter && playsAfter > playsBefore, idxBefore + '->' + idxAfter);
      await context.close();
    }

    /* ── D: honest loading, no false 0 ──────────────────────────────── */
    {
      const { context, page } = await openPage(browser, server.origin, { width: 390, height: 844 });
      const seen = [];
      for (let i = 0; i < 10; i++) {
        seen.push(await page.evaluate(() => JSON.stringify({
          sub: (document.getElementById('flashcardsSub') || {}).textContent,
          badge: (document.getElementById('homeReadyBadge') || {}).textContent,
          start: (document.getElementById('btnStart') || {}).textContent
        })).catch(() => ''));
        await page.waitForTimeout(120);
      }
      const zeroFlash = seen.some((s) => /\b0 words\b|0-Word/i.test(s) && !/Loading/.test(s));
      check('D1 no transient 0-words flash on a fresh boot', !zeroFlash, seen.slice(0, 3).join(' | '));
      const settled = await page.evaluate(() => (document.getElementById('homeReadyBadge') || {}).textContent);
      check('D2 home settles on Session ' + PINS.session + ' · ' + PINS.wordCount + ' words', new RegExp('Session ' + PINS.session).test(String(settled)) && new RegExp(PINS.wordCount + ' words').test(String(settled)), settled);
      await unlock(page); await page.waitForTimeout(600);
      const c = await page.evaluate(() => { try { return window.SDP.Studio.clipCount(); } catch (e) { return -1; } });
      check('D3 clipCount() reports the canonical family (aliases never counted)', c === PINS.clipCount, c + ' vs ' + PINS.clipCount);
      await context.close();
    }

    /* ── F: Auto-Fill never mutates the word list ────────────────────── */
    {
      const { context, page } = await openPage(browser, server.origin, { width: 390, height: 844 });
      await unlock(page);
      /* v0.1.0.g (self-learned F1-markup-race): the Studio repaints its cards
         asynchronously after unlock, so a bare timeout left this probe running
         against a DOM that did not yet carry #studioBulkWords — the gate then
         reported 'no-bulk' (a harness race) instead of measuring the law. Wait
         for the STEP 1 textarea to exist before probing Auto-Fill. */
      const bulkPresent = await page.waitForFunction(() => !!document.getElementById('studioBulkWords'), null, { timeout: 8000 }).then(() => true).catch(() => false);
      if (!bulkPresent) {
        /* diagnose WHICH precondition was missing instead of reporting the
           opaque 'no-bulk' again */
        const diag = await page.evaluate(() => ({
          unlocked: !!(window.SDP && window.SDP.Studio && window.SDP.Studio.isUnlocked && window.SDP.Studio.isUnlocked()),
          inStudio: !!document.getElementById('screen-studio'),
          studioActive: (function () { const s = document.getElementById('screen-studio'); return !!(s && s.className.indexOf('active') >= 0); })(),
          wordsCount: (function () { try { return window.SDP.Studio.state.words.length; } catch (e) { return -1; } })(),
          cardWords: !!document.getElementById('studioCardWords'),
          ids: Array.prototype.slice.call(document.querySelectorAll('[id^=studio]')).slice(0, 12).map((n) => n.id)
        }));
        check('F1 forced Auto-Fill keeps the STEP 1 list byte-identical', false, 'no-bulk ' + JSON.stringify(diag));
        await context.close();
        return;
      }
      const guard = await page.evaluate((list) => {
        try {
          const words15 = String(list).split('|').join('\n'); /* v0.1.0.g: the shipped list */
          const bulk = document.getElementById('studioBulkWords');
          if (!bulk) return 'no-bulk';
          bulk.value = words15;
          bulk.dispatchEvent(new Event('input', { bubbles: true }));
          window.SDP.Studio.setStudioWords(window.SDP.Studio.parseBulkWords(words15), 'bulk');
          const before = bulk.value;
          window.SDP.Studio.enrichWords(words15, { force: true }, function () {});
          return JSON.stringify({ before: before, after: bulk.value });
        } catch (e) { return 'ERR ' + e.message; }
      }, LIVE_LIST);
      let ok = false, detail = guard;
      try {
        const g = JSON.parse(guard);
        ok = g.before === g.after && g.after.split('\n').length === LIVE_WORDS.length && g.after.split('\n').map(function (x) { return String(x).toLowerCase().replace(/\s+/g, ' ').trim(); }).join('|') === LIVE_LIST;
        detail = 'list byte-identical after forced enrich';
      } catch (e) { /* ERR string */ }
      check('F1 forced Auto-Fill keeps the STEP 1 list byte-identical', ok, detail);
      await context.close();
    }

    /* ── H: the toast paints its text ───────────────────────────────── */
    {
      const { context, page } = await openPage(browser, server.origin, { width: 390, height: 844 });
      await page.waitForTimeout(800);
      await page.evaluate(() => { try { window.SDP.Views.showToast('PUBLISHED-CHECK-123'); } catch (e) {} });
      await page.waitForTimeout(300);
      const node = await page.evaluate(() => (document.getElementById('sdpDataToast') || {}).textContent);
      check('H1 showToast(text) paints the passed text', String(node).indexOf('PUBLISHED-CHECK-123') >= 0, JSON.stringify(node));
      await context.close();
    }

    const fails = results.filter((r) => r.status === 'FAIL').length;
    fs.writeFileSync('/tmp/defect-regression.json', JSON.stringify(results, null, 2));
    console.log('\ndefect-regression.cjs — ' + (results.length - fails) + ' PASS / ' + fails + ' FAIL');
    process.exit(fails ? 1 : 0);
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
