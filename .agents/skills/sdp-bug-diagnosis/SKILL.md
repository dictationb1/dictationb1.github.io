---
name: sdp-bug-diagnosis
description: Evidence-first forensic root-cause debugging for Smart Dictation Player — reproduce every FAIL in a real Chromium/jsdom/server harness before patching, prove the root cause, then fix the smallest correct surface.
sdp-release: 0.1.0.c
---

# sdp-bug-diagnosis — Evidence-First Forensic Debugging

Any FAIL, crash, regression, misbehaviour or live-site oddity in
`dictationb1/dictationb1.github.io` is debugged with this skill. The core
law: **never guess, never patch blind, never "try something"**. Evidence
first, root cause proven, then the smallest correct fix.

## 1. When this skill is mandatory

- Any gate suite prints `FAIL` (or crashes with no FAIL lines — still red).
- Any live-page misbehaviour reported by the lecturer or a student.
- Any diff between GitHub Pages CDN and Raw main (Station 5 shows this).
- Any suspected defect in a preserved payload (session.json, gas-source).

## 2. Hard laws

1. **Reproduce before patching.** Reproduce the failure in a real harness
   before writing one fix byte. Harnesses that exist for this exact purpose:
   `node tests/check.cjs` (static G1), `node tests/phase1.cjs` (jsdom G3),
   `node tests/server.cjs` (Apps Script VM G4), `node tests/browser.cjs`
   (real Chromium G5), `node tests/e2e.cjs` (student journey G7),
   `node tests/live-lab.cjs` (offline/dead-API resilience G8).
2. **Never trust a passing run you cannot explain.** A green suite after a
   red one demands a stated root cause, not relief.
3. **Read the `[detail]` bracket.** Every FAIL line ends with the evidence
   the gate itself captured. That is the first forensic artifact.
4. **Suspect the environment before the code, and prove which.** Same
   suite, different result = environment delta (Node major! CI is Node 22;
   Chromium sandbox flags; live-key rotation; network). Prove it with the
   same suite in the two environments before blaming code.
5. **Time is a real dimension.** Several checks recompute "current week"
   from `PROJECT_START_ISO = '2026-10-22'` (data/sdp-ui-views.js) or
   otherwise depend on Date.now(). A gate that was green at release and red
   a week later is a **time-bomb gate** — verify by computing the date
   math, then repair the gate's law, never the classroom payload.
   Verified precedent: LB4c (beat-1 `{W}` week pin, 2026-11-26 rollover).
6. **Live services fail honestly.** Gates that probe the Apps Script
   `/exec` relay, the Telegram webhook or ElevenLabs can redden from a
   rotated key or spent quota with zero code defect. The `[detail]` says
   so (e.g. `HTTP 401`). Fix = owner re-keys or gate-waits; never fake the
   network answer.
7. **Preserved payloads are evidence, not suspects.** `data/session.json`
   and `data/gas-source.txt` are hash-locked classroom payloads (CI-13).
   Their mismatch with a lock table means the LOCK TABLES or the pinned
   byte sizes moved without lockstep — check the three lock tables first.

## 3. Procedure (forensic protocol)

1. **Freeze the scene.** `git status`, `git log --oneline -5`,
   `git stash list`. Note the exact commit and any local dirt.
2. **Re-read the failing check's source** in the test file. Understand what
   it asserts and how it computes its expectation (this is where
   time-bombs and environment assumptions hide).
3. **Reproduce.** Run the single suite: `node tests/<suite>.cjs`. If it
   needs the browser/GAS/keys, confirm those prerequisites are present
   before concluding anything.
4. **Minimize the delta.** `git stash` (or worktree) → run the suite on
   clean main → compare. Red on clean main = pre-existing (baseline it,
   report it, then fix with a dated audit note).
5. **Prove the root cause** with a tiny reproduction script or an
   instrumented run (add temporary logging OUTSIDE the repo, or read the
   existing trace output). State the causal chain in one sentence.
6. **Fix the smallest correct surface.** Prefer repo-harness fixes over
   shipped-byte fixes; prefer one line over ten; never "fix" by weakening
   a gate's protective intent.
7. **Re-run the touched suite, then the full wall** (`npm run gates
   --prefix tests` after `git add -A` — L6 Commit-First).
8. **Write the finding** into the release ledger entry (docs/
   CHANGELOG_LEDGER.md) and, if it reveals a missing engineering rule, a
   governance proposal (see `sdp-skill-governance`).

## 4. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "It's flaky, re-run it" | A flaky gate is an unreproduced bug in the gate or harness. Root-cause it. |
| "Green on my machine" | The gate wall runs on Node 22 ubuntu CI. Reproduce THERE (or match env) before ship. |
| "I'll fix the test later" | L12: 0 FAIL ships. A weakened or skipped gate is a red release in disguise. |
| "It worked before my change" | Then your change exposed it — prove independence with the stash run, then still root-cause it. |
| "Probably the network" | Prove it: the `[detail]` shows status/latency. Read it before assuming. |

## 5. Red flags (stop immediately)

## 6. Verified precedents — the frozen Studio / Live Lab class (v0.1.0.b)

**BUG-K1 — the half-cached service worker shell (reproduced 2026-11-29).**
A sw.js install handler that swallowed every precache failure, then
skipWaiting()d and deleted the previous complete cache, could leave a
weak-mobile-data user with index.html cached but data/studio.js MISSING:
the app booted, the Studio module never loaded, and every Lecturer Studio
/ Live Lab button was dead. Fix: an ATOMIC shell install (any failed SHELL
precache fails the whole install, so the previous complete worker keeps
serving; registration retries on every boot). Law: **a release may never
take over from a cache it has not fully written.**
**BUG-K2 — the 750 px unlocked Studio on a 390 px phone.** Flex children
of studio chip rows keep min-width:auto, so 636 px status pills stretched
#studioBody to 738 px and pushed every button off its tap target.
Fix: studio chip-row children get min-width:0, pills ellipsize, labels wrap.

### The frozen-buttons forensic checklist (run in this order, never guess)
1. Boot the REAL app over local HTTP in headless Chromium; collect
   pageerror + console.error + unhandled rejections through unlock.
2. `document.elementFromPoint(cx, cy)` at every visible button center —
   name the intercepting element (a stuck guide overlay beats a dead
   handler every time).
3. Measure `document.documentElement.scrollWidth` vs `clientWidth` in the
   UNLOCKED Studio at 375x812 and 390x844 — the layout gates only ever
   shot the LOCKED state, so overflow hides there.
4. Try Playwright's real click: a timeout on a stable, in-viewport,
   enabled button means a cover or an unsatisfiable actionability element,
   not a broken listener.
5. Audit the service-worker cache lifecycle for swallowed precache errors
   and half-cache takeovers (the mixed-version skew: old studio.js + new
   index.html = dead DOM ids = every button frozen).

- Any patch that changes `data/session.json` or `data/gas-source.txt`
  content without moving ALL CI-13 lock tables + EXACT pins + SESSION_BYTES.
- Any patch that edits a preserved font or re-generates audio to "make a
  hash match".
- Any `--allow-pending` run used as a release verdict.
- Any change to a gate that deletes an assertion instead of repairing its
  date/env law (L12).

---
Release pin: v0.1.0.c · authority: AGENTS.md L1–L12 · gate: G31 validates
this file (YAML, zero secrets, zero external scripts, size cap).
