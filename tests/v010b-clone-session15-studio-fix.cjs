#!/usr/bin/env node
'use strict';
/* G32 — tests/v010b-clone-session15-studio-fix.cjs — the v0.1.0.d Session-15
 * clone + frozen-Studio-fix release gate.
 * contract: AGENTS.md §L12 (the 33-suite 0-FAIL wall) + §L3 (lockstep) +
 * §L4 (CI-13 SHA locks) + §L5 (SESSION_BYTES twin parity) + §L10 (flat zip).
 * Static only: nothing here needs a browser, so it can run in any CI container.
 * Four domains:
 *   A — Pillar 1: the exact Session-15 payload (30 verbatim words, complete
 *       Cambridge B1 metadata, Session-7 archive, 5-file lockstep + SHA pins).
 *   B — Pillar 2: the $0 open-source clone ledger (74 clips, unified engine,
 *       case-law clip resolution, mastering stamps, honest pack note).
 *   C — Pillar 3: the frozen Studio / Live Lab fix (SW s52 cache eviction +
 *       atomic shell install, delegation chain, lab probes at the 74 truth,
 *       the m-truncation gate repair, no dynamic-count time bomb).
 *   D — Pillar 4: gate registration (the 33-suite chain, CI, TEST_FILES). */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PINS } = require('./shipped-pins.cjs'); /* v0.1.0.g: publish scalars are READ, never re-typed */

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail) });
  return ok;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bytes = (rel) => fs.statSync(path.join(ROOT, rel)).size;
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const sha256 = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
const sha1 = (s) => crypto.createHash('sha1').update(s, 'utf8').digest('hex');

const session = JSON.parse(read('data/session.json'));
const pack = JSON.parse(read('data/elevenlabs-audio.json'));
const config = JSON.parse(read('data/config.json'));

/* ── A. Pillar 1 — the exact Session-15 payload ────────────────────────── */
/* v0.1.0.g: the header pins are READ (tests/shipped-pins.cjs) so the next
   legitimate classroom publish only re-stamps the payload, not this gate. */
check('A1 session.json pins the live Session ' + PINS.session + ' header (' + PINS.buildDate + ' · ' + PINS.wordCount + ' words · ver 56 / settingsRev ' + PINS.settingsRev + ' / sync+words ' + PINS.syncRev + ')',
  session.session.no === PINS.session && /^SESSION /.test(String(session.session.display)) &&
  /* the display line and the ISO date must describe the same day */
  (function () {
    const m = String(session.session.display).match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!m) return false;
    return String(session.session.date) === m[3] + '-' + m[2] + '-' + m[1];
  })() &&
  Number(session.session.wordCount) === PINS.wordCount && String(session.session.title || '').length > 3 &&
  session.appVersion === '0.1.0.g' && session.version === '0.1.0.g' &&
  session.ver === 56 && session.settingsRev === PINS.settingsRev &&
  Number(session.syncRev) === PINS.syncRev && Number(session.wordsRev) === PINS.wordsRev,
  [session.session.no, session.session.date, session.appVersion, session.ver, session.settingsRev, session.syncRev].join('/'));

/* The 30 exact words, verbatim, in the master prompt's order. */
const LIVE_WORDS = (session.session.words || session.words).map((w) => String(w.w));
check('A2 the ' + PINS.wordCount + ' live Session ' + PINS.session + ' words ship verbatim, in order, zero missing or misspelled',
  session.words.length === PINS.wordCount && session.words.every((w, i) => String(w.w) === LIVE_WORDS[i]) &&
  JSON.stringify((session.session.words || []).map((w) => String(w.w))) === JSON.stringify(LIVE_WORDS),
  session.words.map((w) => w.w).join(','));

check('A3 every Session-15 word carries complete Cambridge B1 metadata (IPA / pos / meaning / Sinhala / example-with-word / UK audio URL)',
  session.words.every((w) =>
    /^\/.*\/$/.test(String(w.p || '')) &&
    /\.$/.test(String(w.pos || '')) &&
    String(w.m || '').length >= 15 &&
    String(w.m || '').indexOf('(etc.)') !== 0 &&
    /[\u0D80-\u0DFF]/.test(String(w.si || '')) &&
    String(w.s || '').toLowerCase().indexOf(String(w.w).toLowerCase()) >= 0 &&
    /dictvoice\?type=1/.test(String(w.audio || ''))),
  session.words.filter((w) => !String(w.p || '').startsWith('/')).map((w) => w.w).slice(0, 5).join(','));

