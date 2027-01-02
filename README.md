# Smart Dictation Player

> **Current release: v0.1.0.g** (Session 19 — Shopping; Clothes & Accessories, 10 Dec 2026, 30 words · the classroom rotates: 30 curated Cambridge-B1 records in the owner's order with RP IPA, POS, full English meaning, Sinhala script, an example that contains the word and a UK recording on every word · the **silent classroom** is root-caused: under the locked unified voice a word with no Alice clip ended on `silent_locked` and a tap on Play heard NOTHING — the ladder now falls back to the real-human British dictionary recording before it can go silent, and the Studio coverage pill counts what can actually PLAY and discloses the clip/dictionary split · the Feedback launcher stopped swallowing taps (a 313x40 px fixed slab across a 360 px phone → a 44 px icon button, hidden on the Player) and the self-heal modal no longer covers the transport deck mid-lesson · publish scalars are READ from the shipped payloads (`tests/shipped-pins.cjs`) instead of re-typed in ~20 gate files, which is what kept the tree red at HEAD · the three drifted copies of the word bank inside `session.json` are one bank again (G1 LB4c) · 39 chained suites green, 0 FAIL, plus the tap matrix at 190/0 · Service worker `sdp-v0.1.0.g-s57` · ver/schema 56 · settingsRev 108 · syncRev/wordsRev 1797431321027 · gas v0.1.0.g · **the 30 Session-19 word clips are not baked in this release** (no audio can be generated without the owner's ElevenLabs key) — every word plays the British dictionary recording, and one tap on Studio > Generate bakes the 30 Alice clips on the owner's device)

Smart Dictation Player is a self-contained English dictation app for CCBE Galle Branch. The player is `index.html`; the interactive bilingual data report is available at `/data` and `/data.html`.

## Credits

**Live app:** https://dictationb1.web.app/ (Firebase Hosting · primary) · https://dictationb1.github.io/ (GitHub Pages mirror) · **Live Lab:** https://dictationb1.web.app/lab.html · **Repo:** https://github.com/dictationb1/dictationb1.github.io

**CREDITS GOES TO Hansana**

Lecturer in Charge: Ms. Sumodya Sewmini · Creator: Hansana · Concept: Ayya01 (Lesandu)

නිර්මාණය: Hansana · අදහස: Ayya01 (Lesandu) · භාරකාර කථිකාචාර්ය: Ms. Sumodya Sewmini

## AI upgrade — AI Chat tutor, British voice clips, safe self-help & Studio AI Providers (v0.1.0.g addendum)

The Practice tab is now **AI Chat** (`data/sdp-ai-agent.js`, loaded by `index.html` and precached by `sw.js`). The old flashcards / quiz / listening drill still work, tucked into the collapsed **Study tools** disclosure at the bottom of the screen. The AI agent is a British-English tutor for Cambridge B1 Preliminary (B1 → B2 → C1) and an app helper; it is a plain ES5 module that never stores a provider key.

- **Chat.** Streaming replies with Stop, Regenerate, Copy, Clear chat, suggested prompts, a B1/B2/C1 level selector and a topic field. Replies default to simple English and switch to Sinhala when the learner writes or asks in Sinhala. A status pill always says which engine answered: the owner's AI proxy, a device-vault key, or the free keyless engines (`apillmfree`, then Pollinations fallback).
- **Word sets.** Ask for dictation words by topic and level and the reply renders as word cards — word, UK IPA, part of speech, short English meaning, Sinhala meaning, example sentence, optional trap — with a local British check (US spellings such as *color*, IPA that is not in slashes), Cambridge Dictionary and Madura Online verification links, a **Practise this set** deck and a password-gated **Send to Studio (owner)** route. Sinhala glosses are only called a Madura entry when one was actually seen; otherwise the card says so honestly.
- **Voice clips.** Play uses the cached clip first (`sdp-ai-audio-v1`), then the proxy `/api/tts` (ElevenLabs → OpenAI → Groq, saved to the cache for reuse), then the free British dictionary audio, and finally the browser's `en-GB` speech synthesis — never a dead play button. The player has play/pause, repeat and 0.8×/1×/1.2× speed, and tells the learner whether a clip was reused or newly generated.
- **Troubleshooting.** "Check the app" runs `diagnose_app` (session, word count, voice coverage, sync and service-worker state, cache, recent errors, provider health) and offers one-tap fixes: refresh data, clear stale cache, resync session, repair word metadata, restore the last good session, regenerate missing clips. Safe fixes ask for one confirmation; metadata repair, session restore and bulk clip regeneration also need the Lecturer PIN (short-lived admin session, 60 s countdown, immediate lock, wrong-PIN throttling). Every action is written to an on-device audit log without secrets.
- **Studio → AI Providers.** Unlocked Studio (or a live admin session) shows a masked provider panel: proxy URL, admin token (kept in `sessionStorage` only), and per-provider enable, priority, model list and masked keys. Keys are validated live as you paste them (`Saving…` → `Saved` / `Invalid key` / `Provider unreachable`); they travel to the proxy admin API and live in the proxy's encrypted vault, never in `localStorage`, `session.json`, this repository or logs. A weaker device-only vault exists for demos and is labelled as such.
- **Proxy layer (`proxy/`).** A zero-dependency OpenAI-compatible pool for Cloudflare Workers (`proxy/worker/wrangler.toml`, KV binding `AI_VAULT`) and a local dev server (`node proxy/dev-server.mjs`). It holds all provider secrets, does key rotation and failover (timeouts, hedged requests, 401/402/403/404/429/5xx handling, key cooldown, circuit breaker, model fallback), per-device rate limits and request-size caps, output sanitisation, an allowlisted tool list and an admin API with its own audit log. Deploy steps: `docs/ARCHITECTURE_MAP.md` §R-AI-UPGRADE.

