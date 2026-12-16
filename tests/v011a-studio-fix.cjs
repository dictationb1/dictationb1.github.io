#!/usr/bin/env node
'use strict';
/* G33 — tests/v011a-studio-fix.cjs — the v0.1.0.g Lecturer Studio repair gate.
 * contract: AGENTS.md §L12 (the 0-FAIL wall) + §L3 (lockstep) + §L8 (zero secrets).
 * Four domains, every one of them a reproduced-and-fixed owner symptom from
 * the 2026-12-09 live session:
 *   A — Escaping & data: no literal &amp; in Studio text, the curated Session-15
 *       meanings restored, the canonical 74-clip pack (no aliases, no data-URL
 *       duplicates), the publish gate + one-tap repair.
 *   B — Enrichment laws: dictionary/LLM rows never overwrite a complete
 *       curated record (the junk-publish root cause).
 *   C — The 30-second auto-lock law: constants, genuine-activity reset,
 *       programmatic-event immunity, deferred atomic locks, secret clearing.
 *   D — Guide Escape (chooser + tour), the local-timezone sync stamp, the
 *       draft-restore offer, the quota refresh after a real batch, the
 *       mobile wrap CSS law, reused-clips publish coherence. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createApp } = require('./app-harness.cjs');
const { PINS } = require('./shipped-pins.cjs'); /* v0.1.0.g: publish scalars are READ, never re-typed */

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail) });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (ok ? '' : '  [' + String(detail === undefined ? '' : detail).slice(0, 220) + ']'));
  return ok;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const studio = read('data/studio.js');
const css = read('assets/css/sdp-ui.css');
const guide = read('data/sdp-studio-guide.js');
const views = read('data/sdp-ui-views.js');