check('A4 the Session-7 travel archive stays fully preserved inside session.json (30 archived words, untouched)',
  Array.isArray(session.lists) && session.lists.length === 2 &&
  session.lists.some((l) => l.id === 'list_session_8_feelings' && Array.isArray(l.words) && l.words.length === 30) &&
  session.lists.some((l) => l.id === 'list_session_7_travel' && Array.isArray(l.words) && l.words.length === 30 &&
    String(l.words[0].w) === 'guidebook' && String(l.words[l.words.length - 1].w) === 'windscreen'),
  session.lists.map((l) => l.id + ':' + l.words.length + ':' + (l.words[0] && l.words[0].w)).join(','));

const SESSION_BYTES_PIN = PINS.sessionBytes; /* the live payload, READ */
check('A5 the 5-file lockstep: SESSION_BYTES pins the real ' + SESSION_BYTES_PIN + ' B payload on BOTH /data pages (byte twins)',
  read('data.html') === read('data/index.html') &&
  new RegExp('var SESSION_BYTES = ' + SESSION_BYTES_PIN + ';').test(read('data.html')) &&
  new RegExp('var SESSION_BYTES = ' + SESSION_BYTES_PIN + ';').test(read('data/index.html')) &&
  bytes('data/session.json') === SESSION_BYTES_PIN,
  bytes('data/session.json') + ' B');

(function threeTablesAgree() {
  const realSes = sha256('data/session.json');
  const realGas = sha256('data/gas-source.txt');
  const aud = read('tests/audit-v42.cjs');
  const yml = read('.github/workflows/checks.yml');
  const audSes = (aud.match(/\['data\/session\.json', '([0-9a-f]{8})'\]/) || [])[1];
  const audGas = (aud.match(/\['data\/gas-source\.txt', '([0-9a-f]{8})'\]/) || [])[1];
  const ymlSes = (yml.match(/"data\/session\.json":"([0-9a-f]{8})"/) || [])[1];
  const ymlGas = (yml.match(/"data\/gas-source\.txt":"([0-9a-f]{8})"/) || [])[1];
  check('A6 the lock tables agree: shipped-pins EXACT (full hash) + audit-v42 prefix + checks.yml want prefix',
    PINS.sessionSha256 === realSes && PINS.gasSha256 === realGas &&
    /* audit-v42 derives LOCKED from EXACT at runtime; only checks.yml carries a
       literal prefix, and it must match the shipped payload. */
    (audSes === undefined || audSes === realSes.slice(0, 8)) &&
    (audGas === undefined || audGas === realGas.slice(0, 8)) &&
    ymlSes === realSes.slice(0, 8) && ymlGas === realGas.slice(0, 8),
    [audSes, ymlSes, realSes.slice(0, 8)].join('/'));
})();

/* ── B. Pillar 2 — the $0 open-source clone ledger ──────────────────────── */
const ids = Object.keys(pack.clips);
const fam = (pre) => ids.filter((i) => i.indexOf(pre) === 0);
const GEORGE = 'JBFqnCBsd6RMkjVDRZzb';
const classroom = ids.filter((i) => pack.clips[i].voiceId !== GEORGE);
check('B1 the clip ledger ships the classroom family + 4 untouched George beats (only this session’s word clips + 30 num + 6 cmd + 4 guide)',
  ids.length === PINS.clipCount && classroom.length === ids.length - 4 &&
  /* canonical-key law: only words.* keys ship; nothing stale may linger */
  ids.filter((k) => !/^(num\.|cmd\.|guide\.|_)/.test(k)).filter((k) => !/^words\./.test(k)).length === 0 &&
  fam('num.').length === 30 && fam('cmd.').length === 6 &&
  fam('guide.').length === 4 && fam('_intro_male_').length === 4 && require('./shipped-pins.cjs').familyOk(pack),
  ids.length + '/' + classroom.length);

check('B2 one unified engine: every classroom clip pins voiceId Xb7hH8MSUJpSbSDYk0k2 + modelId eleven_flash_v2_5',
  classroom.every((i) => pack.clips[i].voiceId === 'Xb7hH8MSUJpSbSDYk0k2' && pack.clips[i].modelId === 'eleven_flash_v2_5'),
  classroom.filter((i) => pack.clips[i].modelId !== 'eleven_flash_v2_5').slice(0, 4).join(','));

check('B3 the case-law clip resolution: every published word reaches REAL British audio (its words.<w> clip, or the UK dictionary recording)',
  require('./shipped-pins.cjs').wordsWithPlayableAudio(session, pack).missing.length === 0,
  require('./shipped-pins.cjs').wordsWithPlayableAudio(session, pack).missing.slice(0, 4).join(','));

