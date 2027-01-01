#!/usr/bin/env node
'use strict';
/* G9 — the v0.0.1.a release audit: retirement, budgets, ES5 and no-build purity.
 * contract: docs/ARCHITECTURE_MAP.md §3 retired ids/strings, §5 H1 budgets, §R10 load order
 * contract: docs/SYNC_AND_DATA_CONTRACT.md §R1 preserved payloads, §R6 PWA pins
 * Static only: nothing here needs a browser, so it can run in any CI container. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const acorn = require('acorn');

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail) });
  return ok;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bytes = (rel) => fs.statSync(path.join(ROOT, rel)).size;
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const sha = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
const tracked = require('node:child_process').execSync('git ls-files', { cwd: ROOT }).toString().trim().split('\n');
const { PINS } = require('./shipped-pins.cjs'); /* v0.1.0.g: publish scalars are READ, never re-typed */

/* ── 1. retirement: nothing from v42–v60 may survive ───────────────────── */
// contract: docs/ARCHITECTURE_MAP.md §3
const RETIRED_FILES = [
  'data/app-core.js', 'data/app.js', 'data/sdp-v50.js', 'data/sdp-v56.js', 'data/sdp-v58.js',
  'data/legacy.js', 'sw-v60.js', 'assets/css/sdp-ui-v50.css', 'assets/css/material-mixer.css',
  'data.html.bak', 'index-v60.html', 'manifest-v60.webmanifest'
];
const presentRetiredFiles = RETIRED_FILES.filter(exists);
check('G9.1a zero retired v42-v60 files exist on disk', presentRetiredFiles.length === 0, presentRetiredFiles.join(','));

const RETIRED_DIRS = ['scripts', 'qa', 'assets/video', 'assets/wallpapers', 'assets/audio/guide'];
const presentDirs = RETIRED_DIRS.filter(exists);
check('G9.1b zero retired directories (scripts/, qa/, video wallpapers)', presentDirs.length === 0, presentDirs.join(','));

const videoFiles = tracked.filter((f) => /\.(mp4|webm|mov|mkv)$/i.test(f));
check('G9.1c the 12.9 MB video wallpapers are gone from Git', videoFiles.length === 0, videoFiles.join(','));

/* v0.0.6.y Pillar 6 (Y6): a raw .zip archive in the repository root (or the
   tracked index) is exactly how the live app froze on 0.0.6.v — GitHub Pages
   never extracts archives. Any zip, anywhere, is a release blocker. */
const zipOnDisk = fs.readdirSync(ROOT).filter((f) => /\.zip$/i.test(f));
check('G9.1z zero .zip archives exist in the repository root (GitHub Pages never extracts them)', zipOnDisk.length === 0, zipOnDisk.join(','));
const zipTracked = tracked.filter((f) => /\.zip$/i.test(f));
check('G9.1z2 zero .zip archives are tracked by git', zipTracked.length === 0, zipTracked.join(','));
const mp3s = tracked.filter((f) => /\.mp3$/i.test(f));
check('G9.1d no 11-byte fake guide MP3 stubs are tracked', mp3s.length === 0, mp3s.join(','));

const RETIRED_MARKERS = [
  'bgLiveWrap', 'bgLiveVideo', 'btnLiveVideo', 'liveVideoInput', 'dimTpl', 'dimHostSet', 'sVideoDim',
  'topDataBadge', 'topDataMB', 'topDataLkr', 'btnDataSheet', 'dataSheet', 'guideSheet', 'btnReadyTest',
  'screen-comm', 'tab-comm', 'commBadge', 'btnMsg', 'printview', 'materialMixer', 'MaterialMixer',
  'focusDimmer', 'rupeeCalculator', 'readySheet', 'communityTab', 'v58Rail', 'sdpDesktopRail'
];
const indexHtml = read('index.html');
const shipped = ['index.html', 'assets/css/sdp-ui.css', 'data.html', 'data/index.html', 'sw.js',
  'data/sdp-data-sync.js', 'data/sdp-audio-speech.js', 'data/sdp-dictation-engine.js',
  'data/sdp-ui-views.js', 'data/studio.js', 'data/data-meter.js', 'manifest.webmanifest'];
