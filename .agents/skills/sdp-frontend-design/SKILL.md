---
name: sdp-frontend-design
description: Mobile-first daylight UI/CSS polish for Smart Dictation Player — enforce the light lock, the 54px tactile law, 375x812 / 390x844 zero-overflow and bilingual EN/SI symmetry on every visual change, using the exact tokens in DESIGN.md.
sdp-release: 0.1.0.c
---

# sdp-frontend-design — Daylight Mobile-First UI Discipline

Every visual, CSS, layout, copy or accessibility change in this repository
follows this skill. The design system of record is **`DESIGN.md`** (root) —
real live tokens extracted from `assets/css/sdp-ui.css`, `index.html` and
`lab.html`, not aspirations.

## 1. When this skill is mandatory

- Any edit to `assets/css/sdp-ui.css`, `index.html`, `data/sdp-ui-views.js`,
  `lab.html`, `manifest.webmanifest` or any view-painting module.
- Any new card, button, modal, badge, pill, table or screen.
- Any EN copy change (its SI twin must land in the same commit).
- Any release-screenshot or blueprint capture.

## 2. The six visual laws

1. **Daylight light lock.** Light (`--bg-app #F8FAFC`, ink `#0F172A`) is
   the classroom default; `data-theme="light"`, `color-scheme: only light`,
   `theme-color #F8FAFC`, `darkreader-lock` meta all stay. Dark/board are
   optional teacher modes, never the default, never the screenshot.
2. **Morphe glass header.** One sticky 54px header, `rgba(248,250,252,0.80)`
   glass + **blur(12px)** exactly (G5.2a), single row (G5.1a). Never add a
   second sticky bar or let content slide under text.
3. **54px tactile buttons.** `.btn` min-height 54px with the `translateY(2px)`
   press; orbital remote `.orb-btn` 54×54 / `.orb-main` 68×68 with the
   layered shadow stack. Touch targets never below 48px.
4. **Mobile zero-overflow at 375×812 and 390×844.** Both canonical
   viewports must show: zero horizontal scroll, zero element overlap, zero
   clipped text. Verify in real Chromium (`tests/browser.cjs`,
   `tests/shot-*.cjs` capture 390×844, 360×800, 1280×800). Fixed widths
   > 360px on mobile components are forbidden; wide tables scroll inside
   `.tablewrap`, never the page.
5. **Bilingual EN | SI symmetry.** Every user-visible string exists as an
   EN and an SI variant (`t(en, si)`). Sinhala renders in
   `'Noto Sans Sinhala'` at line-height 1.72 via the runtime style tag —
   the two wOF2 font payloads are hash-locked, never re-generate them. A
   string landing without its twin is a release blocker.
6. **Honest state colors.** ok `#059669`, warn `#B45309/#D97706`, fail
   `#DC2626/#E11D48`, accent `#2563EB`, cue amber `#F59E0B`; verdict
   cards use the `data-state` left-border law. Never repurpose green for
   a warning or amber for a success.

## 3. Procedure for any visual change

1. Read `DESIGN.md` §1–§9 and locate the exact token/component. If a NEW
   visual need is genuinely missing from the system, extend the token in
   `sdp-ui.css` `:root` — never hardcode a one-off hex in a module.
2. Write the CSS as class toggles + custom properties (the repo's ES5
   Morphe pattern: no inline handlers, no runtime `insertRule` — G9.3g).
3. Check the two canonical viewports AND ≥720px desktop for overflow and
   overlap before calling it done.
4. Confirm the change keeps every string bilingual (grep the new key in
   the `t()` tables).
5. Budget check: the touched files must stay under their ceilings with
   ≥ 6 KB headroom (L2) — `node tests/check.cjs` prints every budget line.
6. Re-run G3 (jsdom DOM law), G5 (real Chromium layout/a11y), and the
   relevant feature gate; then the full wall per L6/L12.

## 4. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "It fits on my 1440p screen" | The classroom is 375×812 / 390×844. Prove it there or it is broken. |
| "Sinhala can come later" | Bilingual symmetry ships with the change, or the change waits. |
| "One hardcoded hex is fine here" | It metastasizes. Tokens only. |
| "I'll just hide it with display:none" | W8 law: retired UI must be deleted, not hidden. |
| "A new sticky bar helps usability" | One 54px header row. It never helps. |

## 5. Red flags (stop immediately)

- Any `@media (prefers-color-scheme: dark)` auto-flip (breaks the light
  lock).
- Any element with a fixed width > 360px visible on a mobile viewport.
- Any English-only user-facing string, any placeholder text, any `TODO`
  left in shipped bytes.
- Any new font file or CDN font link (the two pinned wOF2 payloads are the
  complete Sinhala system).
- Any change that removes or restyles the attribution block (L9 verbatim).

---
Release pin: v0.1.0.c · authority: DESIGN.md · gate: G31 validates this
file; G5/G21/G22 enforce the visual laws in real Chromium.