**Honest limits.** A GitHub Pages site has no backend of its own, so keyed AI, proxy TTS and server-side rate limiting only exist once the owner deploys `proxy/` to Cloudflare Workers (or equivalent) and sets `AI proxy URL` in Studio. Without a proxy the app degrades to the free keyless engines and browser speech with a clear engine label. This upgrade was verified with a mocked proxy and keyless engines in a real Chromium browser (`node tools/ai-browser-test.cjs`, 73 checks); live provider credentials were never available to the build and are not claimed as tested.

## AI upgrade v3.0.0 — redesigned AI Chat, self-healing monitor, modern icon system & the provider vault

This release is the owner-requested v3 upgrade on top of the addendum above. `data/version.json` (build 0.1.0.g) and the service-worker cache names are unchanged; the AI layer reports itself as **v3.0.0** (`SDP.AI.version`, proxy `SERVICE_VERSION = 3.0.0`).

- **Modern UI/UX on phones and PC.** `assets/css/sdp-ui.css` gains a v3 design refresh (18 px cards, 12 px controls, gradient primary buttons, visible focus rings on every control, skeleton shimmer, safe-area padding, dark-theme contrast fixes). A new page-wide **Iconify** decorator in `data/sdp-ai-agent.js` swaps legacy emoji for the shared inline SVG icon set (`data/sdp-ui-views.js`, now 84 icons: send, wrench, activity, copy, bolt, audioLines, graduation, messageSquare, rotateCcw, shieldCheck, clipboard, calendar, device, monitor, bell, pin, ban, image, chevrons, pen, circle…). Form controls, code blocks and the automation-asserted Start/Prev/Next and briefing/guide CTA labels keep their literal text. Verified overlaps fixed: Home “STEP 1 — PRESS HERE” cue, Settings slider/output collision, Studio auto-lock idle pill (moved to a bottom pill so it never covers the brand title), Feedback drawer now always sits between header and tab bar, dark-theme FAB contrast, chat composer clearance above the tab bar.
- **AI Chat rebuilt.** Beautiful bubbles with avatars, streaming text with caret, typing dots, **Stop**, **Regenerate**, retry on a failed reply, copy, edit-and-resend, a confirm-gated Clear chat with a 9-second **Undo**, suggestion chips with icons, B1/B2/C1 level, topic field, and a Listen player (play/pause, repeat, 1×/0.8×/1.2×). Enter sends on desktop, Shift+Enter adds a line, Escape stops; the composer stays above the tab bar and the textarea grows with the text. Messages (including failed ones) persist across reloads and offline; `localStorage` keys `sdp.ai.chat.v1`, `sdp.ai.audit.v1`, `sdp.ai.lastGood.v1` hold no secrets.
- **Agent integrated with the whole app.** Allowlisted, schema-checked tools (`ALLOWED_TOOLS`, 13): `diagnose_app`, `refresh_data`, `clear_stale_cache`, `resync_session`, `repair_word_metadata`, `restore_last_good_session`, `regenerate_missing_clips`, `generate_words`, `generate_word_set`, `read_current_session`, `play_word`, `publish_session`, `update_session_word`. An update instruction typed in chat (“fix the IPA of word 4”, “publish the session”, “add 10 B2 words about travel and publish”) is executed through the matching tool — privileged ones demand the Lecturer PIN at that moment — then **verified by re-reading the live session** and reported as a before → after diff. `publish_session` calls the Studio publish path and confirms the live `syncRev`; `update_session_word` refuses empty fields and American spellings, normalises IPA slashes, backs up the previous state and checks the stored word afterwards. No arbitrary code, no arbitrary URL fetching, strict tool schemas, prompt-injection instructions in tool output are treated as data.
- **Automatic problem detection and self-healing.** A 12-check monitor runs on load, on every `sdp:ready`, on tab focus and every 90 s: session present and complete, word count, metadata completeness, British IPA, Sinhala meaning, voice clip coverage, sync state, offline cache, script errors, AI provider health, chat endpoint health, TTS health. The health pill bar and expandable panel show each check with an honest state and detail; safe repairs (normalising metadata, dropping a stale cache, clearing dead errors) run automatically after a 4-minute cooldown, privileged ones ask for the PIN once, and every detection/repair/verification is written to the on-device audit log (`data/sdp-ai-agent.js` → `SDP.Health.run/collect/heal/paint/last`).
- **Studio → AI Providers (vault).** Rendered **below the PIN gate** inside `#studioAccordion`. Shows routing (default provider, task → model table, fallback order), per-provider enable toggle, priority, masked key chips, live key paste with auto-save and validation states (Saving… / Saved and verified / Invalid / Unreachable), Test connection, Refresh models, Delete vault keys (confirm), and a Provider health table. Worker (server) secrets are shown as “Server secret” badges — never as text, never re-displayed.
- **Proxy v3 (`proxy/`, catalogue 3.1.0).** Keyed providers are tried strictly one at a time in live-latency priority order (each is `hedge:false`, so a request never races or spends several keys at once; the next provider is only called when the previous one fails, times out or is rate-limited): **Kitani** (`https://api.kitani.ai/v1`, `chat/words/practice → qwen/qwen4-35b-a3b` ≈ 0.8 s chat / 3.6 s words, `troubleshoot/reasoning → qwen/qwen3.8-27b-uncensored`), **Xevo** (`https://api.xevopay.ru/v1`, `chat/practice → gpt-6.1-sol`, `words → gpt-6.2-sol`, `troubleshoot → gpt-6.2-astra`, `reasoning → gpt-6.3-astra`), **Inferway** (`https://api.inferway.ai/v1`, free-tier `qwen/qwen4-35b-a3b-uncensored` with `{"thinking":{"type":"disabled"}}` injected via `extraBody` so it answers without reasoning tokens), then **Bariska** as a verified keyed fallback (`https://api.bariska.cloud/v1`; `chat/words/practice → glm-5.3-flash`, `troubleshoot → gpt-6-luna`, `reasoning → deepseek-v4.1-flash`; 5 s pacing — it answered through the local proxy but took 38.9 s for chat and 26.0 s for words on 2027-01-02, so it no longer leads when faster keys are present), followed by Groq, Cerebras, OpenRouter, Google Gemini, OpenAI and the keyless API LLM Free + Pollinations fallbacks. Every model listed was checked live on 2027-01-02 (models that returned paid-only 402, 503 or 400 were left out so a bad model cannot cool a key); untrusted replies are still sanitised (`proxy/src/sanitise.mjs` strips invisible variation-selector characters and flags injected banners). Keys come from Worker secrets (`envKey`: `BARISKA_API_KEY`, `KITANI_API_KEY`, `XEVO_API_KEY`, `INFERWAY_API_KEY`, …) or the encrypted KV vault; the browser never receives one. Studio → AI Providers also has an optional **device-only vault** for the owner: a key pasted there is encrypted with the Lecturer PIN (PBKDF2 + AES-GCM) and stored only in this browser, used for chat just while the 30-second admin session holds the PIN. `proxy/test/bariska.test.mjs`, `pool.test.mjs` and `app.test.mjs` cover provider ordering, `extraBody` merging, sanitising, 401/402/403/404/429/5xx, bad JSON, cut-off streams and failover. Deploy steps: `npx wrangler kv namespace create AI_VAULT` (paste the id in `proxy/worker/wrangler.toml`), `wrangler secret put ADMIN_TOKEN`, `wrangler secret put SESSION_ENC_KEY`, `wrangler secret put BARISKA_API_KEY`, optional `KITANI_API_KEY`, `XEVO_API_KEY`, `INFERWAY_API_KEY`, `ELEVENLABS_API_KEY`, … then `wrangler deploy`. For local testing copy `KEY=VALUE` lines into git-ignored `proxy/.dev.vars` and run `node proxy/dev-server.mjs`. Keys are never committed.

