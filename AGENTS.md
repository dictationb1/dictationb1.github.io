# AGENTS.md — Smart Dictation Player Engineering Constitution

> Release pin: **v0.1.0.g** (0.1.0.x series) · repo: `dictationb1/dictationb1.github.io`
> Read this file fully before touching any byte. It is the single authoritative
> constitution for every AI agent (Z.ai, Arena.ai, Codex, Claude Code, Gemini)
> and every human contributor working on this repository.

## 0. What this repository is

Smart Dictation Player is a **$0, 100% open-source, zero-backend** English
dictation cockpit for the CCBE Galle Branch B1 class, served **only** from
GitHub Pages:

- Live app: https://dictationb1.github.io/
- Live Lab: https://dictationb1.github.io/lab.html
- Data transparency page: https://dictationb1.github.io/data.html (byte-twin of `data/index.html`)

The classroom voice pack (74 clips), the 30 Session-15 words, the lecturer's
Studio, the Access Lock and the Telegram Command Center all live in plain
files under `data/`. There is no build step, no bundler, no server. Every
shipped byte is hand-audited by the gate wall in `tests/`.

## 1. The twelve laws (non-negotiable)

### L1 — Strict ES5 law
Every shipped `.js` file and every inline script in `index.html`,
`data.html` and `data/index.html` parses as **strict ES5** (`acorn.parse(…,
{ ecmaVersion: 5 })`). The ONE documented exception: `data/gas-source.txt`
parses as **Apps Script ES2017** (`ecmaVersion: 2017`). No arrow functions,
`let`/`const`, template literals, spread, or `class` in shipped code.

### L2 — Byte budgets and the ≥ 6 KB headroom law
Every shipped file has an owner and an explicit ceiling in the twin budget
tables (`BUDGET` in `tests/check.cjs` ≡ `BUDGETS` in `tests/audit-v42.cjs`
— two tables, ONE truth). Never raise a ceiling to fit a change; move the
ceiling **in lockstep with an intentional release** only. Every ceiling must
hold **≥ 6 KB of free space above the live bytes**. Nothing may ship outside
the budget table (W4: no unbudgeted files in `assets/` or `data/`). The whole
test suite stays under the G9.2e ceiling with ≥ +80 KB headroom above the
tracked suite bytes.

### L3 — Unified monotonic lockstep versioning
One release, one stamp, everywhere — **never partial, never regressing**:

| Surface | v0.1.0.e (previous main) | v0.1.0.g (current main) |
| --- | --- | --- |
| appVersion / version | 0.1.0.e | 0.1.0.g |
| ver / schema | 55 | 56 |
| settingsRev | 95 (shipped pin; a live owner publish had reached 97) | 108 |
| syncRev / wordsRev | 1797000000051 / 1797000000050 | 1797431321027 (one clock, both fields) |
| Service Worker | sdp-v0.1.0.e-s54 | sdp-v0.1.0.g-s57 |
| gas pin (pingReport) | v0.1.0.e | v0.1.0.g |
| Live Lab pill | painted from data/version.json | painted from data/version.json |

The D15 surfaces (`index.html`, `data.html` + twin, `data/sdp-data-sync.js`,
`sw.js`, `manifest.webmanifest`, `data/version.json`, `data/config.json`)
plus the voice-pack header, `data/session.json` header, `data/gas-source.txt`
`pingReport()` gas pin and every test-side asserted literal move in ONE
commit. The version series advances monotonically: 0.1.0.b → 0.1.0.d → 0.1.0.e → 0.1.0.g → ….

### L4 — CI-13 SHA-256 locks
Four preserved payloads are hash-locked in **one source plus two mirrors that
must agree** (v0.1.0.g — the literals used to be re-typed in ~20 files and the
tree shipped red because of it): `EXACT` (full hash, `tests/shipped-pins.cjs`,
re-stamped by reading the shipped bytes), `LOCKED` (8-hex prefix derived from
`EXACT`, `tests/audit-v42.cjs`) and `want{}` (8-hex prefix,
`.github/workflows/checks.yml`):
`data/session.json`, `data/gas-source.txt`, both
`assets/fonts/NotoSansSinhala-*.woff2`. `data/session.json` and
`data/gas-source.txt` are additionally **EXACT-byte pinned** (61916 /
66710 B at v0.1.0.g — the Session-19 rotation rewrote the word bank, and the
gas source kept its byte size through the same-length version swap). Any intentional change moves: the file, its byte pin,
all three SHA tables, and `SESSION_BYTES` on BOTH `/data` pages — one
lockstep commit.

### L5 — SESSION_BYTES twin-page parity
`data.html` and `data/index.html` are **byte identical** (verify with
`cmp`). `var SESSION_BYTES = <bytes of data/session.json>;` on both pages
always equals the real `data/session.json` size.

### L6 — Commit-First Gate Law
**`git add -A` FIRST**, then run G9 (`audit-v42.cjs`) and G13
(`arena-pre-pr-verify.cjs`). They read the git index (`git ls-files`), so an
unstaged file is a false-green or false-red.