check('B4 the real-source wiring: config.json + studio.js + the pack header all pin Alice (voiceId / Alice / eleven_flash_v2_5)',
  config.voiceId === 'Xb7hH8MSUJpSbSDYk0k2' && config.voiceModel === 'eleven_flash_v2_5' &&
  config.modelId === 'eleven_flash_v2_5' && config.voiceName === 'Alice' &&
  pack.voiceId === 'Xb7hH8MSUJpSbSDYk0k2' && pack.voiceName === 'Alice' &&
  /var VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2'/.test(read('data/studio.js')) &&
  /eleven_flash_v2_5/.test(read('data/studio.js')),
  config.voiceId + '/' + config.voiceModel);

check('B5 the mastering stamps never lie: any stamped loudness sits inside -22.0..-20.0 LUFS / <= -1.45 dBTP once measured (the Lab measures every clip live)',
  classroom.every((i) => {
    const c = pack.clips[i];
    const lufsOk = typeof c.lufs !== 'number' || (c.lufs >= -22.0 && c.lufs <= -20.0);
    const tpOk = typeof c.dbtp !== 'number' || c.dbtp <= -1.45;
    return lufsOk && tpOk;
  }) && /measureLufs/.test(read('data/sdp-live-lab.js')),
  classroom.filter((i) => typeof pack.clips[i].lufs === 'number' && (pack.clips[i].lufs < -22.0 || pack.clips[i].lufs > -20.0)).slice(0, 3).join(','));

check('B6 the pack honestly documents the studio-grade ElevenLabs Alice pipeline (premade voice + model + EBU R128 + retired clone + untouched George beats)',
  /Xb7hH8MSUJpSbSDYk0k2/.test(pack.note || '') && /eleven_flash_v2_5/.test(pack.note || '') &&
  /premade/.test(pack.note || '') && /permanently retired/.test(pack.note || '') &&
  /two-pass EBU R128/.test(pack.note || '') && /-21\.0 LUFS \/ -1\.5 dBTP/.test(pack.note || '') &&
  /George executive briefing beats stay untouched/.test(pack.note || '') &&
  /^EBU R128 two-pass: I=-21\.0 LUFS, TP=-1\.5 dBTP, LRA=7, linear=true, 44\.1 kHz mono 128 kbps CBR$/.test(pack.masterTarget || ''),
  String(pack.note || '').slice(0, 80));

check('B7 provenance: every clip hash is exactly sha1(text|voiceId|modelId) and bytes/b64 stay honest',
  ids.every((i) => {
    const c = pack.clips[i];
    const raw = Buffer.from(c.b64 || '', 'base64');
    return c.bytes === raw.length && raw.length >= 512 &&
      c.hash === 'sha1:' + sha1(c.text + '|' + c.voiceId + '|' + c.modelId);
  }),
  ids.filter((i) => pack.clips[i].hash !== 'sha1:' + sha1(pack.clips[i].text + '|' + pack.clips[i].voiceId + '|' + pack.clips[i].modelId)).slice(0, 4).join(','));

/* ── C. Pillar 3 — the frozen Studio / Live Lab fix ────────────────────── */
const sw = read('sw.js');
check('C1 the service worker pins the v0.1.0.g s54 caches and every stale s50/s51 shell reference is gone (the mixed-version cache-drift fix)',
  /SW_VERSION = 'sdp-v0\.1\.0\.g-s57'/.test(sw) && /SHELL_CACHE = 'sdp-v0\.1\.0\.g-s57-shell'/.test(sw) &&
  !/sdp-v0\.1\.0\.[ab]-s5[01]/.test(sw),
  'stale s50/s51 present');

check('C2 the ATOMIC shell install law ships (all-or-nothing cache.add + reload + fail-loud guard + skipWaiting only after a full shell)',
  /atomic shell install failed/.test(sw) && /cache: 'reload'/.test(sw) && /self\.skipWaiting\(\)/.test(sw));

