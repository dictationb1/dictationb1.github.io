# SDP · Bug Diagnosis Playbook

*Skill: diagnose a red gate or a dead control to its ROOT cause, fix it once,
and leave a gate that fails if it ever comes back. Never weaken, skip or
"work around" a check.*

Contract: `docs/ARCHITECTURE_MAP.md` §H1 (byte budgets) · `docs/SYNC_AND_DATA_CONTRACT.md`
§W5 (a character is billed only outside a human click) · `docs/CHANGELOG_LEDGER.md`
§Release ledger.

---

## 0. Fail fast, then reproduce

1. Run the gate in isolation: `node tests/<gate>.cjs`. Record the exact FAIL
   name and detail — the detail string is the fingerprint of the defect.
2. Reproduce it in the REAL app before touching code. A gate can be wrong; the
   app can be wrong. You must know which one you are fixing.
3. Check whether the failure predates your change: `git stash` → run the gate
   on the pristine tree → `git stash pop`. A failure that was already red on
   `main` is a DIFFERENT job from a regression you just introduced.

## 1. Classify the failure

| Class | Symptom | Root cause to look for |
|---|---|---|
| **Budget drift** | two gates disagree about one number | the same table copied into two files |
| **Time-dependent** | the gate goes red every N days | a frozen artefact compared against a moving value (wall clock) |
| **Index vs disk** | the gate is red although the file is gone | the gate reads `git ls-files` — the INDEX, not the working tree |
| **Layout** | `scrollWidth > innerWidth` on a phone | CSS grid/flex item default `min-width:auto`; a wide table without its own scroller |
| **Dead control** | a button does nothing | the click handler is bound to a re-rendered node, or a dialog sits on top of it |
| **Dead timer** | a countdown never reaches its deadline | the countdown decrements per TICK, so a busy event loop stretches it past its own promise |
| **Frozen clock** | a simulated backend behaves impossibly | the harness advanced a MOCKED clock with the REAL wall clock, crossing a date-scoped cache key |

## 2. The three rules that decide the fix

**Rule 1 — fix the ROOT, not the symptom.** Re-pinning a value to make a gate
green is a lie with a deadline: it breaks again the moment the world moves.
Find the value that CHANGED and make both sides read the same source of truth.

**Rule 2 — one source of truth per fact.** If two files hold the same fact
(live version, byte ceiling, session number), one of them will drift. Either
read it from the single owner at runtime, or add a check that compares them
and fails the build when they diverge.

**Rule 3 — never weaken a check to pass.** If the check was right and the DATA
was wrong, fix the data. If the check itself encoded a broken comparison
(a frozen artefact vs a moving value), rewrite the comparison AND state the
new law in a check that is at least as strong as the old one.

## 3. Verify in the real app

- Serve the real tree over HTTP (`tests/static-server.cjs`), never `file://`:
  service workers, `fetch()` and `visualViewport` behave differently.
- Drive REAL headless Chromium (`playwright-core` + `@sparticuz/chromium`).
- Prove the runtime effect, not just the source pattern. A source-pattern gate
  missed the whole briefing-week defect; only a live `clipUrl` assertion caught
  that the student was silently hearing the robotic device voice.
- Sweep EVERY visible control: hit-test it with `document.elementFromPoint()`,
  click it, then assert it did not stay `disabled` or `data-busy`.
- Re-query the DOM before every hit-test. The Studio re-mounts itself after a
  click, so a cached element list points at detached nodes and every hit test
  then lands on the page header — a false "obstructed" reading.

## 4. Lock the fix in place

1. A **static** check pins the law in the source (cheap, always runs).
2. A **live** check proves the runtime behaviour in Chromium (catches what a
   source pattern cannot see).
3. Both name the bug in the check title so the next reader knows the history.
4. Update `docs/CHANGELOG_LEDGER.md` with: the root cause, the fix, the new
   gate, and the user-visible effect.

## 5. Lesson log (kept here so the next release starts ahead)

- **Budget drift** — G1 and G9 each held their own copy of the five docs
  ceilings and drifted apart, so a release passed G1 and failed G9. Fix: one
  ceiling each, plus **G9.2c2**, which parses G1's table and fails the build
  when the two disagree.
- **Time-dependent comparison** — a pre-baked recording's text was compared
  with a wall-clock week. Every week flip turned the app's zero cut-off law
  against the committed clip (students heard the device voice) and turned the
  gate red on a seven-day schedule. Fix: the recording's OWN `weekStamp` is
  the single source of truth for the rendered week; the live counter keeps
  driving the Studio's re-bake. The freshness loop must stay untouched.
- **Index vs disk** — `git rm` then `git stash`/`pop` leaves the deletion
  unstaged, so `git ls-files` still lists the file and G9.1z2 stays red.
  Fix: `git rm --cached` (or `git add -A`) and re-run the gate.
- **Layout** — a CSS grid's items default to `min-width:auto`, so one wide
  table stretched every card past the viewport. Fix: `minmax(0,1fr)` on the
  grid + `min-width:0` on the items + `overflow-x:auto` on the table wrapper.
- **Dead timer (the security countdown)** — a 10-second auto-lock decremented a
  counter once per `setInterval` tick, so every delayed tick stretched the
  promise the banner had already made to the lecturer; and `scroll`/`input`/
  `change` were bound to the same handler as the deliberate gestures, so a
  background repaint restarted the visible countdown and the lock never
  happened. Fix: stamp a WALL-CLOCK DEADLINE once and derive the remaining
  seconds from the clock, and split the handlers — deliberate gestures
  postpone a visible countdown, incidental signals may only re-arm the idle
  clock. A security timer that can be restarted by a repaint is not a timer.
- **Frozen clock** — a simulated Apps Script runtime had a mocked clock frozen
  at a fixed date, but the scenario advanced it with the REAL `Date.now()`.
  The simulated date jumped weeks forward, across the day-scoped key of a
  cache, and the backend "correctly" took a brand-new branch. Fix: advance
  the runtime's OWN clock (`rt.getNow() + n`), exactly as the neighbouring
  scenarios do, and keep the assertion unchanged.
- **Stale-pin scanners read comments too** — a release-string scanner cannot
  tell a live version pin from a historical note in a comment, so never spell
  an old release version literally inside a test file; say it in words.
- **An invalid workflow file fails with NO jobs** — a red, job-less Actions
  run and a workflow that shows its PATH instead of its name mean GitHub
  rejected the FILE, not the step. The usual cause: the `secrets` context is
  not available inside an `if:` conditional — lift the secret into a job-level
  `env:` and test `env.FLAG == 'true'`.
- **The Pages deploy must not race its own upload** — `deploy-pages` looks the
  artifact up through an eventually-consistent API, so upload+deploy in one
  job can fail with *"No artifacts named 'github-pages'"* even though the
  artifact exists. Split them into two jobs (`needs: build`); a job boundary
  is the only guaranteed sync point.
- **A gate that reads the LIVE internet is not a gate** — a browser gate must
  intercept the network and let only the local origin through, or it will
  pass on an offline laptop and fail on a networked runner (a provider probe
  answers 401 on one and WARN on the other). Every browser gate here does it.
- **A CI log you cannot read is not a diagnosis** — publish the failing
  transcript somewhere readable (a PR comment), not only in the job log.

*Every gate this playbook adds must be cited by its contract line, stay
strict ES5, respect every byte budget and never reference a billing endpoint.*
