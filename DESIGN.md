# DESIGN.md — Smart Dictation Player Visual Design System

> Release pin: **v0.1.0.c** · authority: `assets/css/sdp-ui.css`,
> `index.html`, `lab.html` (the tokens below are the LIVE values, not ideals)
> Companion to `AGENTS.md` (engineering constitution). Every visual change is
> governed by the `sdp-frontend-design` skill.

## 1. The daylight light lock (the #1 law)

The classroom app is a **daylight-first** UI. `index.html` ships
`<html lang="en" data-theme="light">`, `<meta name="darkreader-lock">`,
`<meta name="color-scheme" content="only light">` and
`theme-color #F8FAFC`. The manifest pins `theme_color` AND
`background_color` to `#F8FAFC` (gate G9.7c). Dark and board themes exist
as *optional* teacher modes; light is the default and the only theme ever
shown in release screenshots. Never add a media-query theme flip.

## 2. Color tokens (light theme `:root`, sdp-ui.css)

| Token | Value | Use |
| --- | --- | --- |
| `--bg-app` | `#F8FAFC` | page background |
| `--bg-sunken` | `#F1F5F9` | wells, table rows, lab page bg |
| `--bg-card` | `#FFFFFF` | every card |
| `--bg-elev` | `#EFF6FF` | elevated/selected surfaces |
| `--bg-interactive` | `#E2E8F0` | pressed/hover fills |
| `--glass-bg` | `rgba(248,250,252,0.80)` | header glass |
| `--text` | `#0F172A` | primary ink |
| `--text-muted` | `#475569` | secondary ink |
| `--border` / `--line` | `#CBD5E1` / `#E2E8F0` | strokes |
| `--accent` | `#2563EB` | primary action |
| `--accent-2` | `#4F46E5` | gradient partner |
| `--ok` | `#059669` | pass/success |
| `--warn` | `#D97706` | caution (lab uses `#B45309`) |
| `--danger` | `#E11D48` | destructive |
| `--cue-bg` | `#F59E0B` | STEP 1 amber callout |
| `--grad-primary` | `linear-gradient(135deg,#2563EB 0%,#4F46E5 100%)` | primary fills |
| `--grad-go` | `linear-gradient(135deg,#059669 0%,#2563EB 100%)` | go/run buttons |

Brand mark: SVG gradient `#1D4ED8 → #06B6D4`, white swan, accent `#A5F3FC`.

## 3. The Morphe glass header

`#appHeader` is `position:sticky; top:0; z-index:50;
min-height:var(--header-h)` — **54px** — with
`background:var(--glass-bg)` and `-webkit-backdrop-filter:blur(12px);
backdrop-filter:blur(12px)` — the locked **12px Morphe glass blur**
(gate G5.2a). The header stays a **single 54–64px row** (G5.1a); the board
theme disables the blur. The pre-paint guard `#sdpCloak` (≤ 400 B, gate
G9.3d) paints `background:#F8FAFC; color:#0F172A` before the sheet loads —
budget Android on 2G must never flash stacked screens.

## 4. Tactile controls — 54px law

- `--btn-h: 54px` — every `.btn` is `min-height:54px` with a physical
  `translateY(2px)` press collapse (the D8 tactile press).
- `--tap: 48px` — minimum touch target for secondary controls.
- `.hbtn` round 44px header pills; the EN\|SI language toggle is an `.hbtn`
  with `.lang-on | .lang-sep | .lang-off` (accent-colored active side).
- Orbital remote (the cockpit ring remote): `.orb-btn 54×54`,
  `.orb-main 68×68` with `--grad-primary` and layered shadows
  (`0 4px 0 rgba(29,78,216,.45), 0 14px 30px rgba(37,99,235,.35)`);
  the `.orbital` grid is `58px 1fr 58px`, areas
  `"west center east" / "south south south"`, max-width 420px ≥720px,
  radius `12px 12px 30px 30px` (the A2 remote-silhouette law: the remote
  reads as hardware, not a menu).
- `--radius: 16px`, `--radius-sm: 12px`.

## 5. Mobile zero-overflow law (375×812 and 390×844)

The two canonical classroom devices are **375×812** and **390×844**; CI
gates shoot both (plus 360×800 and 1280×800 desktop). Law:

- viewport: `width=device-width, initial-scale=1, viewport-fit=cover,
  interactive-widget=resizes-content` — no user-scalable=no.
- Breakpoints: `max-width:379px` (small phones), `min-width:720px`
  (desktop: rail 232px, ring 176px, orbital 64/80px),
  `max-width:640px` (lab page density).