const markerHits = [];
for (const file of shipped) {
  const text = read(file).toLowerCase();
  for (const marker of RETIRED_MARKERS) if (text.indexOf(marker.toLowerCase()) >= 0) markerHits.push(file + ':' + marker);
}
check('G9.1e zero retired v42-v60 markers in any shipped file', markerHits.length === 0, markerHits.join(','));

const cssText = read('assets/css/sdp-ui.css');
check('G9.1f no retired CSS is merely hidden with display:none',
  !/display\s*:\s*none\s*!important[^}]*video/i.test(cssText) && cssText.indexOf('video') < 0, 'video reference in CSS');

/* ── 2. H1 byte budgets ────────────────────────────────────────────────── */
// contract: docs/ARCHITECTURE_MAP.md §5 budget table
const BUDGETS = {
  /* v0.0.2.b (W2) ceilings — identical to tests/check.cjs BUDGET. */
  'index.html': 74000, /* v0.1.0.d: +Station 8 polish badge text */
  /* v0.0.5.b: the appended Morphe material layer (glass header, layered
     shadows, spring motion, screen/modal/accordion transitions, mobile
     collision fixes) moved the ceiling in lockstep with the release. */
  'assets/css/sdp-ui.css': 192000, /* v0.1.0.g audit: +FAB/toast phone de-overlap (≥6 KB headroom held) */ /* v0.0.7.g: +Connection Doctor checklist */ /* v0.0.7.e: +Access Lock overlay +studio panel +notice banner */ /* v0.0.6.y: +guard banner +voice sample studio styles */
  'data/sdp-data-sync.js': 183000, /* v0.0.7.g: +the diagnostic relay classifier (BUG-G3/G5) */ /* v0.0.6.y: +emitChange/onChange reactive bus */
  'data/sdp-audio-speech.js': 116000, /* v0.0.7.a: +Z1 locked-word-ladder silent_locked tier */
  'data/sdp-dictation-engine.js': 80000, /* v0.0.6.y: +pre-start voice readiness audit */
  'data/sdp-ui-views.js': 336000, /* v0.0.7.a: +Z4 lock overlay paint +startDictation guard */
  'data/studio.js': 533000, /* v0.1.0.g: +the publish-pipeline repairs */ /* v0.1.0.g: +the 30-second auto-lock law, the draft-restore offer, the publish one-tap repair, curated-record protection + zero-trust audit fixes (load-time recovery-pin capture, curated-only dictionary fill) — ≥6 KB headroom restored */
  'data/data-meter.js': 26000,
  'data/sdp-audio-normalize.js': 11000, /* v0.0.6.v */
  'data/sdp-telemetry.js': 31000, /* v0.0.7.f: +pushEvent relay + rich deviceTelemetry */
  'data/sdp-selfheal.js': 24000, /* v0.0.7.f: +troubleshoot telemetry */
  'data/sdp-studio-guide.js': 30000, /* v0.0.7.e B5: spotlight tour */
  /* v0.0.5.b: ES5 transition hooks (lit cards, theme fade, accordion
     measurement, scroll reveals) - class toggles + custom properties only. */
  'data/sdp-morphe-hooks.js': 8000,
  'data/config.json': 44000,
  'data/version.json': 2000,
  'data/session.json': 72000, /* v0.0.6.x: repaired Session-14 payload */
  'data/gas-source.txt': 66710, /* v0.1.0.d: BUG-J1 dedupe + BUG-J2 302 + J3 one-card + J4 visitor approval */
  'data/sdp-access-lock.js': 31000,
  'data/sdp-ai-agent.js': 216000, /* AI upgrade v2.0.0: AI Chat agent, tutor, word sets, voice, diagnostics, gated tools, Studio AI Providers panel (ES5, zero deps) */ /* v0.0.7.f: +mode overlay + relayUrl chain + firstGrant */
  'data/elevenlabs-audio.json': 4500000, /* v0.0.6.v: the 74-clip canonical pack */
  'assets/fonts/NotoSansSinhala-Regular.woff2': 48520,
  'assets/fonts/NotoSansSinhala-Bold.woff2': 48748,
  'data.html': 40000,
  'data/index.html': 40000,
  'sw.js': 25000 /* v0.1.0.d s48 lockstep headroom */,
  'lab.html': 27000 /* v0.1.0.d: +Station 8 test-mode checkbox */,
  'data/sdp-live-lab.js': 136000 /* v0.1.0.d: +FIX-I3 reset + FIX-I4 smart WARN verdicts + 8.4 adminPinLen hint */,
  'manifest.webmanifest': 4000
};
const over = [];
for (const [file, cap] of Object.entries(BUDGETS)) {
  const size = bytes(file);
  if (!(size <= cap)) over.push(file + ' ' + size + '>' + cap);
}
check('G9.2a every shipped file fits its H1 byte cap', over.length === 0, over.join(', '));
check('G9.2b the /data pair is byte-identical', read('data.html') === read('data/index.html'),
  bytes('data.html') + ' vs ' + bytes('data/index.html'));