**Budgets updated in lockstep** (`tests/check.cjs` + `tests/audit-v42.cjs`): `assets/css/sdp-ui.css` 192,000 B, `data/sdp-ui-views.js` 336,000 B, `data/sdp-ai-agent.js` 216,000 B — each keeps ≥ 6 KB headroom. The four hash-locked payloads (`data/session.json`, `data/version.json`, `data/config.json`, `data/gas-source.txt`) and fonts are untouched.

**New gate G37 (`tests/v3-ai-chat.cjs`, 27 laws)** is wired into `tests/package.json` `gates` and `.github/workflows/checks.yml`. In real Chromium it proves: AI Chat mounts in `#screen-practice` with the composer clearing the tab bar, a streamed mock reply renders user + tutor bubbles with Listen/Copy/Regenerate, Stop cancels an in-flight reply, Clear asks for confirmation then Undo restores the chat, the health bar lists ≥10 named checks and opens the details panel, the locked Studio shows the PIN gate before `#aiStudioPanel`, and no viewport (360/390/768/1024/1440) has horizontal overflow on Home, AI Chat, Words, Settings or Studio.


## Release 9.0.0.3 — v60

v60 replaces the entire student-facing UI with a next-gen Zinc/Sky design system rendered from `data/learning-tools.js` (zero new CSS in `index.html`, which stays at 484,800 bytes): a compact data-driven hero, three stat cards, a 2×2 quick-practice grid, a five-slot tab bar, a 232px desktop rail, priority-first settings with the whole technical body collapsed, a dictation cockpit that replaces the lens player, and 30 flat word cards with UK IPA, POS, meaning, example and Sinhala.

