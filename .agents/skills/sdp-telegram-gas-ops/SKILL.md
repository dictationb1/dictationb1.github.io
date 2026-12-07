---
name: sdp-telegram-gas-ops
description: Google Apps Script and Telegram backend operations for Smart Dictation Player — standalone self-healing deployments, update_id 302-Found dedupe, the /exec webhook law, admin PIN hygiene and the One-Card-Per-User Telegram UX.
sdp-release: 0.1.0.d
---

# sdp-telegram-gas-ops — Apps Script + Telegram Command Center Ops

Every change to `data/gas-source.txt` (the pinned Apps Script payload), the
Telegram bot behavior, the `/exec` relay URL, or any Studio↔GAS interaction
follows this skill. The GAS source is **hash-locked** (CI-13: SHA-256 in
three lock tables + EXACT byte pin + `pingReport()` gas version pin), so
every edit is a lockstep event, never a casual save.

## 1. The GAS laws

1. **Standalone self-heal deployment.** The Apps Script is a standalone
   Web App bound to a Google Sheet. It must boot from a blank spreadsheet
   with zero manual steps: `initSheets()` creates Config / Lists / Plan /
   Sessions / Announcement / Comments / Inbox / Results / Telemetry /
   Access / AccessCodes / Errors headers on first touch. Any feature that
   requires pre-seeded cells is a defect.
2. **Every exception is a clean JSON envelope.** `doGet`/`doPost` never
   leak a stack trace to the client — errors return `gasErr` JSON
   (`ok: false`) that the app's diagnostic classifier can read.
3. **The `/exec` webhook law.** `accessLock.relayUrl` in
   `data/config.json` points ONLY to a production `/exec` URL — clean
   `https://script.google.com/macros/s/<id>/exec`, no `/u/1/` user
   suffix, never a `/dev` URL (gate-checked). The Live Lab Station 8
   prefills it from config; the Studio never hardcodes a second copy.
4. **gas version pin.** `pingReport()` returns `gas: "v0.1.0.a"` in this
   series — advanced in lockstep with every release (moving the file hash,
   the EXACT byte pin, all three CI-13 lock tables, and G4's
   `SESSION_BYTES`-adjacent assertions, in one commit).
5. **ES2017 only.** The GAS source parses at `ecmaVersion: 2017` — no
   newer syntax (Apps Script runtime ceiling), no ES5-only assumptions.
6. **Admin PIN hygiene.** The admin PIN travels only in page memory (Live
   Lab Station 8) or the encrypted vault — never in the GAS source, git,
   logs or skills. `hasAdminPin` / `adminPinLen` in ping is the only
   public evidence. Five-try lockout + 5-minute cooldown stays intact.

## 2. The Telegram laws (Zero-Spam Command Center)

1. **update_id dedupe ring (BUG-J1).** Every incoming Telegram update is
   deduplicated by `update_id` BEFORE any handler runs. Telegram
   delivery retries and the 302-Found redirect dance must never produce a
   duplicate card or a duplicate action.
2. **302 Found honesty (BUG-J2).** The `gasRedirect302` leg treats the
   Apps Script 302 as the normal transport step it is — followed, not
   logged as an error, and never retried as a failure.
3. **One-Card-Per-User (FEATURE-J3).** The bot maintains ONE live-updating
   card per user per day. A refined re-request edits the same pending card
   in place — **zero second messages** (gate J4d pins exactly this).
4. **One-tap visitor approval (FEATURE-J4).** Inline Approve / Reject /
   Ban buttons resolve access requests in one tap; the card state after
   the tap is the receipt.
5. **The webhook is `/exec`.** `autoSetupWebhook()` binds the same
   production `/exec` URL; `tg_webhook_info` verifies it. The secret
   token check stays mandatory on every `handleTelegramUpdate`.

## 3. Procedure for any GAS change

1. State the behavioral law the change serves (dedupe? card UX? sheet
   schema? telemetry?) and the gate that pins it (G4 `server.cjs`,
   G23–G27 access-lock/relay family, G29 Station-8 live probes,
   G30 `v007j-telegram-ux-dedupe.cjs`).
2. Edit `data/gas-source.txt` minimally, keeping ES2017 parse law and the
   one-line discipline of its existing style.
3. Update the gas pin `gas:"v…"`, then **immediately** move: the EXACT
   byte pin (both budget tables), `PRESERVED_SHA` full hash, `LOCKED`
   prefix, `checks.yml` `want{}` — the CI-13 lockstep (AGENTS.md L4).
4. Validate the GAS source offline first: `node tests/server.cjs` runs it
   in a VM against mock Sheets/Cache/Lock (G4) — zero deployment needed.
5. `git add -A` FIRST (L6), then run G4, G23–G30. Live `/exec` probes
   (Station 8) use the owner's real deployment + memory-only PIN.
6. The ledger entry records the moved locks and the new exact byte count.

## 4. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "It's just a small GAS tweak" | The file is triple-hash-locked; the tweak is a lockstep release event. |
| "I'll test on /dev first" | /dev URLs are forbidden in config (the relayUrl law); Station 8 tests the /exec deployment directly. |
| "One duplicate card is harmless" | The Zero-Spam release exists because of exactly that. J4d pins it. |
| "I'll store the PIN in the sheet for convenience" | The PIN is memory/vault only. Always. |
| "The 302 is an error, I'll retry" | 302 is transport, not failure (BUG-J2). |

## 5. Red flags

- Any GAS edit that does not move all three lock tables + EXACT pin in the
  same commit.
- Any new `console.log`/sheet cell that could carry a key, PIN or student
  personal data (the `cleanPublic` scrubbing law must cover every new
  outward field).
- Any webhook change that drops the secret-token check or points anywhere
  other than the production `/exec`.

---
Release pin: v0.1.0.c · authority: AGENTS.md L3/L4/L6/L8 · gates: G4,
G23–G27, G29, G30 + G31 validates this file.
