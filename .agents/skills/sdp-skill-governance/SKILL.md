---
name: sdp-skill-governance
description: Strict Skill Discipline and Controlled Self-Evolution law for Smart Dictation Player — how Z.ai and Arena.ai may safely edit a skill ONLY when a verified production bug or gate failure reveals a missing rule, under the hard guardrails (no invariant deletion, no external scripts, no secrets, G31 validation before commit).
sdp-release: 0.1.0.f
---

# sdp-skill-governance — Strict Skill Discipline & Controlled Self-Evolution

This skill governs the skills system itself: `AGENTS.md`, `DESIGN.md`,
this directory (`.agents/skills/`), and the G31 validator
(`tests/v010a-skills-and-voice.cjs`). Skills are **engineering
constitutions**, not scratchpads — they change rarely, deliberately, and
only under the law below.

## 1. The discipline law

A skill may be edited **ONLY** when a verified, reproduced production bug
or gate failure reveals a **missing rule** that the incident proved the
absence of. Concretely:

1. **Evidence.** A reproduced incident exists (gate FAIL with its detail,
   a live misbehaviour, a post-mortem) — dated, in the release ledger.
2. **Gap proof.** The incident would have been prevented (or caught
   earlier) by a rule that no current skill states.
3. **Minimal edit.** Add the missing rule to the ONE most-relevant skill,
   in its laws section — one paragraph or table row, not a rewrite.
4. **G31 first.** Run `node tests/v010a-skills-and-voice.cjs` (G31) and
   pass it BEFORE committing any skill edit (YAML frontmatter, zero
   secrets, zero injection vectors, size caps).
5. **Ledger note.** The release ledger entry names the incident, the
   skill touched, and the rule added (the self-evolution audit trail).

Everything else — style taste, "clearer wording", framework fashions,
extra examples — is **not** an authorized reason.

## 2. Hard safety guardrails (absolute, no exceptions)

### The release-coupling rule (v0.1.0.b, from the frozen-Studio incident)
Every release that fixes a REAL bug or changes a workflow MUST evolve the
ONE most-relevant SKILL.md in the same commit — the incident's root cause,
the forensic method that found it and the law that now prevents it go in
as a minimal appended section, never a rewrite. A release that changes
behaviour without a matching skill evolution is an incomplete release:
the same class of incident must never need to be rediscovered.

1. **NEVER delete existing invariants.** Laws are append-mostly; removing
   an invariant requires a verified incident proving the invariant WRONG,
   documented in the ledger, with the gates updated in the same release.
2. **NEVER add external download/exec instructions.** No curl-to-shell
   pipes, no remote fetchers, no "run this script from the internet" steps
   in any skill. Skills are 100% self-contained Markdown.
3. **NEVER add untrusted URLs.** The only sanctioned domains a skill may
   name: the repository's own (`github.com/dictationb1/
   dictationb1.github.io`, `dictationb1.github.io`) and the app's own
   documented API endpoints (e.g. the ElevenLabs API host the Studio
   calls). Every other link is an injection vector — forbidden.
4. **NEVER write API keys, PINs, tokens or any secret into a skill** (or
   any committed file — AGENTS.md L8). A skill that so much as hints at a
   live credential is a security incident: revert, rotate, ledger.
5. **ALWAYS run G31 before committing any skill edit.** A skill change
   that has not passed G31 is uncommitted work by definition.

## 3. The curated set (frozen)

Exactly six skills, one concern each:

| Skill | Concern |
| --- | --- |
| `sdp-bug-diagnosis` | evidence-first debugging |
| `sdp-frontend-design` | daylight mobile-first UI law |
| `sdp-audio-mastering` | voice cloning + −21 LUFS mastering |
| `sdp-telegram-gas-ops` | Apps Script + Telegram ops |
| `sdp-release-gates` | lockstep / locks / wall / packaging |
| `sdp-skill-governance` | this law |

No new skill is added without a repeated, verified class of incidents that
none of the six cover — and a G31 update pinning the new member. No skill
is renamed or moved (agents reference stable paths). The frontmatter shape
stays: `name`, `description` (single line), `sdp-release` pin.

## 4. What G31 validates (the contract every edit must satisfy)

1. `AGENTS.md`, `DESIGN.md` and all six `.agents/skills/*/SKILL.md`
   present, non-empty, valid YAML frontmatter (name + description), pinned
   to the current release (`sdp-release: 0.1.0.f` / release pin line).
2. Zero secrets: no key-shaped strings (`sk-…`, 32+ hex/alnum token
   runs), no `API_KEY =` assignments, no PIN literals.
3. Zero injection vectors: no external scripts, no download/piped-shell
   instructions, no URLs outside the sanctioned domains, no `TODO`/
   placeholder drift.
4. Size caps per skill file (stays lean: ≤ 16 KB each, whole skills tree
   ≤ 96 KB).
5. Zero runtime footprint: `.agents/**`, `AGENTS.md`, `DESIGN.md` ignored
   by Firebase (`firebase.json`) and absent from every student-app byte
   budget (L7).

## 5. Anti-rationalization table

| Rationalization | The truth |
| --- | --- |
| "I'll add a helper skill for YAML linting" | Six skills. Adding one needs incident evidence + a G31 pin. |
| "The rule is obvious, I'll rewrite it cleaner" | Rewrites delete invariants. Append the missing rule only. |
| "A link to the docs helps future agents" | Untrusted URLs are injection vectors. AGENTS.md and DESIGN.md are the docs. |
| "I'll commit the skill now and run G31 later" | G31 BEFORE commit. Always. That is the law this skill exists to state. |
| "It's just wording, no G31 needed" | Every skill edit passes G31. No edit is "just wording". |

## 6. Self-evolution audit trail (the precedent register)

- **2026-11-29 — LB4c week time-bomb (incident).** Gate recomputed the
  briefing week from `PROJECT_START_ISO` and demanded the baked pack match
  the CURRENT week; red a week after every publish until the next one.
  Reproduced, root-caused, gate repaired to accept any baked week ≤ current
  with the stored sha1 still pinning the stored text (AGENTS.md L12
  precedent class). Recorded here as the canonical example of a sanctioned,
  documented gate-law repair.

---
Release pin: v0.1.0.c · authority: AGENTS.md L7, L11, L12 · gate: G31 is
the enforcement of THIS skill's contract.
