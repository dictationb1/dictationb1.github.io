---
name: sdp-audio-mastering
description: Studio-grade ElevenLabs premade Alice classroom voice and two-pass EBU R128 clip mastering for Smart Dictation Player — Alice Xb7hH8MSUJpSbSDYk0k2 / eleven_flash_v2_5 synthesis, -21 LUFS / -1.5 dBTP ffmpeg mastering, sha1(text|voiceId|modelId) provenance and the >= 512 B zero-byte law.
sdp-release: 0.1.0.f
---

# sdp-audio-mastering — Alice, Synthesis and −21 LUFS Mastering

Every change to the classroom voice, the clip pack, any synthesized clip,
or any loudness number follows this skill. The pack of record is
`data/elevenlabs-audio.json` (budget ≤ 4,500,000 B): 74 clips — 30
Session-15 words (`words.*`), 30 numbers (`num.1`–`num.30`), 6 commands
(`cmd.*`), 4 guide steps (`guide.en.0`–`guide.en.3`), and the 4 Executive
Briefing beats (`_intro_male_1..4`, voice **George** `JBFqnCBsd6RMkjVDRZzb`,
which stay **untouched** at their baked `weekStamp`).

## 1. The voice laws

1. **One unified classroom voice: ElevenLabs premade British Alice.** From
   v0.1.0.c the default on every surface (`data/config.json` voiceId,
   `data/session.json`, `data/sdp-audio-speech.js`, `data/studio.js`
   VOICE_ID + fallback, pack header, tests) is **Alice**
   `Xb7hH8MSUJpSbSDYk0k2`, model `eleven_flash_v2_5`
   (`?output_format=mp3_44100_128`, `use_speaker_boost: true`). Zero
   orphaned voice IDs survive a swap (grep is the proof).
2. **NEVER open-source voice cloning (v0.1.0.c law).** XTTS / F5 / Kyutai
   Pocket / Chatterbox-class zero-shot clones are banned for classroom
   audio forever. Precedent: the owner tested the v0.1.0.b coqui-xtts-v2
   clone in the classroom and rejected its quality outright; a clone
   voiceId also breaks the Studio's ElevenLabs API-key workflow
   (single-word re-synthesis, full-pack re-bake, weekly word updates) with
   voice-ID mismatch errors. Premade Alice works on the free tier — no
   `/v1/voices/add` call, ever.
3. **Keys are memory-only.** The ElevenLabs key lives in the session's
   memory / env only — never in Git, client JS, skills, config, logs or
   zips (AGENTS.md L8). The Studio's encrypted vault is the app-side
   channel; nothing this skill does writes a key to disk.
4. **Credit law.** Nothing burns credits on page load. Before any batch
   synthesis, run the low-credit verification: ONE ~10-character word.
   Confirm HTTP 200 + audible output + measured loudness, THEN batch
   (~861 chars covers all 70 classroom clips). A 401/429 detail means the
   key rotated or quota spent — stop, report, never retry blind.
5. **Prosody guard.** Words: crisp British RP pronunciation with natural
   human intonation. Numbers: even pacing. Commands: calm authority.
   Guide steps: measured warmth. Any clip that clips its first/last
   phoneme is re-synthesized, not rescued with padding.

## 2. The mastering law (70/70 at −21 LUFS)

Every synthesized classroom clip is mastered **two-pass EBU R128** with
FFmpeg:

1. Pass 1 measures, pass 2 applies: target integrated loudness
   `I = −21.0 LUFS` (family acceptance −22.0…−20.0, spread ≤ 0.5 LU),
   true peak `TP = −1.5 dBTP` (measured ≤ −1.45 post-encode), `LRA = 7`,
   `linear = true`.
2. Output format: **44.1 kHz mono, MP3 CBR 128 kbps** (the app's
   signature: MPEG-1 Layer III · 44.1 kHz · 128 kbps — gate-verified in
   Live Lab Station 1 through real `decodeAudioData`).
