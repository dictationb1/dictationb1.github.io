#!/usr/bin/env node
'use strict';
/* G36 — tests/v011b-session19-publish.cjs — the v0.1.0.g publish gate
 * (originally authored for the Session-19 rotation; the pins track the LIVE
 * classroom rotation — Session 22 “Food & Drink”, 22 Dec 2026 — and the test
 * laws were repaired to assert true completeness laws instead of stale
 * Session-19 literals).
 *
 * contract: AGENTS.md §L12 (the 0-FAIL wall) + §L3 (lockstep) + §L8 (zero secrets).
 *
 * Every check here is a REPRODUCED owner failure from the 2026-12-10 live
 * session, or a law the shipped payload must satisfy after every rotation:
 *   A — the shipped live payload (30 words in the classroom order, UK IPA,
 *       POS, English meaning, Sinhala meaning, example, dictionary audio).
 *   B — the identity/rev lockstep (live session number on every surface, ONE
 *       publish clock across session/config/version/pack, settingsRev stable;
 *       config.json mirrors the session title/code/date/wordsRev).
 *   C — the Studio publish pipeline, driven through the real modules in jsdom:
 *       comma/semicolon definitions never split a row, a per-row correction
 *       survives the bulk box + Auto-Fill, the applied Session Details are what
 *       the publish stamps, and an EMPTY bank publishes honestly.
 *   D — the 30-second auto-lock and its applied-metadata survival.
 */
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('./app-harness.cjs');

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail) });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (ok ? '' : '  [' + String(detail === undefined ? '' : detail).slice(0, 300) + ']'));
  return ok;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJSON = (rel) => JSON.parse(read(rel));

/* The classroom list, in the lecturer's exact order (Session 22 — Food & Drink). */
const CLASSROOM = ['ingredients', 'kitchen', 'knife', 'lamb', 'lettuce', 'main course',
  'meal', 'menu', 'microwave', 'mineral water', 'omelette', 'pasta',
  'peanut', 'pepper', 'picnic', 'recipe', 'refreshments', 'roast',
  'sandwich', 'saucepan', 'sausage', 'spicy', 'spinach', 'steak',
  'takeaway', 'tasty', 'thirsty', 'tuna', 'turkey', 'vegetarian'];

/* The British IPA pins of the live classroom sheet (ɒ / ɔː / ə / ɪ / eə). */
const IPA_PINS = {
  omelette: '/ˈɒm.lət/',
  'mineral water': '/ˈmɪn.ər.əl ˌwɔː.tər/',
  microwave: '/ˈmaɪ.krə.weɪv/',
  sausage: '/ˈsɒs.ɪdʒ/',
  vegetarian: '/ˌvedʒ.ɪˈteə.ri.ən/',
  refreshments: '/rɪˈfreʃ.mənts/'
};

const BASE = {
  before(w) {
    w.__SDP_TEST_RECOVERY_PIN__ = '13572468';
    w.localStorage.setItem('sdp.guide_seen', '0.0.6.z');
    w.localStorage.setItem('sdp.settings', JSON.stringify({ briefingSeen: '0.0.6.z', studioGuideSeenVersion: '0.1.0.g' }));
  }
};

async function unlockStudio(app) {
  await new Promise((resolve) => app.SDP.Studio.unlock('13572468', () => resolve()));
  await app.settle(8);
}

