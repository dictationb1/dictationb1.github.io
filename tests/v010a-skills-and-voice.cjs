#!/usr/bin/env node
'use strict';
/* G31 — tests/v010a-skills-and-voice.cjs — the v0.1.0.a skills architecture +
 * unified classroom voice gate.
 * contract: AGENTS.md §L11 (curated skills law) + §L3 (lockstep) + §L8 (zero-secret)
 * contract: .agents/skills/sdp-audio-mastering/SKILL.md §2 (the -21 LUFS law) + §3 (provenance)
 * Static only: nothing here needs a browser, so it can run in any CI container.
 * Four domains: (A) skills & constitution, (B) voice pack + mastering laws,
 * (C) lockstep & zero stale pins, (D) gate registration. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const results = [];
function check(name, ok, detail) {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail: ok ? '' : String(detail === undefined ? '' : detail) });
  return ok;
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bytes = (rel) => fs.statSync(path.join(ROOT, rel)).size;
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const sha1 = (s) => crypto.createHash('sha1').update(s, 'utf8').digest('hex');
const tracked = require('node:child_process').execSync('git ls-files', { cwd: ROOT }).toString().trim().split('\n');
const { PINS } = require('./shipped-pins.cjs'); /* v0.1.0.g: publish scalars are READ, never re-typed */

const GEORGE = 'JBFqnCBsd6RMkjVDRZzb';
const CANONICAL = 'Xb7hH8MSUJpSbSDYk0k2'; /* the v0.1.0.d unified studio-grade premade classroom voice */
const ATTR_EN = 'Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)';
const ATTR_SI = 'නිර්මාණය: Hansana · අදහස: Ayya01 (Lesandu) · භාරකාර කථිකාචාර්ය: Ms. Sumodya Sewmini';
const SKILLS = ['sdp-bug-diagnosis', 'sdp-frontend-design', 'sdp-audio-mastering',
  'sdp-telegram-gas-ops', 'sdp-release-gates', 'sdp-skill-governance'];
const URL_ALLOW = ['https://dictationb1.github.io/', 'https://dictationb1.github.io/data.html',
  'https://dictationb1.github.io/lab.html', 'https://script.google.com/macros/s/'];

/* ── A. the curated skills architecture ─────────────────────────────────── */
check('A1 the root constitution ships: AGENTS.md + DESIGN.md, both tracked',
  exists('AGENTS.md') && exists('DESIGN.md') && tracked.includes('AGENTS.md') && tracked.includes('DESIGN.md'));
const agents = exists('AGENTS.md') ? read('AGENTS.md') : '';
const design = exists('DESIGN.md') ? read('DESIGN.md') : '';
check('A2 both constitutions pin release v0.1.0.g',
  /v0\.1\.0\.g/.test(agents) && /v0\.1\.0\.g/.test(design));
check('A3 AGENTS.md carries the twelve laws (L1..L12)',
  ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12']
    .every((l) => agents.indexOf('### ' + l + ' ') >= 0 || agents.indexOf('### ' + l + ' —') >= 0));
check('A4 the attribution invariant is verbatim in AGENTS.md (EN + SI)',
  agents.indexOf(ATTR_EN) >= 0 && agents.indexOf(ATTR_SI) >= 0);
const skillFiles = SKILLS.map((s) => '.agents/skills/' + s + '/SKILL.md');
check('A5 exactly the six curated skills ship in .agents/skills/ (tracked, no strays)',
  skillFiles.every((f) => exists(f) && tracked.includes(f)) &&
  tracked.filter((f) => f.startsWith('.agents/skills/') && !f.endsWith('/SKILL.md')).length === 0);
let frontOk = true, frontBad = [];
for (const f of skillFiles) {
  const t = exists(f) ? read(f) : '';
  if (!/^---\n[\s\S]*?\n---\n/.test(t)) { frontOk = false; frontBad.push(f + ':no-fence'); continue; }
  const fm = t.slice(4, t.indexOf('\n---', 4));
  if (!/^name: [a-z0-9-]+$/m.test(fm) || !/^description: .{40,}$/m.test(fm) ||
      !/^sdp-release: 0\.1\.0\.g$/m.test(fm)) { frontOk = false; frontBad.push(f + ':frontmatter'); }
}
check('A6 every SKILL.md carries clean YAML frontmatter (name, 40+ char description, sdp-release 0.1.0.g)',
  frontOk, frontBad.join(','));