/* contract: docs/ARCHITECTURE_MAP.md §H1 — the five living docs carry an explicit
 * ceiling in the G1 H1 table (tests/check.cjs §H1 BUDGET). G9.2c asserts the SAME
 * five numbers here and G9.2c2 below fails the build if the two tables ever drift
 * apart again.
 * v0.1.0.d: an independent zero-trust audit caught G1 raising the ledger ceiling to
 * 146000 while this table stayed pinned at 140000 — the release ledger (141,749 B)
 * then failed G9 even though it fitted G1's ceiling. Both tables read 146000 now. */
const docsBudget = { 'ARCHITECTURE_MAP.md': 56000, 'CHANGELOG_LEDGER.md': 165000, /* v0.1.0.g: +the Session-19 rotation entry (156,272 B) */ 'DAILY_UPGRADE_PROMPT_TEMPLATE.md': 26000, 'SYNC_AND_DATA_CONTRACT.md': 52000, 'UI_COMPONENT_GUIDE.md': 52000 };
const docsOver = Object.entries(docsBudget).filter(([f, cap]) => bytes('docs/' + f) > cap).map(([f]) => f);
check('G9.2c all five living docs are inside their caps', docsOver.length === 0, docsOver.join(','));
/* the lockstep law: one table, two gates. Parse the G1 H1 ceilings straight out of
 * tests/check.cjs so a one-sided edit can never ship a red release again. */
const g1BudgetSrc = read('tests/check.cjs');
const docsDrift = Object.keys(docsBudget).filter((f) => {
  const m = g1BudgetSrc.match(new RegExp("'docs/" + f.replace(/[.]/g, '\\.') + "':\\s*(\\d+)"));
  return !m || Number(m[1]) !== docsBudget[f];
}).map((f) => {
  const m = g1BudgetSrc.match(new RegExp("'docs/" + f.replace(/[.]/g, '\\.') + "':\\s*(\\d+)"));
  return f + ' G9=' + docsBudget[f] + ' G1=' + (m ? m[1] : 'unparsed');
});
check('G9.2c2 the five docs ceilings match the G1 H1 table in lockstep', docsDrift.length === 0, docsDrift.join(','));
check('G9.2d there are exactly six living docs (v0.0.6.o added the master plan)', fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).length === 6);

const testBytes = tracked.filter((f) => f.startsWith('tests/') && /\.(cjs|js)$/.test(f))
  .reduce((sum, f) => sum + bytes(f), 0);
/* v0.0.6.u: the suite grew by tests/arena-pre-pr-verify.cjs (the mandatory
   pre-PR Arena.ai gate: cold-browser Beat-1 race x2, the 131-clip unified
   SoniaNeural pack audit, cross-tab eleven-tier audio and git hygiene);
   ceiling 560,000 B — comfortably above the ~534 KB the suite needs.
   v0.0.6.x: the mandated 16th gate (tests/v006x-verification.cjs, X1-X6)
   moved the ceiling in lockstep to 620,000 B. */