- Legacy `#sdpV57Css` / `#sdpV58Css` are neutralised at boot and `#sdpNextGenCss` is pinned last in `<head>`; every surface is flat (`backdrop-filter:none`) in Full and Lite.
- `sw.js` is `sdp-v60-9.0.0.3` with per-entry caching, network-first html/js/json, `skipWaiting` and `activate` eviction; `sdp-youdao-v1` audio is preserved.
- Storage key remains `sdp.v57_secure_local` (ver/schema/settingsRev 60), offline words use `sdp_offline_v60`.
- `APP_VERSION`: `9.0.0.3`; voice Alice `Xb7hH8MSUJpSbSDYk0k2`; model `eleven_flash_v2_5`; vault PBKDF2 250,000.
## Historical release 8.0.0 — v59 (superseded by v60)

v59 is the human-scale usability release: a spacious, readable design system that lives entirely in `data/learning-tools.js` (so `index.html` adds **0 bytes of CSS** and stays at 484,758 bytes), a strictly **100% English default**, full-English dictionary word cards (word · UK IPA · part of speech · meaning · example), one unified `UI.applyLang()`, `window.SDPPerfGuard` auto-selecting Lite when frames drop, an O(1) arithmetic WCAG gauge with zero canvas readbacks, and all eight learning tools fixed (paper self-check rows, live `#resSummary`, six-column A4 sheet, Sentence Context **Next question →** with a green correct state, iOS-safe Speak & Compare, honest offline pack counting).

- GPU budget: backdrop blur only on `.topbar`, `#tabbar` and open scrims (`blur(14px) saturate(1.4)`); chips, tiles, buttons, rows and cards are flat — never blurred.
- `sw.js` is `sdp-v59` (`sdp-v59-shell` / `sdp-v59-media`); Youdao word audio still lives in `sdp-youdao-v1`.
- Storage key remains `sdp.v57_secure_local` (data migrates in place; ver/schema/settingsRev 59).
- `APP_VERSION`: `8.0.0`; `ver`, `schema`, `settingsRev`: `59`; voice Alice `Xb7hH8MSUJpSbSDYk0k2`; model `eleven_multilingual_v2`.
- `Speech.ensureGain` never calls `createMediaElementSource()` on the cross-origin Youdao `<audio>`, so Android Chrome and iOS Safari keep their sound.

## Historical release 7.0.0 — v58 (superseded by v59)