3. Trim excess silence while preserving natural breath and attack; the
   first spoken phoneme must start ≤ ~200 ms in; every clip stays a real
   utterance (≥ 0.35 s).
4. **≥ 512 B zero-byte law:** every clip's decoded payload is ≥ 512 bytes
   and its recorded `bytes` field equals the real decoded length. A
   zero-byte or stub clip is a hard release blocker.
5. Re-measure ALL 70 classroom clips after mastering and record the
   measured LUFS/dBTP/duration per clip (`lufs` / `dbtp` / `dur` /
   `durMs` fields) — the number in the ledger is the measured one, never
   the intended one. v0.1.0.c measured family: −21.4…−21.2 LUFS
   integrated (spread 0.20 LU), true peak ≤ −2.0 dBTP, ≥ 0.57 s.

## 3. Provenance law (SHA-1 pins)

Every pack clip carries `hash: sha1(<text>|<voiceId>|<modelId>)` computed
over the EXACT synthesis text. Model of record for classroom clips:
`eleven_flash_v2_5` (the four George beats keep their own
`eleven_flash_v2_5` live provenance, `liveEleven: true` + weekStamp).
Re-synthesizing a clip (new text, voice or model) moves its sha1 in the
same commit. The George beats' texts and hashes are additionally pinned
by G1 LB4c — a week-counter `{W}` in beat 1 is the one sanctioned dynamic
(the Studio's `autoEnsureSystemClips()` re-bakes it on publish; the gate
accepts any baked week ≤ current).

## 4. Honest Sinhala law

Any Sinhala voice experiment runs as a **low-credit pilot first** (two
short phrases on `eleven_multilingual_v2`), measured and documented with
its honest verdict — clarity, artifacts, code-switching behavior. The
Sinhala UI mode, the Sinhala word meanings, Flashcards, the
Troubleshooting Guide and the Studio Guide must render 100% cleanly with
zero blank fields and zero broken voice fallbacks; a weak Sinhala voice
verdict never silently ships as "supported".

## 5. Procedure for a voice/clip release (the v0.1.0.c flow)

1. Credit-law probe: synthesize ONE ~10-char word with Alice
   (`eleven_flash_v2_5`, speaker boost); verify 200 + MP3 magic + audible.
2. Synthesize the 70 classroom clips (30 verbatim session words + 30
   numbers + 6 commands + 4 guides; the app's lowercased `words.<w>`
   lookup law holds — "MP3 player" ships as `words.mp3 player`); keep the
   4 George beats untouched.
3. Master all 70 via the two-pass −21 LUFS law; re-measure 70/70; verify
   ≥ 512 B and bytes-field honesty per clip.
4. Rebuild `data/elevenlabs-audio.json` with the lockstep header + the
   new clips; wire Alice as the single default across config.json,
   session.json, sdp-audio-speech.js, studio.js, the pack header and
   tests; grep proves zero orphaned voice IDs.
5. `git add -A`, run the full wall — Station 1 must show the 74-clip
   family inside the −21 LUFS window with the exact provenance hashes.

## 6. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "−20.8 LUFS is close enough" | The family gate is −22.0…−20.0 measured; but the target is −21.0 ± 1.0. Measure, don't eyeball. |
| "I'll skip the 1-word credit check" | The credit law exists because blind batches burn the owner's quota. |
| "One 300 B clip still plays" | The ≥ 512 B law is zero-tolerance. |
| "I'll pad the clip so the hash matches" | Fix the synthesis; never doctor bytes to match a pin. |
| "Sinhala probably works" | Run the 2-phrase pilot and write the honest verdict. |
| "The free tier blocks cloning, try XTTS" | Banned. Premade Alice IS the free-tier path (see law 1.2). |

---
Release pin: v0.1.0.c · authority: AGENTS.md L8 + DESIGN.md · gates: G1
LB4-series, G10 voice-guide, G12 studio-safety, G31 (clips pin Alice +
the 74-clip law).