- **Zero horizontal overflow** at both canonical viewports; zero element
  overlap; every screen clears the sticky header via
  `scroll-margin-top: calc(var(--header-h) + 14px)` and
  `global.scrollTo(0,0)` on tab switch (C5f).
- Tab bar height 60px; content padding keeps 12px safe gutters.
- Never introduce fixed pixel widths > 360px on mobile components; tables
  scroll inside `.tablewrap` (never the page).

## 6. Bilingual EN | SI typography

- English: `--font-ui: 'Segoe UI', system-ui, -apple-system,
  'Noto Sans Sinhala', sans-serif`.
- Sinhala: `--font-si: 'Noto Sans Sinhala', 'Segoe UI', system-ui,
  sans-serif` at **line-height 1.72** (runtime style tag, never a static
  `<link>`).
- The wOF2 fonts are the pinned, hash-locked payloads
  `assets/fonts/NotoSansSinhala-Regular.woff2` (48,520 B) and
  `NotoSansSinhala-Bold.woff2` (48,748 B) — never re-generate or re-compress
  them; both magic-headers are gate-checked.
- Every visible string exists in EN and SI variants (the `t(en, si)`
  pattern); bilingual symmetry is gate-checked. A new UI string without its
  SI twin is a defect. UI copy tone: warm, classroom-clear, honest.
- Mono (hashes, URLs, raw JSON): `ui-monospace, 'Cascadia Mono', Consolas,
  'Liberation Mono', monospace`.

## 7. The cockpit orbital ring (player heart)

- `.ring` **152×152px** (176px ≥720px, 132px when reveal card open),
  `.ring-track` stroke `var(--border)` width **7**, `fill:none!important`;
  `#beatBar` fills with `var(--accent)`; `#beatSeconds` 34px (42px ≥720px).
- Paused state: amber halo `#ringWrap::after` —
  `border:3px solid rgba(245,158,11,.75)` +
  `box-shadow: 0 0 0 6px rgba(245,158,11,.16), 0 0 34px 10px
  rgba(245,158,11,.38)` with `sdpPausedGlow 2.4s` — pause is always amber.
- Phase pills: `.beat-phase-pill[data-phase='writing']` →
  `color:#065F46; background:rgba(5,150,105,0.12)`; cue chip `.cue` →
  `#F59E0B` amber. Word pills: `.done` (muted/struck), `.current`
  (accent), `.todo` (bordered).
- `.cockpit` padding 18px radius 16px; `.reveal-word-card` radius
  `26px 26px 12px 12px`.

## 8. Zero-overlap accessibility rules

- One sticky header row only — nothing may cover it or duplicate it.
- Every interactive target ≥ 48px in its smallest dimension.
- Text contrast on light tokens: ink `#0F172A` on `#FFFFFF`/`#F8FAFC`
  only; muted `#475569` for secondary, never `#94A3B8`-class grays for body
  copy.
- Focus/active states are visible (border + color change), never
  outline:none without replacement.
- Modals lock scroll and trap focus until dismissed; the Dictation Mode
  lock overlay is always bilingual (EN + සිංහල) with two clearly-labelled
  actions.
- Motion is short (≤ 300ms transitions, one 2.4s ambient glow) — no
  looping carousels, no parallax, no autoplaying video.

## 9. Live Lab page dialect (lab.html)

The Lab is denser instrumentation, not the student app: own sheet with
`--ink:#0F172A; --mut:#64748B; --bg:#F1F5F9; --card:#FFFFFF;
--line:#E2E8F0; --ok:#059669; --warn:#B45309; --bad:#DC2626;
--acc:#0EA5E9`; header gradient `linear-gradient(135deg,#0C4A6E,#075985)`
with `#E0F2FE` text; `.st` station chips `#E0F2FE` on `#075985`;
`.lab-btn--go` gradient `linear-gradient(135deg,#10B981,#059669 45%,
#4F46E5)`; verdict cards use `data-state` left-border color law
(ok/warn/fail); `@media (max-width:640px)` reduces padding and table
min-width to 560px. It stays **only light** like the app.

---

Release pin: v0.1.0.c · authority files: `assets/css/sdp-ui.css`,
`index.html`, `lab.html`, `manifest.webmanifest`.
CREDITS GOES TO Hansana · Lecturer in Charge: Ms. Sumodya Sewmini ·
Creator: Hansana · Concept: Ayya01 (Lesandu)