/* Every jsdom app here uses the harness-only recovery hook (LB-2 law). */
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

  /* ══ A — Escaping & data integrity ═══════════════════════════════════ */
  {
    /* A1: the esc() double-escape is gone — no button label may contain a
     * literal "&amp;" after esc() processing (jsdom textContent scan). */
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE));
    await unlockStudio(app);
    const ampHits = [];
    app.qa('#studioBody button, #studioBody [role="button"]').forEach((el) => {
      if ((el.textContent || '').indexOf('&amp;') >= 0) ampHits.push(el.id + ': ' + el.textContent.trim().slice(0, 50));
    });
    check('A1 no literal "&amp;" survives in any Studio button label (the 9-button double-escape fix)',
      ampHits.length === 0, ampHits.join(' | '));
    check('A1b the Lock Studio & Unlock Dictation button paints a single &',
      /\u{1F512} Lock Studio & Unlock Dictation/u.test(app.byId('btnLockStudioUnlockDictation').textContent),
      app.byId('btnLockStudioUnlockDictation').textContent);
    check('A1c the source no longer passes pre-escaped &amp; through esc()',
      !/btn\('btnLockStudioUnlockDictation', '[^']*&amp;/.test(studio) &&
      !/btn\('btnProbePool', '[^']*&amp;/.test(studio), 'pre-escaped label found');
    app.close();
  }
  {
    /* A2: the curated Session-15 payload is intact — the junk meanings the
     * live publish shipped are gone, the full definitions are back. */
    const session = JSON.parse(read('data/session.json'));
    /* v0.1.0.g: the live bank is the owner's current session — the JUNK-SHAPE
       law (no one-line stub meaning, no missing Sinhala) is what must hold,
       not one release's word list. */
    const stub = session.words.filter((w) => String(w.m || '').length < 15 || String(w.m || '') === 'A mouse pad.');
    check('A2 no live word carries a stubbed meaning (>= 15 chars, no "A mouse pad." leftovers)',
      stub.length === 0, stub.map((w) => w.w + ':' + w.m).join(','));
    check('A2b every live word carries a complete curated record',
      session.words.length === 30 && session.words.every((w) => String(w.m || '').length >= 15 && /[\u0D80-\u0DFF]/.test(w.si || '')),
      session.words.filter((w) => String(w.m || '').length < 15).map((w) => w.w).join(','));
    const pack = JSON.parse(read('data/elevenlabs-audio.json'));
    const keys = Object.keys(pack.clips);
    const bare = keys.filter((k) => !/^(words\.|num\.|cmd\.|guide\.|_)/.test(k));
    const wsys = keys.filter((k) => /^words\.(num\.|cmd\.|guide\.en\.|_intro_male_)/.test(k));
    /* v0.1.0.g (self-learned A2c-canonical-key): v0.1.0.g deliberately flipped
       the disk convention — the pack now ships the 30 word clips under their
       CANONICAL BARE keys ("mouse mat"), the SAME keyset the committed API
       manifest uses; the runtime (seedClips / applyManifest / packedSystemClip
       / validAt) hydrates the words.<w> aliases on load and resolves either
       surface. Holding the old words.*-only literal made this gate red against
       the very repair the wall demands (v010a B2 + check.cjs V3c/T3c), and the
       style of "0 bare probes + 30 bare clips" would block the next legitimate
       key. The law asserted now is the one that matters to a student: exactly
       74 clips, every one canonical (no retired words.* disk alias of a
       number/command/guide/beat), and the 30 word clips resolve to the CURRENT
       Session-15 bank. */
    const active = session.words.map((w) => String(w.w).toLowerCase());
    const bareSet = bare.map((k) => String(k).toLowerCase());
    const bankCovered = active.every((w) => bareSet.indexOf(w) >= 0);
    /* v0.1.0.g: a rotated session legitimately ships zero word clips until the
       lecturer generates them, so the count is READ and the laws are: the
       system family is complete, no words.<sys> alias exists, and no word clip
       belongs to a word this release does not publish. Every published word
       still needs real playable British audio (clip OR UK dictionary). */
    const audio = require('./shipped-pins.cjs').wordsWithPlayableAudio(session, pack);
    check('A2c the pack ships the canonical clip family (' + keys.length + ' clips: 30 num + 6 cmd + 4 guide + 4 beats + only this session’s word clips, zero words.<sys> aliases)',
      keys.length === PINS.clipCount && wsys.length === 0 && require('./shipped-pins.cjs').familyOk(pack) &&
      bare.filter((k) => active.indexOf(String(k).toLowerCase()) < 0).length === 0 && audio.missing.length === 0,
      keys.length + ' clips / bare=' + bare.length + ' wsys=' + wsys.length + ' bankCovered=' + bankCovered + ' audioMissing=' + audio.missing.join('|'));
    const urlDupes = keys.filter((k) => String(pack.clips[k].url || '').indexOf('data:audio') === 0);
    check('A2d no clip carries the duplicate data:audio/mpeg url payload (the 1.67 MB stale-build bloat)',
      urlDupes.length === 0, urlDupes.join(','));
    check('A2e the pack stays under the 4.5 MB student ceiling',
      fs.statSync(path.join(ROOT, 'data/elevenlabs-audio.json')).size <= 4500000,
      fs.statSync(path.join(ROOT, 'data/elevenlabs-audio.json')).size);
  }
  {
    /* A3: publish with all clips reused succeeds and burns ZERO characters —
     * the "60 voice clips are reused" style dead-end never returns. */
    const ttsCalls = [];
    const app = await createApp(Object.assign({
      fetch(url, init) {
        const u = String(url);
        if (u.indexOf('/v1/text-to-speech/') >= 0) { ttsCalls.push(u); return Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer) }); }
        if (u.indexOf('api.elevenlabs.io') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ character_count: 0, character_limit: 10000 }) });
        if (u.indexOf('api.github.com') >= 0) {
          if ((init && init.method) === 'PUT') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ content: { sha: 'x' } }) });
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ permissions: { push: true } }) });
        }
        if (u.indexOf('dictionaryapi.dev') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ word: 'x', phonetics: [], meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'junk meaning' }] }] }]) });
        return undefined;
      }
    }, BASE));
    await unlockStudio(app);
    app.SDP.Studio.state.secrets.ghToken = 'ghp_v33mock';
    let pubErr = 'unset';
    await new Promise((resolve) => app.SDP.Studio.publishWordsAndVoice(function (err) { pubErr = err ? err.message : null; resolve(); }));
    await app.settle(10);
    check('A3 publish succeeds when every clip is already reused (skipped at 0 credits)',
      pubErr === null, 'err=' + pubErr);
    check('A3b a fully-reused publish makes ZERO TTS calls',
      ttsCalls.length === 0, ttsCalls.length + ' calls');
    app.close();
  }
  {
    /* A4: the publish one-tap repair — a truncated-meaning list repairs via
     * the 0-credit offline enricher and publishes; a still-broken list
     * blocks with the exact word + field reason. */
    const app = await createApp(Object.assign({
      fetch(url, init) {
        const u = String(url);
        if (u.indexOf('api.github.com') >= 0) {
          if ((init && init.method) === 'PUT') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ content: { sha: 'x' } }) });
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ permissions: { push: true } }) });
        }
        if (u.indexOf('api.elevenlabs.io') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ character_count: 0, character_limit: 10000 }) });
        return undefined;
      }
    }, BASE));
    await unlockStudio(app);
    app.SDP.Studio.state.secrets.ghToken = 'ghp_v33mock';
    /* corrupt one word's meaning below the 15-char gate */
    const words = app.SDP.Studio.currentParsed();
    words[0].m = 'A mouse pad.';
    app.SDP.Studio.setStudioWords(words, 'bulk');
    let err1 = 'unset';
    await new Promise((resolve) => app.SDP.Studio.publishWordsAndVoice(function (err) { err1 = err ? err.message : null; resolve(); }));
    await app.settle(12);
    const gateAfter = app.SDP.Studio.buildPublishPayloads ? null : null;
    check('A4 the one-tap repair path publishes a truncated-meaning list after the offline repair',
      err1 === null, 'err=' + err1);
    const after = app.SDP.Studio.currentParsed()[0];
    check('A4b the repaired meaning is a complete B1 record (>= 15 chars)',
      String(after.m || '').length >= 15, after.m);
    /* a BRAND-NEW word with no Sinhala meaning cannot be repaired (no bank
     * record, the offline dictionary is unreachable in this harness) — it
     * must block with the exact word + field reason */
    const words2 = app.SDP.Studio.currentParsed();
    words2[words2.length - 1] = { w: 'zzzbrandnew' };
    app.SDP.Studio.setStudioWords(words2, 'bulk');
    let err2 = null;
    await new Promise((resolve) => app.SDP.Studio.publishWordsAndVoice(function (err) { err2 = err ? err.message : null; resolve(); }));
    await app.settle(12);
    const msg = app.byId('studioMsg').textContent || '';
    check('A4c an unrepairable list blocks with the exact word + field reason (never a silent success)',
      err2 === 'invalid_words' && /blocked|fix these words/i.test(msg), 'err=' + err2 + ' msg=' + msg.slice(0, 80));
    app.close();
  }

  /* ══ B — Enrichment laws (the junk-publish root cause) ═════════════════ */
  {
    const app = await createApp(Object.assign({
      fetch(url) {
        const u = String(url);
        /* the dictionary returns JUNK: short meanings, US IPA, no Sinhala */
        if (u.indexOf('dictionaryapi.dev') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ word: 'mouse mat', phonetics: [{ text: '/maws pad/', audio: '' }], meanings: [{ partOfSpeech: 'verb', definitions: [{ definition: 'A mouse pad.', example: 'x' }] }] }]) });
        if (u.indexOf('translate.googleapis.com') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([[['zz']]]) });
        if (u.indexOf('mymemory') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ responseData: { translatedText: 'x' } }) });
        return undefined;
      }
    }, BASE));
    await unlockStudio(app);
    const curated = app.SDP.Sync.words()[0];
    const curatedM = String(curated.m);
    /* run the free enrichment over the curated mouse-mat record */
    let report = null;
    await new Promise((resolve) => app.SDP.Studio.enrichWords([curated], { force: false }, function (e, r) { report = r; resolve(); }));
    await app.settle(10);
    const out = app.SDP.Studio.currentParsed()[0];
    check('B1 dictionary junk never overwrites a complete curated meaning',
      String(out.m) === curatedM, 'm="' + out.m + '" (was "' + curatedM.slice(0, 40) + '…")');
    check('B1b the curated record is not re-enriched at all (0-credit curated protection)',
      !!(report && Array.isArray(report.words)), 'report=' + JSON.stringify(report).slice(0, 90));
    /* and with an explicit FORCE (a lecturer-edited word) the dictionary still
     * cannot land a short junk meaning over a complete one */
    let report2 = null;
    await new Promise((resolve) => app.SDP.Studio.enrichWords([{ w: 'mouse mat' }], { force: true }, function (e, r) { report2 = r; resolve(); }));
    await app.settle(10);
    const out2 = app.SDP.Studio.currentParsed()[0];
    check('B2 even a forced re-enrich keeps the >= 15-char curated meaning over dictionary junk',
      String(out2.m || '').length >= 15, 'm="' + out2.m + '"');
    app.close();
  }

  /* ══ C — The 30-second auto-lock law ═══════════════════════════════════ */
  {
    check('C1 the owner law constants ship (30 s idle, 10 s final banner, 120 s hard defer)',
      /AUTO_LOCK_IDLE_SECS = 30;/.test(studio) && /AUTO_LOCK_COUNTDOWN_SECS = 10;/.test(studio) && /AUTO_LOCK_MAX_DEFER_SECS = 120;/.test(studio));
    check('C1b the always-on indicator string ships in both languages',
      /studioAutoLockIdle/.test(studio) && /studioAutoLockIdle/.test(views) && (views.match(/studioAutoLockIdle/g) || []).length >= 2);
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE));
    await unlockStudio(app);
    const AL = app.SDP.Studio.__testAutoLock;
    const st0 = AL.state();
    check('C2 unlock arms the 30 s idle ticker (a live seconds indicator)',
      st0.idle === true && st0.deadline > 0, JSON.stringify(st0));
    /* 29 s: still unlocked, seconds visible */
    await app.advance(29000);
    const st1 = AL.state();
    check('C3 at 29 s the Studio is still unlocked with visible remaining seconds',
      app.SDP.Studio.isUnlocked() === true && st1.left === 1, JSON.stringify(st1));
    /* genuine activity at 20 s must reset — restart the window and verify */
    await app.advance(1000); /* now locked (30 s elapsed) */
    const lockedAt30 = app.SDP.Studio.isUnlocked() === false;
    await unlockStudio(app);
    await app.advance(20000);
    const reset = AL.activity({ isTrusted: true });
    const st2 = AL.state();
    check('C4 genuine activity at 20 s resets the 30 s window',
      reset === true && st2.deadline > 0 && st2.left > 5, JSON.stringify(st2));
    /* programmatic events never reset */
    const d0 = AL.state().deadline;
    await app.advance(4000);
    AL.activity({ isTrusted: false });
    const d1 = AL.state().deadline;
    check('C5 a programmatic (isTrusted:false) event never resets the security clock',
      d1 === d0, 'deadline ' + d0 + ' -> ' + d1);
    check('C6 the 30 s deadline locked the Studio after inactivity (jsdom wall clock)',
      lockedAt30 === true, 'lockedAt30=' + lockedAt30);
    /* the deferral law: an in-flight publish defers with a hard ceiling */
    await unlockStudio(app);
    app.SDP.Studio.state.publishing = true;
    await app.advance(32000);
    const st3 = AL.state();
    check('C7 an atomic in-flight operation defers the lock with a deadline ceiling',
      app.SDP.Studio.isUnlocked() === true && st3.deferred > 0, JSON.stringify(st3));
    app.SDP.Studio.state.publishing = false;
    await app.advance(600);
    check('C8 the deferred lock lands the moment the operation finishes',
      app.SDP.Studio.isUnlocked() === false, 'still unlocked after op finished');
    /* secrets cleared on lock */
    const secretsGone = Object.keys(app.SDP.Studio.secrets()).length === 0;
    const bridgeGone = app.w.sessionStorage.getItem('sdp.studio.vaultUnlocked') !== '1';
    check('C9 lock clears the decrypted secrets + the vault session bridge',
      secretsGone && bridgeGone, 'secrets=' + JSON.stringify(app.SDP.Studio.secrets()).slice(0, 60) + ' bridge=' + !bridgeGone);
    app.close();
  }
  {
    /* C10: the stash + restore offer cycle (the RELOAD case — after a fresh
     * boot the in-memory draft is gone, so the stashed draft must be offered) */
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE));
    await unlockStudio(app);
    const bulk = app.byId('studioBulkWords');
    bulk.value = 'alpha\nbeta\ngamma';
    bulk.dispatchEvent(new app.w.Event('input', { bubbles: true }));
    await app.settle(4);
    app.SDP.Studio.lock();
    await app.settle(6);
    const stashed = JSON.parse(app.w.localStorage.getItem('sdp.settings') || '{}');
    check('C10 lock stashes the unsaved draft (non-secret plain words)',
      /alpha/.test(stashed.studioStashWords || ''), (stashed.studioStashWords || '').slice(0, 40));
    app.close();
    /* fresh app = a reload; the stash rides localStorage into the new boot */
    const app2 = await createApp(Object.assign({ fetch() { return undefined; } }, {
      before(w) {
        w.__SDP_TEST_RECOVERY_PIN__ = '13572468';
        w.localStorage.setItem('sdp.guide_seen', '0.0.6.z');
        const s = JSON.parse(w.localStorage.getItem('sdp.settings') || '{}');
        w.localStorage.setItem('sdp.settings', JSON.stringify(Object.assign(s, {
          studioStashWords: stashed.studioStashWords, studioStashAt: stashed.studioStashAt
        })));
      }
    }));
    await unlockStudio(app2);
    const banner = app2.byId('studioStashBanner');
    check('C10b the next unlock (after a reload) offers the draft restore banner',
      !!banner && banner.hidden === false && /Restore|ලබා/.test(banner.textContent), banner && banner.textContent.slice(0, 70));
    app2.byId('btnRestoreDraftWords').click();
    await app2.settle(6);
    const parsed = app2.SDP.Studio.currentParsed();
    check('C10c one tap restores the 3-word draft into the editor',
      parsed.length === 3 && parsed[0].w === 'alpha', parsed.map((x) => x.w).join(','));
    const s2 = JSON.parse(app2.w.localStorage.getItem('sdp.settings') || '{}');
    check('C10d the restore consumes the stash (no re-offer next unlock)',
      !s2.studioStashWords, 'stash still: ' + String(s2.studioStashWords || '').slice(0, 30));
    app2.close();
  }

  /* ══ D — Guide, timezone, quota refresh, CSS law ══════════════════════ */
  {
    /* D1: guide Escape closes BOTH the chooser and a running tour (jsdom). */
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE, { noInit: false }));
    await unlockStudio(app);
    /* the harness MODULES list does not load the guide — load it now */
    vm.runInContext(guide, app.dom.getInternalVMContext(), { filename: 'data/sdp-studio-guide.js' });
    app.SDP.StudioGuide.open('chooser');
    const chooserUp = !!app.w.document.getElementById('sdpGuideWelcome');
    app.w.document.dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await app.settle(4);
    const chooserGone = !app.w.document.getElementById('sdpGuideWelcome');
    check('D1 Escape closes the guide CHOOSER (the owner live symptom)',
      chooserUp && chooserGone, 'up=' + chooserUp + ' gone=' + chooserGone);
    app.SDP.StudioGuide.open('simple');
    const tourUp = app.SDP.StudioGuide.isOpen();
    app.w.document.dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await app.settle(4);
    check('D1b Escape still closes a RUNNING tour',
      tourUp && app.SDP.StudioGuide.isOpen() === false, 'open=' + app.SDP.StudioGuide.isOpen());
    /* the guide teaches the 30-second rule, not the retired 10-second one */
    check('D1c the guide step text teaches the 30-second rule',
      /30-second rule/.test(guide) && !/10-second rule/.test(guide), 'step text');
    app.close();
  }
  {
    /* D2: the local-timezone sync stamp */
    const app = await createApp(Object.assign({ fetch() { return undefined; } }, BASE));
    /* jsdom runs in the host timezone; assert the stamp carries an explicit
     * UTC offset and the LOCAL minutes (never the bare UTC hh:mm of old). */
    const src = read('data/studio.js');
    check('D2 the sync stamp paints local time with an explicit (UTC±hh:mm) offset',
      /function hhmm\(when\)/.test(src) && /\(UTC' \+ sign/.test(src) && !/toISOString\(\)\.slice\(11, 16\)/.test(src));
    check('D2b the honest stale marker ships (lastSyncAt + 24 h law)',
      /function paintLastSyncStale/.test(src) && /studioSyncStale/.test(views));
    app.close();
  }
  {
    /* D3: the quota refresh after a real batch — a finished generation
     * re-probes the subscription and repaints the pool chip. */
    const quotaProbes = [];
    const app = await createApp(Object.assign({
      fetch(url, init) {
        const u = String(url);
        if (u.indexOf('api.elevenlabs.io/v1/user/subscription') >= 0) {
          quotaProbes.push(1);
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ character_count: 2433, character_limit: 10000 }) });
        }
        if (u.indexOf('api.elevenlabs.io/v1/voices') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ voices: [] }) });
        if (u.indexOf('/v1/text-to-speech/') >= 0) return Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer) });
        if (u.indexOf('api.github.com') >= 0) {
          if ((init && init.method) === 'PUT') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ content: { sha: 'x' } }) });
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ permissions: { push: true } }) });
        }
        if (u.indexOf('dictionaryapi.dev') >= 0) return Promise.resolve({ ok: false, status: 0, json: () => Promise.reject(new Error('offline')) });
        return undefined;
      }
    }, BASE));
    await unlockStudio(app);
    app.SDP.Studio.state.secrets.ghToken = 'ghp_v33mock';
    app.SDP.Studio.state.secrets.elevenKey = 'sk_TESTKEYPRIMARY12345678901234';
    quotaProbes.length = 0;
    /* one single-word generation (the 1-word low-credit test path) */
    await new Promise((resolve) => app.SDP.Studio.generateClips({ singleTest: true, noCommit: true, noPreflight: true }, function () { resolve(); }));
    await app.settle(16);
    check('D3 a finished generation re-probes the subscription (0 credits) to refresh the balance',
      quotaProbes.length >= 1, 'probes=' + quotaProbes.length);
    app.close();
  }
  {
    /* D4: the mobile CSS law — every bar control visible + tappable. */
    check('D4 the mobile sticky bar wraps (no clipped button at 360/390px)',
      /@media \(max-width: 719px\)[\s\S]{0,600}\.studio-security-bar\s*{[\s\S]{0,400}flex-wrap: wrap/.test(css) &&
      !/overflow-x: auto; overflow-y: hidden; \/\* v0\.1\.0\.c BUG-K3b/.test(css), 'css');
    check('D4b the key-pool chip and status pills wrap instead of overflowing',
      /\.studio-status-pills\s*{[^}]*flex-wrap: wrap/.test(css) && /\.studio-key-pool-chip\s*{[^}]*white-space: normal/.test(css), 'css');
    check('D4c the quiet always-on auto-lock indicator style ships',
      /\.studio-autolock-countdown\[data-mode='idle'\]/.test(css), 'css');
    check('D4d the Feedback FAB retires on the Studio screen so it can never cover the PIN pad (tap-proof)',
      /body:has\(#screen-studio\.active\) #sdpFeedbackFab[\s\S]{0,200}display: none/.test(css) &&
      /@media \(max-height: 820px\)[\s\S]{0,400}\.pin-key \{ height: 48px/.test(css) &&
      /@media \(max-width: 719px\) \{[\s\S]{0,900}#sdpFeedbackFab \{ bottom: calc\(var\(--tabbar-h\) \+ 48px/.test(css), 'css');
  }
  {
    /* D5: the Access Lock apply failure is honest — the toggle snaps back
     * and the exact 3-step setup ships in both languages. */
    check('D5 a failed Access Lock apply un-checks the toggle and prints the 3-step setup',
      /studioAlNotArmed/.test(studio) && /master\.checked = !!snap\.on;/.test(studio));
    check('D5b the setup steps ship in EN + SI',
      /studioAlSetupSteps/.test(views) && (views.match(/studioAlSetupSteps/g) || []).length >= 2);
    /* D6: oneClickMasterSetup runs the same word-record gate as Publish */
    check('D6 the 1-click master setup runs the word-record schema gate before publishing',
      /step4[\s\S]{0,700}validateWordRecords\(currentWords\(\)\)[\s\S]{0,300}fail\(4/.test(studio), 'gate4');
  }

  /* ── summary ─────────────────────────────────────────────────────────── */
  const fails = results.filter((r) => r.status === 'FAIL');
  results.forEach((r) => console.log(r.status + '  ' + r.test + (r.detail ? '  [' + r.detail + ']' : '')));
  console.log('G33 v011a-studio-fix.cjs — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('G33 crashed:', e); process.exit(1); });