### L7 — GitHub Pages ONLY
`https://dictationb1.github.io/` is the canonical host. Firebase Hosting is
a mirror that must stay manual: `.github/workflows/firebase-hosting.yml`
runs **only on `workflow_dispatch`** — never on push or PR. The dotfiles
`AGENTS.md`, `DESIGN.md` and `.agents/**` are excluded from Firebase deploys
(`firebase.json` ignore) and are **never** counted in student-app byte
budgets (G1/G9) — zero runtime overhead on student phones.

### L8 — Zero-secret law
No API keys, PINs, tokens or passwords ever enter Git, client JS, skills,
logs, zips or any committed file. Keys live in memory / environment
variables for the session that needs them only. The G1 secret scan and the
Studio vault (encrypted at rest, `SDP_ENC_V2`) are the only sanctioned key
channels. If a secret is found in a diff, the change is rejected and the
key rotated.

### L9 — Attribution invariants (verbatim, untranslatable)
```
CREDITS GOES TO Hansana
Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)
නිර්මාණය: Hansana · අදහස: Ayya01 (Lesandu) · භාරකාර කථිකාචාර්ය: Ms. Sumodya Sewmini
```
These exact strings (plus the config.json credits block wording) appear on
Home, About, the /data page, the Live Lab footer and the README, and are
asserted verbatim by the gates.

### L10 — Release-pack packaging law
Release packs are **flat root-overlay zips**: the archive's entries are the
repository paths themselves (index.html, data/…, tests/… at zip root).
**No nested wrapper folder, no `VERIFICATION-*/` folder, no `MANIFEST.txt`
inside the zip.** The exact SHA-256 of the zip is published in the
accompanying deployment prompt. A `.zip` is never committed to Git (G9.1z)
and never lands in the repo root.

### L11 — Curated skills law
Exactly **six** curated skills live in `.agents/skills/` (see §3). A skill
is 100% self-contained Markdown — zero external scripts, zero untrusted
URLs, zero secrets. Skill edits follow the `sdp-skill-governance` law and
**must pass `tests/v010a-skills-and-voice.cjs` (G31) before commit**.

### L12 — The 0-FAIL gate wall
A release ships only with **0 FAIL across every gate suite** (G1–G33 +
`v006z` + `v006v` + `v010b-clone-session15-studio-fix` (G32) + `v011a-studio-fix` (G33) — all 34 chained suites in `npm run gates`). A failing gate is never silenced, skipped or weakened to force
green. The only sanctioned repair of a gate itself is a documented,
reproduced gate defect (e.g. the LB4c week-counter time-bomb, fixed with a
dated audit note) — and the repair must keep the gate's protective intent.

## 2. Working in this repository

```bash
npm ci --prefix tests          # install gate dependencies (acorn, jsdom, playwright-core…)
npm run gates --prefix tests   # the full chained suite (halts at first failing suite)
node tests/check.cjs           # G1 alone; --allow-pending / --json flags exist
```

- CI (`.github/workflows/checks.yml`) runs the whole wall on Node 22,
  ubuntu-latest. Match that Node major locally when timing-sensitive gates
  behave differently.
- Gate output convention: each suite prints `Gx <file> — N PASS / M FAIL` and
  exits non-zero on any FAIL. A suite crash with no FAIL lines is still a
  red suite.
- Some gates probe LIVE services (the Apps Script `/exec` relay, Telegram
  webhook, ElevenLabs). A rotated or exhausted live key can redden a gate
  without any code defect — diagnose the `[detail]` bracket before patching.
- `docs/ARCHITECTURE_MAP.md` §H1 is the byte-budget contract;
  `docs/SYNC_AND_DATA_CONTRACT.md` §R-series is the data contract;
  `docs/CHANGELOG_LEDGER.md` is the release ledger (an entry per release).

## 3. The curated skills (`.agents/skills/`)

| Skill | Use it when |
| --- | --- |
| `sdp-bug-diagnosis` | any FAIL, crash, regression or misbehaviour — evidence-first, reproduce before patching |
| `sdp-frontend-design` | any UI/CSS/layout/visual change — daylight lock, mobile zero-overflow, EN\|SI symmetry |
| `sdp-audio-mastering` | any voice, clip, loudness or ElevenLabs work — IVC, EBU R128 −21 LUFS, SHA-1 provenance |
| `sdp-telegram-gas-ops` | any Apps Script / Telegram backend work — self-heal, dedupe, webhook law |
| `sdp-release-gates` | any release, bump, packaging or PR — lockstep checklist, CI-13, Commit-First |
| `sdp-skill-governance` | any edit to a skill or to this constitution — controlled self-evolution |

## 4. Change workflow (the short path)

1. Read the failing evidence; reproduce (real Chromium / jsdom / server
   harness — never guess).
2. Patch the smallest correct surface, ES5-clean, budget-clean.
3. `git add -A` (L6), then run the touched gates, then the full wall.
4. Update the lockstep surfaces + lock tables + ledger entry **in the same
   release**, never in a dangling half-state.
5. Zero secrets in the diff (L8). Attribution intact (L9). Flat zip only
   (L10). 0 FAIL or revert (L12).

---

CREDITS GOES TO Hansana
Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)
නිර්මාණය: Hansana · අදහස: Ayya01 (Lesandu) · භාරකාර කථිකාචාර්ය: Ms. Sumodya Sewmini