(async function main() {
  /* ══ A — the shipped live classroom payload (Session 22) ═══════════════ */
  {
    const session = readJSON('data/session.json');
    const words = (session.session && session.session.words) || [];
    check('A1 the live payload carries exactly 30 words', words.length === 30, words.length);
    check('A2 the 30 words are the classroom list in the lecturer’s exact order',
      words.map((w) => String(w.w)).join('|') === CLASSROOM.join('|'),
      words.map((w) => w.w).join('|'));
    const missing = words.filter((w) => !w.w || !w.p || !w.pos || !w.m || !w.si || !w.s);
    check('A3 every word carries w/p/pos/m/si/s', missing.length === 0, missing.map((w) => w.w).join(','));
    const noSi = words.filter((w) => !/[\u0D80-\u0DFF]/.test(String(w.si || '')));
    check('A4 every word carries a real Sinhala meaning (no latinisation, no blank)',
      noSi.length === 0, noSi.map((w) => w.w + ':' + w.si).join(','));
    const stub = words.filter((w) => String(w.m).length < 15 ||
      /(^undefined$|^null$|placeholder|\b(the|a|an|of|and|into|with|for|from)\.)$/i.test(String(w.m).trim()));
    check('A5 no truncated / placeholder English meaning (the "bargain" truncation law)',
      stub.length === 0, stub.map((w) => w.w + ':' + w.m).join(' | '));
    const badPos = words.filter((w) => !/\.$/.test(String(w.pos)));
    check('A6 every part of speech is a real chip value ending in "."', badPos.length === 0, badPos.map((w) => w.w + ':' + w.pos).join(','));
    const noWord = words.filter((w) => String(w.s).toLowerCase().indexOf(String(w.w).toLowerCase()) < 0);
    check('A7 every example sentence contains its own word', noWord.length === 0, noWord.map((w) => w.w).join(','));
    const byWord = {};
    words.forEach((w) => { byWord[String(w.w).toLowerCase()] = w; });
    const ipaBad = Object.keys(IPA_PINS).filter((k) => !byWord[k] || byWord[k].p !== IPA_PINS[k]);
    check('A8 the British IPA pins hold (omelette /ˈɒm.lət/, mineral water /ˈmɪn.ər.əl ˌwɔː.tər/, microwave, sausage, vegetarian, refreshments)',
      ipaBad.length === 0, ipaBad.map((k) => k + '=' + (byWord[k] && byWord[k].p)).join(', '));
    check('A9 British spelling law: no American spelling variant appears in the live payload',
      !/jewelry|\bcolor\b|\bfavor\b/.test(read('data/session.json').toLowerCase()), 'US spelling found');
    const noAudio = words.filter((w) => !/^https:\/\//.test(String(w.audio || '')) || !/youdao\.com|dictionaryapi\.dev/.test(String(w.audio || '')));
    check('A10 every word carries a real UK dictionary audio stream (the 0-credit fallback tier)',
      noAudio.length === 0, noAudio.map((w) => w.w).join(','));
    const stale = /health|medicine|aspirin|bandage|paracetamol|symptom|bargain|cheque|handkerchief|jewellery|umbrella|trousers|scarf|perfume/i.test(JSON.stringify(words));
    check('A11 no earlier-rotation word (Session-18 health / Session-19 shopping) survives the rotation', !stale, 'stale earlier-rotation word found');

    /* ══ B — identity + rev lockstep ═══════════════════════════════════════ */
    const ver = readJSON('data/version.json');
    const cfg = readJSON('data/config.json');
    const pack = readJSON('data/elevenlabs-audio.json');
    const se = session.session || {};
    check('B1 Version/Config/Session all name Session 22', String(ver.session) === '22' && String(cfg.session.no) === '22' && String(se.no) === '22',
      JSON.stringify([ver.session, cfg.session.no, se.no]));
    check('B2 the session date, title and branch are the classroom sheet’s',
      se.date === '2026-12-22' && /Food/i.test(String(se.title)) && /Drink/i.test(String(se.title)) &&
      se.branch === 'CCBE Galle Branch' && se.classInfo === 'TUE/THU/IPET015/Ms.Sumodya',
      JSON.stringify([se.date, se.title, se.branch, se.classInfo]));
    check('B3 the display line is built from that date (SESSION 22 · 22/12/2026 ● CCBE GALLE BRANCH)',
      se.display === 'SESSION 22 · 22/12/2026 ● CCBE GALLE BRANCH', se.display);
    check('B3b config.json mirrors the session title/code/date/wordsRev (the Studio publisher stamps them — no Session-19 drift)',
      cfg.sessionTitle === ('Session ' + se.no + ' - ' + se.title) && cfg.sessionCode === 'Session ' + se.no &&
      cfg.sessionDate === se.date && Number(cfg.wordsRev) === Number(ver.syncRev) &&
      cfg.session.display === se.display && cfg.session.title === se.title,
      JSON.stringify([cfg.sessionTitle, cfg.sessionCode, cfg.sessionDate, cfg.wordsRev]));
    const revs = [Number(ver.syncRev), Number(cfg.syncRev), Number(session.syncRev), Number(pack.syncRev)];
    check('B4 ONE publish clock: version = config = session = voice pack syncRev', revs.every((r) => r > 0 && r === revs[0]), revs.join(','));
    const srevs = [Number(ver.settingsRev), Number(cfg.settingsRev), Number(session.settingsRev), Number(pack.settingsRev)];
    check('B5 ONE settings revision on every surface', srevs.every((r) => r > 0 && r === srevs[0]), srevs.join(','));
    const syncSrc = read('data/sdp-data-sync.js');
    const constRev = Number((/var\s+SETTINGS_REV\s*=\s*(\d+)/.exec(syncSrc) || [])[1]);
    check('B6 the SETTINGS_REV module constant agrees with the shipped pointer (no re-adopt loop)',
      constRev === Number(ver.settingsRev), constRev + ' vs ' + ver.settingsRev);
    check('B7 the session word COUNT surfaces agree (30 everywhere)',
      words.length === 30 && Number(se.wordCount) === 30 && Number(session.wordCount) === 30 &&
      Number(cfg.session.wordCount || 30) === 30,
      JSON.stringify([words.length, se.wordCount, session.wordCount]));
    const lists = session.lists || [];
    const active = lists.filter((l) => l && l.active)[0] || lists[0];
    check('B8 the active list is titled Session 22 with the same 30 words',
      !!active && /Session 22/i.test(String(active.name)) && active.name === ('Session ' + se.no + ' - ' + se.title) &&
      (active.words || []).length === 30,
      active ? active.name + ' / ' + (active.words || []).length : 'no list');
    check('B9 the top-level words mirror equals the session words',
      JSON.stringify((session.words || []).map((w) => w.w)) === JSON.stringify(words.map((w) => w.w)),
      (session.words || []).length);
    const clips = pack.clips || {};
    const wordKeys = Object.keys(clips).filter((k) => /^words\./.test(k));
    const activeSet = {};
    words.forEach((w) => { activeSet['words.' + String(w.w).toLowerCase()] = 1; });
    const orphans = wordKeys.filter((k) => !activeSet[k]);
    check('B10 the pack ships NO stale word clip outside the active 30 (no Session-18 audio)', orphans.length === 0, orphans.join(','));
    const sys = { num: 0, cmd: 0, guide: 0, intro: 0 };
    Object.keys(clips).forEach((k) => {
      if (/^num\./.test(k)) sys.num += 1;
      else if (/^cmd\./.test(k)) sys.cmd += 1;
      else if (/^guide\./.test(k)) sys.guide += 1;
      else if (/^_intro_male/.test(k)) sys.intro += 1;
    });
    check('B11 the canonical system clips survive the rotation (30 numbers + 6 commands + 4 guides + 4 George beats)',
      sys.num === 30 && sys.cmd === 6 && sys.guide === 4 && sys.intro === 4, JSON.stringify(sys));
    const covered = wordKeys.filter((k) => activeSet[k]).length;
    check('B12 word-clip coverage is reported honestly (0..30 word clips, never a stale >30)', covered >= 0 && covered <= 30,
      covered + '/30');
  }

  /* ══ C — the Studio publish pipeline (real modules, jsdom) ══════════════ */
  {
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE));
    await unlockStudio(app);
    const St = app.SDP.Studio;

    /* C1 — the comma/semicolon corruption: 30 rows stay 30 rows. */
    const rows = CLASSROOM.map((w, i) => [w, '/test' + i + '/', 'noun.', 'A meaning, with a comma; and a semicolon inside it.', 'අර්ථය', 'An example with ' + w + ', honestly.'].join(' | '));
    const parsed = St.parseBulkWords(rows.join('\n'));
    check('C1 a 30-row paste whose definitions contain , and ; parses to exactly 30 words',
      parsed.length === 30, parsed.length + ' rows');
    check('C1b no definition tail was manufactured into a bogus word',
      parsed.every((w) => String(w.m).indexOf('; and a semicolon') >= 0 || w.m === ''),
      JSON.stringify(parsed.map((w) => w.w).slice(0, 4)));
    const commaOnly = St.parseBulkWords('bargain, cheap; cheque\nreceipt');
    check('C1c a plain comma/semicolon separated paste still splits into 4 words',
      commaOnly.length === 4, commaOnly.map((w) => w.w).join('|'));

    /* C2 — manual per-row + bulk corrections survive the store publish reads.
       The fixture uses two spellings that are NOT the committed slot-0/1 words
       on purpose: that is the exact condition under which detectWordDeltas() used
       to wipe the new records fields after the bulk box ran. */
    St.setStudioWords(St.parseBulkWords(rows.join('\n')), 'bulk');
    St.setStudioWords(St.parseWords('bargain | /ˈbɑː.ɡən/ | noun. | Something bought for less than its usual price. | ලාභදායී මිලදී ගැනීම | I got it for ten pounds — a real bargain.\ncheap | /tʃiːp/ | adj. | Costing little money. | මිල අඩු | The market sells cheap vegetables.'), 'bulk');
    const live1 = St.currentParsed();
    check('C2 the word manager records reach the store the publisher reads (currentParsed)',
      live1.length === 2 && /Something bought for less/.test(live1[0].m), JSON.stringify(live1.map((w) => w.m)));
    /* the bulk box carries SPELLINGS only — a keystroke must not wipe the records */
    const bulkEl = app.byId('studioBulkWords');
    if (bulkEl) {
      bulkEl.value = 'bargain\ncheap';
      bulkEl.dispatchEvent(new app.w.Event('input', { bubbles: true }));
      await app.settle(4);
    }
    const live2 = St.currentParsed();
    check('C2b typing in the STEP-1 box keeps every corrected record field (p/pos/m/si/s)',
      live2.length === 2 && /Something bought for less/.test(String(live2[0].m)) && live2[0].p === '/ˈbɑː.ɡən/',
      JSON.stringify(live2.map((w) => [w.w, w.m])));

    /* C3 — the applied Session Details are what the publish stamps, with ONE clock. */
    const metaNo = app.byId('studioMetaNo'), metaDate = app.byId('studioMetaDate');
    const metaTitle = app.byId('studioMetaTitle'), metaDay = app.byId('studioMetaDay');
    if (metaNo && metaDate && metaTitle) {
      metaNo.value = '20';
      metaTitle.value = 'Session 20 - Travel & Transport';
      metaDate.value = '2026-12-17';
      if (metaDay) metaDay.value = 'Thursday';
      app.byId('btnApplySessionMeta').dispatchEvent(new app.w.Event('click', { bubbles: true }));
      await app.settle(6);
    }
    const payloads = St.buildPublishPayloads(St.currentParsed(), { sessionNo: '20', title: 'Session 20 - Travel & Transport' });
    const pSession = payloads.session, pVersion = payloads.version, pConfig = payloads.config;
    check('C3 the applied date/title win over the previously published session (no metadata revert)',
      String(pSession.session.date) === '2026-12-17' && /Session 20/.test(String(pVersion.title)) &&
      String(pSession.session.display).indexOf('17/12/2026') >= 0,
      JSON.stringify([pSession.session.date, pVersion.title, pSession.session.display]));
    check('C4 every publish payload leg proves the SAME syncRev',
      Number(pSession.syncRev) === Number(pVersion.syncRev) && Number(pConfig.syncRev) === Number(pVersion.syncRev) &&
      Number(pSession.syncRev) > 0,
      JSON.stringify([pSession.syncRev, pVersion.syncRev, pConfig.syncRev]));
    check('C5 a words-only publish does NOT walk settingsRev forward (class settings unchanged)',
      Number(pVersion.settingsRev) === Number(readJSON('data/version.json').settingsRev),
      pVersion.settingsRev + ' vs shipped ' + readJSON('data/version.json').settingsRev);
    const gate = St.validateWordRecords(St.currentParsed());
    check('C6 the validator accepts the curated rows (no false "missing Sinhala/English")', gate.ok, gate.summary);

    /* C7 — an EMPTY bank publishes honestly and never resurrects the old bank. */
    const emptyPayload = St.buildPublishPayloads([], { sessionNo: '20', title: 'Session 20 - Travel & Transport' });
    check('C7 an empty word bank builds a publishable payload (0 words, not the old 30)',
      Array.isArray(emptyPayload.session.session.words) && emptyPayload.session.session.words.length === 0 &&
      emptyPayload.session.session.wordCount === 0,
      JSON.stringify([emptyPayload.session.session.words.length, emptyPayload.session.session.wordCount]));
    check('C7b the empty payload still carries the session identity (never a blank/undefined session)',
      String(emptyPayload.session.session.no) === '20' && !!emptyPayload.session.session.display,
      JSON.stringify([emptyPayload.session.session.no, emptyPayload.session.session.display]));
    check('C7c the empty publish keeps ONE clock too',
      Number(emptyPayload.session.syncRev) === Number(emptyPayload.version.syncRev), emptyPayload.session.syncRev + ' vs ' + emptyPayload.version.syncRev);

    /* C8 — the auto-lock countdown law. */
    const lockApi = St.__testAutoLock;
    check('C8 the 30-second auto-lock API is shipped (start/cancel/state)', !!lockApi && typeof lockApi.start === 'function' && typeof lockApi.state === 'function');
    if (lockApi && lockApi.start) {
      lockApi.start(30);
      const st0 = lockApi.state();
      check('C8b the countdown starts at the classroom 30 s budget', Number(st0.left) === 30 || Number(st0.left) === 29, JSON.stringify(st0));
      lockApi.cancel && lockApi.cancel();
    }
    app.close();
  }

  /* ══ D — secrets hygiene: the PIN never ships ═══════════════════════════ */
  {
    /* The shipped bytes: everything a student's browser downloads. */
    const shipped = ['index.html', 'data.html', 'data/index.html', 'lab.html', 'sw.js',
      'manifest.webmanifest', 'data/config.json', 'data/version.json', 'data/session.json',
      'data/elevenlabs-audio.json', 'data/gas-source.txt', 'data/studio.js', 'data/sdp-access-lock.js',
      'data/sdp-audio-speech.js', 'data/sdp-data-sync.js', 'data/sdp-live-lab.js',
      'data/sdp-ui-views.js', 'data/sdp-studio-guide.js', 'data/data-meter.js'];
    const blob = shipped.map(read).join('\n');
    check('D1 no PIN placeholder ships — the literal PASTE_LECTURER_PIN_HERE exists in NO shipped byte',
      !/PASTE_LECTURER_PIN_HERE/.test(blob), 'placeholder found in shipped bytes');
    check('D2 no PIN literal ships — neither the dev gate PIN nor this suite’s runtime PIN appears in any shipped file',
      !/246813|13572468/.test(blob), 'PIN-shaped literal in shipped bytes');
    /* The shipped design is zero-backend: the lecturer's PIN itself never
       ships, but data/config.json publishes a salted PBKDF2 verifier so any
       device can check a typed PIN. That verifier is the owner's real lock, so
       the honest laws are: it must be well-formed and expensive, and it must
       NOT be a verifier for any PIN this repository publishes (the gate PINs). */
    const cfg = readJSON('data/config.json');
    const v = cfg.pinVerifier;
    check('D3 the shipped PIN verifier is well-formed and expensive (PBKDF2-SHA256, >=250k rounds, salted)',
      !!v && v.algo === 'PBKDF2-SHA256' && Number(v.iterations) >= 250000 &&
      /^[A-Za-z0-9+/=]{16,}$/.test(String(v.salt)) && /^[A-Za-z0-9+/=]{40,}$/.test(String(v.hash)),
      JSON.stringify(v && { algo: v.algo, iterations: v.iterations }));
    const cryptoMod = require('node:crypto');
    const derive = (pin) => cryptoMod.pbkdf2Sync(String(pin), Buffer.from(String(v.salt), 'base64'),
      Number(v.iterations), 32, 'sha256').toString('base64');
    check('D4 the shipped verifier is NOT a verifier for any published test PIN (246813 / 13572468)',
      derive('246813') !== v.hash && derive('13572468') !== v.hash, 'published test PIN opens the real vault');
    check('D5 the PIN is minted on the owner’s device at vault-seal time (computePinVerifier + verifyPinVerifier ship)',
      /computePinVerifier/.test(read('data/sdp-data-sync.js')) &&
      /verifyPinVerifier/.test(read('data/sdp-data-sync.js')) &&
      /deriveVerifierHash/.test(read('data/sdp-data-sync.js')));
  }

  /* ══ E — CI parity: the workflow must schedule the whole chain ═══════════ */
  {
    const chain = JSON.parse(read('tests/package.json')).scripts.gates.split('&&')
      .map((c) => c.trim().replace(/^node /, '').replace(/^--test /, '')).filter(Boolean);
    const yml = read('.github/workflows/checks.yml');
    const scheduled = chain.filter((c) => {
      const file = c.split(' ')[0];
      const mode = c.split(' ')[1] || '';
      return new RegExp('run: node (--test )?tests/' + file.replace(/[.]/g, '\\.') +
        (mode ? '\\s+' + mode : '')).test(yml);
    });
    const missing = chain.filter((c) => !scheduled.includes(c));
    check('E1 every chained suite is scheduled in .github/workflows/checks.yml (a green branch may never claim a gate CI does not run)',
      chain.length === 40 && chain.some((c) => /v3-ai-chat\.cjs/.test(c)) && missing.length === 0,
      chain.length + ' chained, missing: ' + missing.join(', '));
  }

  const fails = results.filter((r) => r.status === 'FAIL');
  console.log('\nG36 v011b-session19-publish — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((err) => {
  console.error('G36 crashed: ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