/* v0.0.7.e: the Access Lock gates (tests/v007e-gas-lock.cjs, tests/v007e-lock-ux.cjs,
   tests/v007e-studio-lock.cjs) moved the ceiling in lockstep to 950,000 B. */
/* v0.1.0.d: +G32 v010b-clone-session15-studio-fix.cjs moved the ceiling in
   lockstep to 1,170,000 B. v0.1.0.g: +G33 v011a-studio-fix.cjs (34 chained
   suites) — 882 KB tracked, the ceiling keeps holding with >= +80 KB headroom
   (AGENTS.md L2). */
/* v0.1.0.g: the pin de-literalisation moved ~20 suites onto the shared
   tests/shipped-pins.cjs laws (each assertion now carries its provenance note),
   which legitimately added ~3 KB — the ceiling moves in lockstep, per L2. */
check('G9.2e the whole test suite stays inside 1,180,000 bytes (' + testBytes + ')', testBytes <= 1180000, testBytes);

/* ── 3. no build step, no bundler, no monolith ─────────────────────────── */
// contract: docs/ARCHITECTURE_MAP.md §R3 ES5 modules
const monoliths = tracked.filter((f) => f.startsWith('data/') && /\.js$/.test(f) && bytes(f) > 533000); /* v0.1.0.g: the monolith ceiling moves in lockstep with the studio budget (publish-pipeline repairs) */
check('G9.3a no oversized monolith module exists (' + monoliths.join(',') + ')', monoliths.length === 0);
check('G9.3b no package.json build script ships with the site', !exists('package.json') && !exists('webpack.config.js') && !exists('vite.config.js'));

const inlineEvent = /\son(click|input|change|submit|load|error|keydown|keyup)\s*=/i;
const inlineHits = shipped.filter((f) => /\.html$/.test(f)).filter((f) => inlineEvent.test(read(f)));
check('G9.3c no inline event handlers in HTML (no build-time JS in markup)', inlineHits.length === 0, inlineHits.join(','));

/* Two documented exceptions to "one stylesheet", both pre-paint only:
   (a) #sdpCloak in index.html hides .screen until sdp-ui.css applies, so a
       budget Android on 2G never flashes five stacked screens;
   (b) the /data transparency page is a standalone document with its own
       inlined styling and links no shared sheet (R9 byte audit of the app's
       CSS must not be inflated by a page that is not the app). */
const cloakBlocks = Array.from(indexHtml.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/gi));
const cloakOk = cloakBlocks.length === 1 &&
  /id="sdpCloak"/.test(cloakBlocks[0][1]) &&
  cloakBlocks[0][2].length <= 400 &&
  cloakBlocks[0][2].indexOf('.screen') >= 0 &&
  cloakBlocks[0][2].indexOf('dict-card') < 0 &&
  cloakBlocks[0][2].indexOf('.cockpit') < 0;
check('G9.3d index.html carries at most the 400-byte #sdpCloak pre-paint guard',
  cloakOk, cloakBlocks.length + ' style blocks, ' + (cloakBlocks[0] ? cloakBlocks[0][2].length : 0) + ' bytes');
const dataStyleOk = ['data.html', 'data/index.html'].every((f) => {
  const text = read(f);
  return (text.match(/<style[\s>]/gi) || []).length === 1 && text.indexOf('rel="stylesheet"') < 0;
});
check('G9.3e the /data page is self-contained (one inline sheet, no shared link)', dataStyleOk);
check('G9.3f no <style> block exists in any JS module',
  !shipped.filter((f) => /\.js$/.test(f)).some((f) => /<style[\s>]/i.test(read(f))));

const cssLinks = (indexHtml.match(/<link[^>]+rel="stylesheet"/g) || []).length;
check('G9.3e index.html links exactly one stylesheet', cssLinks === 1, cssLinks);
check('G9.3f the stylesheet is the shipped sdp-ui.css', indexHtml.indexOf('href="./assets/css/sdp-ui.css"') >= 0);
check('G9.3g no runtime CSS injection (no styleSheet.insertRule / adoptedStyleSheets)',
  !/insertRule|adoptedStyleSheets|new CSSStyleSheet/.test(read('data/sdp-ui-views.js') + read('data/studio.js') + read('data/sdp-dictation-engine.js')));