v58 is the Liquid Glass + learning release. Two-tier runtime glass (Tier A chrome `blur(18px) saturate(1.7)`, Tier B ≥94% Optical Core reading surfaces), Sinhala WOFF2 fonts (runtime `@font-face`, ≤60 KB, no static `<link>`), the Android `visualViewport` keyboard dock (`#v58Dock` / `body.v58-keyboard`), a desktop ≥1024px two-column workspace with `#v58KbdHud` shortcuts (`window.SDP.__kbdTests`), the compact 3-card home (`#v58PracticeBento`, `#v58ProgressArchiveCard`, inline `#credit` signature pill → `#aboutCreditsSheet`), grouped overflow menus, three contrast presets with a real composited WCAG gauge, data meter v2 (plans, cache honesty, 2-panel data sheet) and the eight learning features in `data/learning-tools.js` (`window.SDPLearning`).

- `sw.js` is `sdp-v58`: shell precaches `data/learning-tools.js` + the two Sinhala fonts; Youdao word audio still lives in `sdp-youdao-v1`.
- Storage key remains `sdp.v57_secure_local` (data migrates in place; ver/schema/settingsRev 58).
- `APP_VERSION`: `7.0.0`; `ver`, `schema`, `settingsRev`: `58`; voice Alice `Xb7hH8MSUJpSbSDYk0k2`; model `eleven_multilingual_v2`.
- New scripts/tests: `data/learning-tools.js` is strict ES5 and covered by `tests/check.cjs`, `tests/upgrade.test.cjs` and the Chromium suites.

## Historical release 6.3.0 — v57 (superseded by v58)

v57 is a security and data-truth release. There is **no shared/default lecturer PIN**, no public key vault, and no vault/key/audio ntfy relay. The first valid 4–8 digit unlock on a device creates a local random-salted `sha256("sdp.v2:" + deviceSalt + ":" + pin)` verifier; later unlocks verify it, and Lecturer Mode includes **Change Lecturer PIN**.

### P0 — security and honest metering

- Raw ElevenLabs/GitHub keys live only in `sessionStorage` (`sdp.session.elKey`, `sdp.session.ghToken`) while Lecturer Mode is unlocked on that tab. `localStorage`, exports and public JSON are scrubbed of keys, PIN hashes and vault ciphertext.
- Every vault write uses `SDP_ENC_V2:` — PBKDF2-SHA256 (150,000 iterations) + AES-GCM-256 with random salt/IV. Legacy V1 is read-once migration only; new V1 writes are disabled.
- Studio and inline paid ElevenLabs calls require `strictAdminOnly` **and** `Admin.isUnlockedOnThisDevice()`. Student playback is cache/committed-clip first, then Youdao, then pinned en-GB device synthesis; it can never spend ElevenLabs credits.
- Publishing uses the authenticated GitHub Contents API only. GitHub instructions require a fine-grained, repo-scoped, 90-day token with Contents read/write. Session/config commits are blocked until the lecturer confirms an editable 30-word publish preview.
- `data/data-meter.js` measures buffered video bytes from the buffered time fraction, persists only session deltas, reconciles real fetch `content-length`, labels cross-origin Youdao plays as an explicit ~11,000-byte estimate, preserves totals when the resource buffer clears, and formats B/KB/MB correctly. `/data` and `/data/index.html` are byte-identical, default to a 0-MB static background, and show live session/today MB/LKR cards plus Sri Lankan rate presets.

### P1 — readability and voice

- New devices default to **Static Gradient (0 MB video)**. The wallpaper gallery is opt-in and labels each file's exact MB size. `saveData` or slow-2g/2g/3g immediately returns to Static.
- The dimmer is 0–100 (default 18) and shows a real WCAG relative-luminance contrast ratio, warning below 4.5:1. Reading panels use ≥0.92 opacity, secondary text ≥82%, and true Lite mode disables all backdrop filters. The dead Material Mixer is removed.
- Speed, volume (GainNode when available), repeats 1/2/3, example-sentence toggle and writing seconds 3–60 are wired to the engine. A 192/128/64-kbps selector, voice presets, volume normalization, bilingual playback-failure retry toast and durable `sdp-youdao-v1` caching/prewarming are included.
- Committed ElevenLabs clips are primary when present. The lecturer studio can generate all session words plus `Number 1…31`; generation is admin-only and commits clips to `data/elevenlabs-audio.json` through GitHub. No clips are fabricated in QA.

### P2/P3 — layout, results and offline

