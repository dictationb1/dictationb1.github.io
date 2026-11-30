---
name: sdp-audio-mastering
description: ElevenLabs Instant Voice Cloning and studio-grade clip mastering for Smart Dictation Player — IVC from the owner's clean voice sample, prosody tuning, two-pass EBU R128 -21 LUFS FFmpeg mastering, sha1(text|voiceId|modelId) provenance and the >= 512 B zero-byte law.
sdp-release: 0.1.0.b
---

# sdp-audio-mastering — Cloned Voice, Synthesis and −21 LUFS Mastering

Every change to the classroom voice, the clip pack, any synthesized clip,
or any loudness number follows this skill. The pack of record is
`data/elevenlabs-audio.json` (budget ≤ 4,500,000 B): 76 clips — 31
Session-14 words (`words.*`), 31 numbers (`num.1`–`num.31`), 6 commands
(`cmd.*`), 4 guide steps (`guide.en.0`–`guide.en.3`), and the 4 Executive
Briefing beats (`_intro_male_1..4`, voice **George** `JBFqnCBsd6RMkjVDRZzb`,
which stay **untouched** in the v0.1.0.a series).

## 1. The voice laws

1. **One unified classroom voice.** From v0.1.0.a the default voice on
   every surface (`data/config.json` voiceId, `data/sdp-audio-speech.js`,
   `data/studio.js` VOICE_ID + fallback, pack header, tests) is the
   **owner's Instant Voice Clone** created from
   `ms_sumodya_clean_voice_sample.mp3` (44.1 kHz mono, 192 kbps, ~−20 LUFS,
   pre-cleaned). The old Alice default (`Xb7hH8MSUJpSbSDYk0k2`) is replaced
   cleanly everywhere — no orphan IDs left behind (grep is the proof).
2. **Keys are memory-only.** The ElevenLabs key lives in the session's
   memory / env only — never in Git, client JS, skills, config, logs or
   zips (AGENTS.md L8). The Studio's encrypted vault is the app-side
   channel; nothing this skill does writes a key to disk.
3. **Credit law.** Nothing burns credits on page load. Before any batch
   synthesis, run the low-credit verification: ONE ~10-character word.
   Confirm HTTP 200 + audible output + measured loudness, THEN batch.
   A 401/429 detail means the key rotated or quota spent — stop, report,
   never retry blind.
4. **Instant Cloning (IVC) procedure.** Clone via the ElevenLabs
   `/v1/voices/add` endpoint with `remove_background_noise: true` using
   the clean sample; capture the returned `voice_id` exactly; set the
   voice settings for crisp, warm, natural classroom delivery — stability
   moderate, high similarity_boost, low style, `use_speaker_boost: true`.
   Zero robotic artifacts, zero clipped starts/ends on the test word
   before batch synthesis is authorized.
5. **Prosody guard.** Words: crisp British RP pronunciation with natural
   human intonation. Numbers: even pacing. Commands: calm authority.
   Guide steps: measured warmth. Any clip that clips its first/last
   phoneme is re-synthesized, not rescued with padding.

## 2. The mastering law (76/76 at −21 LUFS)

Every synthesized clip is mastered **two-pass EBU R128** with FFmpeg:

1. Pass 1 measures, pass 2 applies: target integrated loudness
   `I = −21.0 LUFS` (family acceptance −23.5…−19.0), true peak
   `TP = −1.5 dBTP`, `LRA = 11`, `linear = true`.
2. Output format: **44.1 kHz mono, MP3 CBR 128 kbps** (the app's
   signature: MPEG-1 Layer III · 44.1 kHz · 128 kbps — gate-verified in
   Live Lab Station 1 through real `decodeAudioData`).
3. Trim excess silence while preserving natural breath and attack; the
   first spoken phoneme must start ≤ ~200 ms in.
4. **≥ 512 B zero-byte law:** every clip's decoded payload is ≥ 512 bytes
   and its recorded `bytes` field equals the real decoded length. A
   zero-byte or stub clip is a hard release blocker.
5. Re-measure ALL clips (76/76) after mastering and record the measured
   LUFS/dBTP — the number in the ledger is the measured one, never the
   intended one.

