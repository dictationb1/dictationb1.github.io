---
name: sdp-release-gates
description: The release and gate-wall discipline for Smart Dictation Player — the monotonic lockstep bump checklist (0.1.0.x series), CI-13 SHA-256 lock movement, the Commit-First git add -A law, the 0-FAIL wall and flat root-overlay zip packaging.
sdp-release: 0.1.0.c
---

# sdp-release-gates — Lockstep, Locks and the 0-FAIL Wall

Every release, version bump, lock movement, packaging or PR in this
repository follows this skill. A release is ONE commit that moves every
versioned surface, every lock table and the ledger together — never a
dangling half-state.

## 1. The lockstep bump checklist (0.1.0.x series)

For v0.1.0.a (and every successor letter), all of these move TOGETHER:

| Surface | v0.1.0.a value |
| --- | --- |
| appVersion / version (D15 surfaces) | `0.1.0.a` |
| ver / schema | `51` |
| settingsRev | `87` |
| syncRev / wordsRev | `1797000000036` |
| Service Worker cache | `sdp-v0.1.0.a-s50` (SW_VERSION + SHELL_CACHE + SW_RELEASE) |
| gas pin (`pingReport()`) | `v0.1.0.a` |
| data/version.json buildDate | release date |
| Live Lab pill / Station 7/8 headings | painted from version.json — zero independent pins |
| voice-pack header | all the above + the cloned voice_id |
| tests: check.cjs D15 + BUDGET comments, audit-v42 G9.6f/G9.7 pins, every verification suite's asserted literals | `0.1.0.a` / `51` / `87` / `…036` / `s50` |

Plus per-release: the ledger entry in `docs/CHANGELOG_LEDGER.md`, the
byte ceilings moved in **both** budget tables (L2), and **zero** stale
previous-release pins left live (the C0f-style zero-stale-pin law — grep
proofs in the gates).

## 2. The CI-13 lock movement law

`data/session.json` and `data/gas-source.txt` (and the two fonts when
touched by a release) are locked in THREE tables that must agree:

1. `PRESERVED_SHA` — full 64-hex SHA-256 in `tests/check.cjs`,
2. `LOCKED` — 8-hex prefixes in `tests/audit-v42.cjs`,
3. `want{}` — 8-hex prefixes in `.github/workflows/checks.yml`.

Plus: EXACT byte pins in both budget tables, and `SESSION_BYTES = <real
session.json bytes>` on BOTH `/data` pages (L5). One intentional payload
change = one lockstep commit moving all of them + the version pins inside
those payloads' headers. After moving, verify:
`sha256sum data/session.json` matches the new pins everywhere.

## 3. Commit-First Gate Law (L6) and the wall

1. `git add -A` **BEFORE** running G9 (`audit-v42.cjs`) and G13
   (`arena-pre-pr-verify.cjs`) — they read `git ls-files`, so unstaged
   bytes are invisible to them.
2. Run the wall per-suite (a failing suite must not hide the suites after
   it — `npm run gates` halts at first red):
   `node tests/<suite>.cjs` for each, or the scripted loop.
3. **0 FAIL is the release bar** (L12). A red gate is fixed or the change
   is reverted — never silenced, skipped, or have its assertion deleted.
4. The one sanctioned gate repair class: a **verified, reproduced gate
   defect** (time-bomb week math, environment assumption), repaired with a
   dated audit note that preserves the gate's protective intent
   (precedent: LB4c, fixed 2026-11-29).

## 4. Flat root-overlay packaging law (L10)

The release pack (e.g. `sdp_v0.1.0.a_skills_and_cloned_voice_release_pack.zip`):

1. **Flat root-overlay**: zip entries ARE repository paths
   (`index.html`, `data/…`, `tests/…`) — NO nested wrapper folder.
2. NO `VERIFICATION-*/` folder, NO `MANIFEST.txt` inside the zip.
3. The zip never enters the repo (G9.1z bans zips in root AND in git);
   it is built OUTSIDE the repo tree and delivered alongside its exact
   SHA-256 in the deployment prompt.
4. The deployment prompt (ARENA master prompt) carries: the exact zip
   SHA-256, `unzip -o` overlay semantics, `npm ci --prefix tests`,
   `git add -A` BEFORE G9/G13, the full gate chain, commit + push on the
   session branch, merge to main only at 100% GREEN.

## 5. Release procedure

## 6. The Session word-list lockstep — the exact 5 files (v0.1.0.b)

An intentional `data/session.json` change (new session words) moves ALL
of these in ONE commit, or CI-13 reddens the release:
1. `.github/workflows/checks.yml` — the `want{}` 8-hex session prefix.
2. `tests/check.cjs` — `PRESERVED_SHA` full hash + the EXACT byte pin in
   `BUDGET` + the session-structure assertions (word count, archive).
3. `tests/audit-v42.cjs` — the `LOCKED` 8-hex prefix + the 30-word check.
4. `data.html` AND `data/index.html` — `var SESSION_BYTES = <exact new
   bytes>;` on both (they must stay byte-identical twins).
5. `tests/v010a-skills-and-voice.cjs` — the clip-count expectations
   (30 words + 30 numbers + 6 commands + 4 guides + 4 George = 74).

The full chained gate wall (33 suites, halts at first red):
`npm run gates --prefix tests` after `git add -A` (L6 Commit-First).
G32 (`tests/v010b-clone-session15-studio-fix.cjs`) closes the wall.

1. Freeze the feature set; run the full wall on clean main; record the
   baseline (pre-existing reds get dated audit notes and fixes, never
   silence).
2. Apply the lockstep bump checklist (§1) in one change set.
3. Move the CI-13 locks for any intentionally-changed preserved payload
   (§2).
4. `git add -A` → full wall → 0 FAIL.
5. Ledger entry (before/after byte table, budget ceilings, hash movements,
   the honest LUFS table for any audio release, the Sinhala pilot verdict
   when voices moved).
6. Build the flat zip OUTSIDE the repo; publish its exact SHA-256 with the
   deployment prompt.
7. In an Arena session: unzip -o, gates, commit+push session branch, PR,
   merge only on green Actions.

## 6. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "The app is fine, only a test broke" | The wall IS the release contract. 0 FAIL or revert. |
| "I'll bump versions in a follow-up PR" | Half-lockstep states are the classic broken release. One commit. |
| "The zip can include a manifest for safety" | L10 forbids

### The v0.1.0.b lockstep precedent (Session 15)
session.json: 61,513 B exact, sha256 f5a77768…; gas-source.txt kept its
66,159 B through a same-length gas-pin swap (v0.1.0.a -> v0.1.0.b), so
only its hash tables moved. MANIFEST.txt and wrapper folders — the SHA-256 in the prompt is the manifest. |
| "G9 passed before I staged" | Unstaged bytes were invisible. Re-run after `git add -A` (L6). |
| "Headroom is 5.9 KB, close enough" | The law is ≥ 6 KB (L2). Move the ceiling with the release or slim the change. |

---
Release pin: v0.1.0.c · authority: AGENTS.md L2–L6, L10, L12 · gates:
G1, G9, G13, G31 + the whole wall.