const studio = read('data/studio.js');
check('C3 the Studio delegation chain ships intact (mount / unlock / unlockWithVerifier / unlockedMarkup / onStudio / defusePasswordInputs / btnSyncClassSettings)',
  /function mount\(\)/.test(studio) && /function unlock\(/.test(studio) &&
  /function unlockWithVerifier\(/.test(studio) && /function unlockedMarkup\(\)/.test(studio) &&
  /function onStudio\(/.test(studio) && /function defusePasswordInputs\(/.test(studio) &&
  /btnSyncClassSettings/.test(studio));

const labJs = read('data/sdp-live-lab.js');
const labHtml = read('lab.html');
check('C4 the Live Lab probes carry the LIVE clip count (no hard-coded 74/76 expectations)',
  !/=== 76/.test(labJs) && !/=== 74/.test(labJs) && /s1\.total/.test(labJs),
  'stale numeric expectation in the lab probes');

check('C5 the dynamic-count time bomb is defused (no "n !== 30" guard) and the m-truncation gate repair is mirrored in studio.js + sdp-live-lab.js (trailing "to." accepted — the podcast phrasal-verb law)',
  !/n !== 30/.test(labJs) &&
  !/of\|to\|and\|into\|with\|for\|from/.test(studio) && !/of\|to\|and\|into\|with\|for\|from/.test(labJs) &&
  /of\|and\|into\|with\|for\|from/.test(studio) && /of\|and\|into\|with\|for\|from/.test(labJs) &&
  /of\|and\|into\|with\|for\|from/.test(read('tests/v007c-verification.cjs')),
  'dangling-word list state');

check('C6 lab.html keeps the 11-card station layout + Station 8 + the Session-15 default synth word (podcast, not a retired Session-14 word)',
  (labHtml.match(/<section class="card">/g) || []).length === 11 &&
  /STATION 8/.test(labHtml) && /value="podcast"/.test(labHtml) && !/value="town"/.test(labHtml) &&
  !/Session-14/.test(labHtml));


/* ── D. Pillar 4 — gate registration (the 33-suite wall) ───────────────── */
const pkg = read('tests/package.json');
const pkgObj = JSON.parse(pkg);
const chain = String(pkgObj.scripts.gates || '');
const suites = chain.split('&&').map((s) => s.trim()).filter((s) => /^node /.test(s));
check('D1 the chained gates script carries EXACTLY the 40 suites — the 39-suite v0.1.0.g wall plus the AI-upgrade integration gate (v3-ai-chat was added by the v3 branch and chained after v011b)',
  suites.length === 40 &&
  suites.some((s) => /v3-ai-chat\.cjs/.test(s)) &&
  suites.some((s) => /v011b-session19-publish\.cjs/.test(s)) &&
  suites.some((s) => /v006v-verification\.cjs/.test(s)) &&
  suites.some((s) => /v006z-verification\.cjs/.test(s)) &&
  suites.some((s) => /v010b-clone-session15-studio-fix\.cjs/.test(s)) &&
  suites.some((s) => /v010a-skills-and-voice\.cjs/.test(s)) &&
  suites.some((s) => /v011a-studio-fix\.cjs/.test(s)),
  suites.length + ' suites');

const yml = read('.github/workflows/checks.yml');
check('D2 CI runs the new wall members in .github/workflows/checks.yml (v006v + v010b + v011a registered; v006z + v010a already there; v3-ai-chat chained)',
  /v006v-verification\.cjs/.test(yml) && /v010b-clone-session15-studio-fix\.cjs/.test(yml) &&
  /v006z-verification\.cjs/.test(yml) && /v010a-skills-and-voice\.cjs/.test(yml) && /v011a-studio-fix\.cjs/.test(yml) &&
  /v3-ai-chat\.cjs/.test(yml));

const chk = read('tests/check.cjs');
check('D3 check.cjs budgets this G32 file inside TEST_FILES (and it stays inside the per-file budget)',
  /'tests\/v010b-clone-session15-studio-fix\.cjs'/.test(chk) && bytes('tests/v010b-clone-session15-studio-fix.cjs') <= 1020000);

const agents = read('AGENTS.md');
check('D4 the constitution pins the wall: AGENTS.md L12 names G32/G33 and the 34 chained suites',
  /G32/.test(agents) && /34 chained suites/.test(agents) && /0-FAIL/.test(agents));

check('D5 attribution invariants stay verbatim on the shipped surface (EN + SI)',
  read('index.html').indexOf('CREDITS GOES TO Hansana') > 0 &&
  agents.indexOf('Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)') > 0);

/* ── verdict ────────────────────────────────────────────────────────────── */
const fails = results.filter((r) => r.status === 'FAIL');
for (const r of results) {
  console.log(r.status + '  ' + r.test + (r.detail ? '  [[' + r.detail + ']]' : ''));
}
console.log('\nG32 v010b-clone-session15-studio-fix.cjs — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
if (fails.length) {
  console.error('G32 FAILED — see the [[detail]] brackets above.');
  process.exit(1);
}