## 3. Provenance law (SHA-1 pins)
/* v0.1.0.b counts: the pack is 74 clips — 30 Session-15 words, 30 numbers
(num.1..num.30 only — num.31 retired), 6 commands, 4 guides, 4 George beats
untouched; the George beats keep their original provenance fields.

Every pack clip carries `hash: sha1(<text>|<voiceId>|<modelId>)` computed
over the EXACT synthesis text. Model of record for classroom clips:
`eleven_flash_v2_5`. Re-synthesizing a clip (new text, voice or model)
moves its sha1 in the same commit. The four George beats' texts and hashes
are additionally pinned by G1 LB4c — a week-counter `{W}` in beat 1 is
the one sanctioned dynamic (the Studio's `autoEnsureSystemClips()` re-bakes
it on publish; the gate accepts any baked week ≤ current).

## 4. Honest Sinhala law

Any Sinhala voice experiment runs as a **low-credit pilot first** (two
short phrases on `eleven_multilingual_v2`), measured and documented with
its honest verdict — clarity, artifacts, code-switching behavior. The
Sinhala UI mode, the 31 Sinhala word meanings, Flashcards, the
Troubleshooting Guide and the Studio Guide must render 100% cleanly with
zero blank fields and zero broken voice fallbacks; a weak Sinhala voice
verdict never silently ships as "supported".

## 5. Procedure for a voice/clip release (the v0.1.0.a flow)

1. IVC the clean sample → capture voice_id; 1-word quality gate; 2-phrase
   Sinhala pilot (document the verdict).
2. Synthesize the 72 classroom clips (31 words + 31 numbers + 6 commands
   + 4 guides) with the cloned voice_id; keep the 4 George beats untouched.
3. Master all 72 via the two-pass −21 LUFS law; re-measure 76/76; verify
   ≥ 512 B and bytes-field honesty per clip.
4. Rebuild `data/elevenlabs-audio.json` with the new header (v0.1.0.a
   lockstep fields) + new clips; wire the cloned voice_id as the single
   default across config.json, sdp-audio-speech.js, studio.js, the pack
   header and tests; grep proves zero orphaned Alice IDs.
5. `git add -A`, run the full wall — Station 1 must show 76/76 inside the
   −21 LUFS family with the exact provenance hashes.

## 6. Anti-rationalization table

## 7. The $0 open-source zero-shot cloning cascade (v0.1.0.b law)

The owner's tier cannot clone through a paid API, so the classroom voice is
produced OFFLINE, once, at build time — students only ever replay the
pre-baked static pack (0 credits, 0 network). Cascade, in order, probing
which engine executes cleanly on the build host:

1. **Kyutai Pocket TTS** (MIT): cloning weights are license-gated —
   blocked without the owner's own account login.
2. **Resemble Chatterbox** (MIT): ~3.2 GB fp32 weights OOM-kill a 4 GB
   host; a candidate only on bigger machines.
3. **F5-TTS v1 Base** (MIT): garbles short single words (ASR-verified),
   ~160 s/clip on 2 cores.
4. **Coqui XTTS-v2** (open weights, CPML non-commercial — fits this free
   classroom app): ~6-9 s/clip, 0.79 resemblyzer speaker cosine from the
   35.29 s clean sample. SELECTED for v0.1.0.b: voiceId
   `ms_sumodya_sewmini_clone_v1`, modelId `coqui-xtts-v2`.

Provenance law for the clone: the pack `note` states the engine, sample
and $0 path honestly; the classroom modelId NEVER claims ElevenLabs (the
4 George beats keep their own live provenance). **Per-clip ASR gate:**
every clip is transcribed back (faster-whisper) and must match its exact
spoken text — zero garbling, zero hallucinated tail syllables; short
words need a sentence-final period, "M P 3 player" is spelled out as the
pronunciation hint, and a stuck word is regenerated at varied temperatures
(up to ~10 takes) before any text is reworded (voice-only cues, in
lockstep with the Studio text tables).

| Rationalization | The truth |
| --- | --- |
| "−20.8 LUFS is close enough" | The family gate is −23.5…−19.0 measured; but the target is −21.0 ± 1.0. Measure, don't eyeball. |
| "I'll skip the 1-word credit check" | The credit law exists because blind batches burn the owner's quota. |
| "One 300 B clip still plays" | The ≥ 512 B law is zero-tolerance. |
| "I'll pad the clip so the hash matches" | Fix the synthesis; never doctor bytes to match a pin. |
| "Sinhala probably works" | Run the 2-phrase pilot and write the honest verdict. |

---
Release pin: v0.1.0.b · authority: AGENTS.md L8 + DESIGN.md · gates: G1
LB4-series, G10 voice-guide, G12 studio-safety, G31 (clips carry the cloned
voice_id + 76/76 law).