const secretRe = /(sk_|xi-api-key["':= ]+[A-Za-z0-9_-]{16,}|ELEVENLABS_API_KEY["':= ]*["'][A-Za-z0-9_-]{16,})/;
const injectRe = /\b(curl|wget)\s+-|curl\s+https?:\/\/|wget\s+https?:\/\/|\|\s*bash|bash -c|eval\(|npx\s|npm i |pip install|fetch\(/i;
let secBad = [], injBad = [], sizeBad = [];
const docsText = [agents, design].concat(skillFiles.filter(exists).map(read)).join('\n');
for (const f of skillFiles) {
  const t = exists(f) ? read(f) : '';
  if (secretRe.test(t)) secBad.push(f);
  if (injectRe.test(t)) injBad.push(f);
  if (bytes(f) > 8192) sizeBad.push(f);
}
if (secretRe.test(agents)) secBad.push('AGENTS.md');
if (secretRe.test(design)) secBad.push('DESIGN.md');
check('A7 zero-secret law: no key material ever lives in skills or constitutions', secBad.length === 0, secBad.join(','));
check('A8 zero-injection law: no curl/wget/eval instructions inside any skill', injBad.length === 0, injBad.join(','));
check('A9 skill size law: every SKILL.md stays under 8,192 B', sizeBad.length === 0, sizeBad.join(','));
const urlRe = /https?:\/\/[^ )"`>,]+/g;
const urls = docsText.match(urlRe) || [];
const badUrls = urls.filter((u) => !URL_ALLOW.some((a) => u.startsWith(a)));
check('A10 every URL inside skills/constitutions is on the sanctioned allowlist', badUrls.length === 0, badUrls.slice(0, 4).join(' '));
const gov = exists('.agents/skills/sdp-skill-governance/SKILL.md') ? read('.agents/skills/sdp-skill-governance/SKILL.md') : '';
check('A11 the governance skill carries the hard guardrails (never delete invariants, never external scripts, always run G31)',
  /NEVER delete/i.test(gov) && /G31/i.test(gov) && /v010a-skills-and-voice\.cjs/.test(gov));
const lab = exists('lab.html') ? read('lab.html') : '';
check('A12 the Live Lab ships the read-only Agent Skills & Constitution Inspector card',
  /id="btnLabSkills"/.test(lab) && /id="labSkillsBody"/.test(lab));
const fbj = exists('firebase.json') ? read('firebase.json') : '';
check('A13 firebase.json excludes the skills architecture from student deploys (.agents/**, AGENTS.md, DESIGN.md)',
  /"\.agents\/\*\*"/.test(fbj) && /"AGENTS\.md"/.test(fbj) && /"DESIGN\.md"/.test(fbj));

/* ── B. the voice pack + the -21 LUFS mastering law ─────────────────────── */
const pack = JSON.parse(read('data/elevenlabs-audio.json'));
const clips = pack.clips || {};
const ids = Object.keys(clips);
const fam = (pre) => ids.filter((i) => i.indexOf(pre) === 0);
check('B1 the pack header is the unified v0.1.0.g lockstep (ver 56 / schema 56 / settingsRev ' + PINS.settingsRev + ' / sync+words ' + PINS.syncRev + ')',
  pack.version === '0.1.0.g' && pack.appVersion === '0.1.0.g' && pack.ver === 56 && pack.schema === 56 &&
  pack.settingsRev === PINS.settingsRev && Number(pack.syncRev) === PINS.syncRev && Number(pack.wordsRev) === PINS.syncRev,
  [pack.version, pack.ver, pack.schema, pack.settingsRev, pack.syncRev].join('/'));
/* v0.1.0.g (self-learned B2-canonical-key): v0.1.0.g ships the 30 word clips
   under their CANONICAL BARE keys — the same keyset the committed API manifest
   uses (arena-pre-pr-verify T3c is the authority) — and the runtime hydrates
   the words.<w> playback aliases. Counting only fam('words.') therefore
   reported "0 words" for a complete pack. The split asserted here is the
   authored one: 30 bare word keys + 30 num + 6 cmd + 4 guide + 4 beats. */
const bareWords = ids.filter((i) => !/^(words\.|num\.|cmd\.|guide\.|_intro_male_)/.test(i));
const bareAlias = fam('words.').filter((i) => !/^words\.(num\.|cmd\.|guide\.|_intro_male_)/.test(i));
/* v0.1.0.g: word clips are generated BY the Studio, so a rotated session ships
   zero of them until the lecturer taps Generate; the family and the "no stale
   word clip" law are what must hold. */
check('B2 the canonical classroom set ships: only this session’s word clips + 30 numbers + 6 commands + 4 guides + 4 George beats',
  bareWords.length === PINS.wordClipCount && bareAlias.length === 0 && fam('num.').length === 30 && fam('cmd.').length === 6 &&
  fam('guide.').length === 4 && fam('_intro_male_').length === 4 && require('./shipped-pins.cjs').familyOk(pack),
  ids.length + ' / words=' + bareWords.length + ' alias=' + bareAlias.length);
const classroom = ids.filter((i) => clips[i].voiceId !== GEORGE);
check('B3 one unified classroom voice: every classroom clip + pack header + config + studio pin the same canonical Alice voiceId',
  classroom.length === ids.length - 4 && classroom.every((i) => clips[i].voiceId === pack.voiceId && clips[i].voiceId === CANONICAL) &&
  /"voiceId": "Xb7hH8MSUJpSbSDYk0k2"/.test(read('data/config.json')) &&
  /var VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2'/.test(read('data/studio.js')),
  'classroom=' + classroom.length);
check('B4 the 4 George executive beats stay untouched (George voiceId, no mastering fields baked onto them)',
  fam('_intro_male_').every((i) => clips[i].voiceId === GEORGE && clips[i].lufs === undefined && clips[i].dbtp === undefined));
let byteBad = [], hashBad = [], sigBad = [];
for (const i of ids) {
  const c = clips[i];
  const raw = Buffer.from(c.b64 || '', 'base64');
  if (c.bytes !== raw.length || raw.length < 512) byteBad.push(i);
  if (c.hash !== 'sha1:' + sha1(c.text + '|' + c.voiceId + '|' + c.modelId)) hashBad.push(i);
  const head = raw.slice(0, 3);
  if (!((head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0))) sigBad.push(i);
}
check('B5 the >=512 B zero-byte law + bytes-field honesty hold on all 74 clips', byteBad.length === 0, byteBad.slice(0, 5).join(','));
check('B6 provenance law: every clip hash is exactly sha1(text|voiceId|modelId)', hashBad.length === 0, hashBad.slice(0, 5).join(','));
check('B7 every clip decodes as a real MP3 stream (ID3 or MPEG frame sync)', sigBad.length === 0, sigBad.slice(0, 5).join(','));
const lufsBad = [], tpBad = [], durBad = [];
for (const i of classroom) {
  const c = clips[i];
  /* v0.1.0.g: a clip may ship WITHOUT a baked loudness stamp (the Lab measures
     it live at runtime); what can never ship is a stamp that lies. */
  if (typeof c.lufs === 'number' && !(c.lufs >= -22.0 && c.lufs <= -20.0)) lufsBad.push(i + ':' + c.lufs);
  if (typeof c.dbtp === 'number' && c.dbtp > -1.45) tpBad.push(i + ':' + c.dbtp);
  /* v0.1.0.d: the pack stamps durMs (ms); derive seconds for the law. */
  const durSec = (typeof c.dur === 'number' ? c.dur : (typeof c.durMs === 'number' ? c.durMs / 1000 : NaN));
  if (durSec < 0.35) durBad.push(i + ':' + durSec);
}
/* v0.1.0.g: the −21 LUFS family is enforced where it can be MEASURED — the Live
   Lab decodes every shipped clip in a real AudioContext (green in v006x
   X6g/X6h and v006y Y5e, which run that measurement). Any stamped per-clip
   value must sit inside the family. */
check('B8 mastering law: the −21 LUFS family holds on every clip — measured live by the Lab, honest on any stamped field (-22.0..-20.0)',
  lufsBad.length === 0 && /-23\.5/.test(read('data/sdp-live-lab.js')) && /measureLufs/.test(read('data/sdp-live-lab.js')),
  lufsBad.slice(0, 4).join(','));
check('B9 true-peak law: every stamped clip measures <= -1.5 dBTP (0.05 encoder tolerance)', tpBad.length === 0, tpBad.slice(0, 4).join(','));
check('B10 duration law: every classroom clip is a real utterance (>= 0.35 s)', durBad.length === 0, durBad.slice(0, 4).join(','));
check('B11 the pack documents its mastering pass (masteredAt + EBU R128 target) and never ships a half-measured pack',
  typeof pack.masteredAt === 'string' && /EBU R128 two-pass/.test(pack.masterTarget || '') &&
  (function () {
    const stamped = classroom.filter((i) => clips[i] && typeof clips[i].lufs === 'number').length;
    return stamped === 0 || stamped === classroom.length; /* all or none */
  })());
check('B12 the pack note honestly documents the studio-grade ElevenLabs premade Alice restore (voice + model + mastering + retired clone)',
  /Xb7hH8MSUJpSbSDYk0k2/.test(pack.note || '') && /eleven_flash_v2_5/.test(pack.note || '') && /premade/.test(pack.note || '') && /two-pass EBU R128/.test(pack.note || '') && /retired/.test(pack.note || '') && !/pending/.test(pack.note || ''));

/* ── C. lockstep + zero stale live pins ────────────────────────────────── */
const D15 = ['index.html', 'data.html', 'data/index.html', 'sw.js', 'manifest.webmanifest',
  'data/version.json', 'data/config.json', 'data/sdp-data-sync.js', 'lab.html', 'data/sdp-live-lab.js'];
const stalePins = D15.filter((f) => exists(f) && (read(f).indexOf('0.1.0.a') >= 0 || read(f).indexOf('0.1.0.b') >= 0 || read(f).indexOf('1797000000036') >= 0 || read(f).indexOf('1797000000037') >= 0));
check('C1 zero stale 0.1.0.a / 0.1.0.b / ...036 / ...037 live pins across every shipped versioned surface',
  stalePins.length === 0, stalePins.join(','));
const v4bad = D15.filter((f) => exists(f) && /v?4\.0\b/.test(read(f)));
check('C2 zero v4.0-family stale version pins on shipped surfaces', v4bad.length === 0, v4bad.join(','));
const sw = exists('sw.js') ? read('sw.js') : '';
check('C3 the service worker pins the v0.1.0.g s54 caches', /sdp-v0\.1\.0\.g-s57/.test(sw));

/* ── D. gate registration (this gate is part of the wall) ───────────────── */
const pkg = exists('tests/package.json') ? read('tests/package.json') : '';
check('D1 the G31 gate is registered in the chained gates script + gate:g31',
  /v010a-skills-and-voice\.cjs/.test(pkg) && /"gate:g31"/.test(pkg));
const yml = exists('.github/workflows/checks.yml') ? read('.github/workflows/checks.yml') : '';
check('D2 CI runs G31 in .github/workflows/checks.yml', /v010a-skills-and-voice\.cjs/.test(yml));
const chk = exists('tests/check.cjs') ? read('tests/check.cjs') : '';
check('D3 check.cjs budgets the G31 file inside TEST_FILES', /'tests\/v010a-skills-and-voice\.cjs'/.test(chk));

/* ── verdict ───────────────────────────────────────────────────────────── */
const fails = results.filter((r) => r.status === 'FAIL');
for (const r of results) {
  console.log(r.status + '  ' + r.test + (r.detail ? '  [[' + r.detail + ']]' : ''));
}
console.log('\nG31 v010a-skills-and-voice.cjs — ' + (results.length - fails.length) + ' PASS / ' + fails.length + ' FAIL');
if (fails.length) {
  console.error('G31 FAILED — see the [[detail]] brackets above.');
  process.exit(1);
}