/* ── 4. ES5 purity across every shipped script ─────────────────────────── */
// contract: docs/ARCHITECTURE_MAP.md §R3 acorn ecmaVersion 5
const jsFiles = tracked.filter((f) => /\.js$/.test(f) && !f.startsWith('tests/'));
const es5Fails = [];
for (const file of jsFiles) {
  try {
    acorn.parse(read(file), { ecmaVersion: 5 });
  } catch (err) {
    es5Fails.push(file + ': ' + (err.message || '').slice(0, 60));
  }
}
check('G9.4a every shipped .js parses as strict ES5 (' + jsFiles.length + ' files)', es5Fails.length === 0, es5Fails.join(' | '));

const inlineScripts = [];
const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let m;
while ((m = scriptRe.exec(indexHtml)) !== null) if (m[1].trim()) inlineScripts.push(m[1]);
const inlineFails = [];
for (const code of inlineScripts) {
  try { acorn.parse(code, { ecmaVersion: 5 }); } catch (err) { inlineFails.push((err.message || '').slice(0, 60)); }
}
check('G9.4b every inline script in index.html parses as ES5 (' + inlineScripts.length + ' blocks)', inlineFails.length === 0, inlineFails.join(' | '));
check('G9.4c no eval / new Function anywhere', !jsFiles.some((f) => /\beval\s*\(|new\s+Function\s*\(/.test(read(f))));

const longLines = [];
for (const file of jsFiles.concat(['assets/css/sdp-ui.css', 'index.html'])) {
  const lines = read(file).split('\n');
  const worst = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const avg = lines.reduce((sum, line) => sum + line.length, 0) / Math.max(1, lines.length);
  /* v0.1.0.g: index.html carries ONE long inline boot line (the FIX-A upgrade guard) —
     the shipped-script law (check.cjs §3) is 900; the entry HTML keeps the same 900 ceiling. */
  var worstCap = /\.html$/.test(file) ? 900 : 500;
  if (worst > worstCap || avg > 200) longLines.push(file + ' max=' + worst + ' avg=' + Math.round(avg));
}
check('G9.4d no minified files (max line <= 500 chars, mean <= 200 — the v0.0.6.x RP map rows are intentional one-liners)', longLines.length === 0, longLines.join(', '));

/* ── 5. the hard audio and storage laws ───────────────────────────────── */
// contract: docs/SYNC_AND_DATA_CONTRACT.md §R5 no Web Audio, §R4 five keys
const allJs = jsFiles.map(read).join('\n');
check('G9.5a no AudioContext.createMediaElementSource anywhere', allJs.indexOf('createMediaElementSource') < 0);
check('G9.5b no AudioContext is constructed at all', !/new\s+(global\.)?AudioContext/.test(allJs));

const keyHits = new Set();
const keyRe = /['"]sdp\.([a-z_]+)['"]/g;
let k;
while ((k = keyRe.exec(allJs)) !== null) keyHits.add('sdp.' + k[1]);
const allowed = ['sdp.progress', 'sdp.settings', 'sdp.session', 'sdp.guide_seen', 'sdp.migrated_from_legacy',
  /* v0.0.6.r gate-align: 'sdp.last_pack_syncrev' is the one-number voice-pack pointer (§R4a) — not student data */
  'sdp.last_pack_syncrev',
  /* v0.0.7.e: the Access Lock device-bound grant (deviceId + HMAC token + 72 h grace) */
  'sdp.access_lock'];
const strayKeys = Array.from(keyHits).filter((name) => allowed.indexOf(name) < 0);
check('G9.5c only the five R4 localStorage keys are named in scripts', strayKeys.length === 0, strayKeys.join(','));

/* ── 6. preserved payloads are untouched ──────────────────────────────── */
// contract: docs/SYNC_AND_DATA_CONTRACT.md §R1 SHA-256 lock table
/* contract: docs/SYNC_AND_DATA_CONTRACT.md §W4 — the four read-only classroom
 * payloads. data/elevenlabs-audio.json left this table in v0.0.1.e: the studio
 * now writes it on every publish (D-UI11), so it is budgeted and header-checked
 * instead of hash-frozen, and its clips are still never re-rendered for free. */
/* v0.1.0.g: the four locks are READ from tests/shipped-pins.cjs EXACT — an
   intentional classroom publish re-stamps one table instead of every gate. */
const LOCKED = Object.keys(require('./shipped-pins.cjs').EXACT).map(function (f) {
  return [f, require('./shipped-pins.cjs').EXACT[f].sha256.slice(0, 8)];
});
const lockFails = LOCKED.filter(([file, prefix]) => sha(file).slice(0, 8) !== prefix).map(([f]) => f);
check('G9.6a all four preserved payloads still match their SHA-256 prefixes', lockFails.length === 0, lockFails.join(','));
const voicePack = JSON.parse(read('data/elevenlabs-audio.json'));
check('G9.6g the voice pack stays app-writable and valid',
  voicePack.voiceId === 'Xb7hH8MSUJpSbSDYk0k2' && voicePack.voiceName === 'Alice' &&
  voicePack.version === '0.1.0.g' && voicePack.hashAlgo === 'sha1' &&
  typeof voicePack.clips === 'object' && Object.keys(voicePack.clips).length === PINS.clipCount, JSON.stringify([voicePack.version, voicePack.voiceId, Object.keys(voicePack.clips).length]));

const session = JSON.parse(read('data/session.json'));
const words = session.lists[0].words;
check('G9.6b the session still holds every published B1 word', words.length === PINS.wordCount, words.length);
check('G9.6c every word keeps w, p, pos, m, si, s and audio fields',
  words.every((w) => ['w', 'p', 'pos', 'm', 'si', 's'].every((field) => typeof w[field] === 'string' && w[field].length > 0)), words.length);
check('G9.6d every word carries a dictionary audio URL',
  // v0.0.6.k: the preserved Session 8 payload ships dictionaryapi.dev URLs; the
  // runtime resolver (SDP.Speech) maps them onto the Youdao UK endpoint.
  words.every((w) => /^https:\/\/(api\.dictionaryapi\.dev|dict\.youdao\.com)\//.test(String(w.audio || '')) && String(w.audio || '').length > 10),
  words.filter((w) => !String(w.audio || '').startsWith('https://')).length + ' bad');

const config = JSON.parse(read('data/config.json'));
const keepKeys = ['encVault', 'repoOwner', 'repoName', 'voiceId', 'voiceName', 'modelId', 'live', 'classInfo', 'credits', 'defaults', 'versionFamily'];
const missingKeys = keepKeys.filter((key) => !(key in config));
check('G9.6e config.json keeps every preserved payload field', missingKeys.length === 0, missingKeys.join(','));
check('G9.6f config.json pins the new release metadata',
  // contract: docs/CHANGELOG_LEDGER.md §Release ledger — v0.0.7.a is ver 41 / schema 41 / settingsRev 71
  config.ver === 56 && config.appVersion === '0.1.0.g' && config.version === '0.1.0.g' && config.schema === 56 && config.settingsRev === PINS.settingsRev,
  JSON.stringify({ ver: config.ver, appVersion: config.appVersion, schema: config.schema }));

/* ── 7. PWA pins and load order ────────────────────────────────────────── */
// contract: docs/SYNC_AND_DATA_CONTRACT.md §R6, docs/ARCHITECTURE_MAP.md §R10
const manifest = JSON.parse(read('manifest.webmanifest'));
check('G9.7a the manifest names 0.1.0.g in its description', /0\.1\.0\.g/.test(String(manifest.description)), manifest.description);
check('G9.7b the manifest start_url carries the pwa source tag', /source=pwa/.test(String(manifest.start_url)), manifest.start_url);
check('G9.7c theme and background are the 0.0.6.e daylight light', manifest.theme_color === '#F8FAFC' && manifest.background_color === '#F8FAFC', manifest.theme_color);

const sw = read('sw.js');
check('G9.7d the service worker pins the 0.1.0.g s54 cache names', sw.indexOf('sdp-v0.1.0.g-s57') >= 0 && sw.indexOf('9.0.0.4') < 0);
check('G9.7e the service worker preserves the audio caches', sw.indexOf('sdp-youdao-v1') >= 0 && sw.indexOf('sdp-audio-clips') >= 0);
/* v0.1.0.g FIX-S54: the /data cache manager advertised a shell name that sw.js
 * never creates (it said -s54 while SHELL_CACHE is -s57), so the owner's cache
 * panel reported the wrong service-worker version and the shell row lost its
 * "role" label. Pin the /data pair to the live shell name from sw.js itself. */
const swShell = (sw.match(/var SHELL_CACHE = '([^']+)'/) || [])[1] || '';
const dataPair = [read('data.html'), read('data/index.html')];
check('G9.7i the /data cache manager names the live shell cache (no stale -s54)',
  !!swShell && dataPair.every((s) => s.indexOf(swShell) >= 0 && s.indexOf('-s54') < 0),
  swShell + ' :: ' + dataPair.map((s) => (s.match(/sdp-v[0-9.a-z]+-s\d+(?=-shell)/) || ['none'])[0]).join(','));

/* v0.0.5.b: sdp-morphe-hooks.js loads last so it decorates the finished DOM. */
const order = ['data-meter.js', 'sdp-data-sync.js', 'sdp-audio-normalize.js', 'sdp-telemetry.js', 'sdp-audio-speech.js', 'sdp-dictation-engine.js', 'sdp-ui-views.js', 'studio.js', 'sdp-studio-guide.js', 'sdp-selfheal.js', 'sdp-morphe-hooks.js', 'sdp-access-lock.js', 'sdp-ai-agent.js']; /* v0.0.7.e: the Access Lock gate loads last so it arms after the app paints; AI upgrade v2.0.0: the AI Chat agent loads after it and decorates the Practice/Studio screens */
const scriptTags = Array.from(indexHtml.matchAll(/<script[^>]*src="([^"]+)"[^>]*>/g)).map((x) => x[1]);
check('G9.7f index.html loads exactly thirteen external scripts', scriptTags.length === 13, scriptTags.join(','));
check('G9.7g the R10 load order is respected', scriptTags.map((s) => s.replace('./data/', '')).join(',') === order.join(','), scriptTags.join(','));
check('G9.7h every script is deferred', Array.from(indexHtml.matchAll(/<script[^>]*src="[^"]+"[^>]*>/g)).every((x) => /\bdefer\b/.test(x[0])));

/* ── 8. the release gate files themselves ─────────────────────────────── */
const GATES = ['check.cjs', 'upgrade.test.cjs', 'phase1.cjs', 'server.cjs', 'browser.cjs',
  'upgrade-browser.cjs', 'e2e.cjs', 'live-lab.cjs', 'audit-v42.cjs', 'v006w-verification.cjs', 'v006x-verification.cjs'];
const missingGates = GATES.filter((f) => !exists('tests/' + f));
check('G9.8a all twelve release gates exist', missingGates.length === 0, missingGates.join(','));
const cited = GATES.filter((f) => {
  const text = exists('tests/' + f) ? read('tests/' + f) : '';
  return text.indexOf('contract:') >= 0;
});
check('G9.8b every gate cites the contract it enforces', cited.length === GATES.length, GATES.length - cited.length + ' without citation');

const attribution = 'Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)';
check('G9.8c the attribution appears verbatim on Home', read('index.html').indexOf(attribution) >= 0);
check('G9.8d the attribution also appears in About', read('index.html').indexOf('id="aboutCard"') >= 0 && read('index.html').split(attribution).length - 1 === 2);
check('G9.8e the credits pill text is exact', (read('index.html').match(/CREDITS GOES TO Hansana/g) || []).length === 2);

const fails = results.filter((r) => r.status === 'FAIL');
console.log(JSON.stringify(results, null, 2));
console.log('\nG9 audit-v42.cjs — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
if (fails.length) process.exitCode = 1;