- The fixed credit banner, credit cycling/replay and duplicate hero credit are removed; About credit and a static footer remain. Phones get a compact DICTATION title and reclaimed topbar/app offsets.
- The header has three controls: language, live data, and an overflow menu that retains the existing IDs/selectors. The fake `#sdpV56` depot is completely removed; there is exactly one `dataRateLkrInput`, one primary Data Sheet entry plus `?data=1`, and one Past Sessions heading.
- Results show anonymous missed words; unlocked lecturers get a weakness radar, error percentages and CSV export.
- `sw.js` is `sdp-v57`: video HTTP Range requests are answered with 206 slices from a cached full response, while a background full fetch fills `sdp-v57-media`.

### Release facts

- Storage key: `sdp.v57_secure_local` (legacy v56/v55 keys are migrated; PIN verifiers reset on migration so no compromised default survives).
- `APP_VERSION`: `6.3.0`; `ver`, `schema`, `settingsRev`: `57`; voice Alice `Xb7hH8MSUJpSbSDYk0k2`; model `eleven_multilingual_v2`.
- `index.html` remains strict ES5 and under the 600,000-byte ceiling; the only external `<link>` is the PWA manifest.

## Historical release 5.7.0 — v51 (superseded by v57)

Session 8 contains 30 adjectives with UK IPA, Sinhala meanings and examples; the complete 30-word Session 7 remains available for practice. Paper mode, two readings and a five-second writing period are the defaults.

### Audio and player controls

- English numbers, words and phrases use the same Youdao UK endpoint. A failed stream or a 2,800 ms start timeout falls back to one pinned British device voice when available. There is no per-word Google dictionary fallback.
- Each word cycle announces `Number N`, waits 180 ms, plays the word, waits 650 ms and replays the same URL. The countdown uses monotonic one-second beats; a playing welcome instruction fades for 120 ms first. Four hidden audio elements prebuffer countdown cues and a rolling two-word window.
- Repeat, Slower, Repeat sentence and Spell it interrupt speech or writing and restart the full writing period after the helper completes. Spell it uses British letter names; Slower persists at `0.72`. Pause cancels speech and timers, and Resume restarts the current word after its prompt. The completion summary is both shown and spoken.
- The first-run guide attempts to play automatically and can retry after a user gesture. Sinhala guide text uses chunked Youdao Sinhala audio or a supported `si-LK` device voice, never English romanisation. Closing the guide stops it.

Remote providers and installed voices vary by device and network. A single endpoint does not guarantee a particular speaker or pronunciation. The automated tests intercept remote audio and **do not certify audio content or provider availability**. The data report's usage figures are illustrative estimates, not measured guarantees.

### Appearance and saved data

The muted Hooded Red Eyes video is the default and uses cover framing on phones and desktops. The gallery includes all three bundled videos and can refresh the assets list from GitHub. Both Full and Lite retain true `blur(14px) saturate(1.6) brightness(1.03)` glass. The Hansana credit has a one-time intro followed by one eight-second spotlight cycle; modal dialogs remain above it.

- Storage key: `sdp.v51_hooded_liquid_glass`
- `APP_VERSION`: `5.7.0`; `ver`, `schema` and `settingsRev`: `51`
- The default local lecturer PIN is `the default PIN`. It is stored as a salted hash rather than cleartext; this client-side lock is not server-grade protection.

Migration reads v50 and older known keys, preserves learner lists, history, comments and explicit performance choices, replaces the old bunny default with the hooded video, and removes legacy `adminPin` fields. Export a backup before experimenting.

## Development verification

Install development-only dependencies and run the release gates from the repository root:

```sh
npm ci --prefix tests
node tests/check.cjs
node --test tests/upgrade.test.cjs
node tests/phase1.cjs
node tests/browser.cjs
node tests/upgrade-browser.cjs
node tests/e2e.cjs
node tests/server.cjs
node tests/live-lab.cjs
node tests/audit-v42.cjs
```

The static gate checks ES5 syntax, requires the WebCrypto AES-GCM vault, a Service Worker and a PWA manifest (the only permitted `<link>` is the manifest), enforces a 600,000-byte ceiling for `index.html` and keeps every public document free of the example PIN. The Chromium tests use real DOM, layout and media-element decoding with a local WAV response fixture; they cover the slow rate, helper timing, pause/resume, Full/Lite glass, credit clearance and the live Resource-Timing data meter at desktop and phone sizes. They do not verify real cloud accounts, external voice recordings or iPhone Safari audio policy. Historical comparison cases skip when their old Git objects are unavailable. Generated traces and screenshots belong in ignored `tests/artifacts/`.
