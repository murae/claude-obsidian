---
type: meta
title: "Hot Cache"
updated: 2026-07-09T05:30:00
tags:
  - meta
  - hot-cache
status: evergreen
related:
  - "[[index]]"
  - "[[log]]"
  - "[[Wiki Map]]"
  - "[[Loop Engineering]]"
  - "[[DragonScale Memory]]"
---

# Recent Context

Navigation: [[index]] | [[log]] | [[overview]]

## Last Updated

2026-07-09: Shipped the **loop-engineering** distillation. A machine-translated "loops with Fable 5" marketing article was fact-checked (groundwork workflow) and split into a durable pattern plus an operational skill. New: `wiki/concepts/Loop Engineering.md` (address c-000003, honestly sourced), the `verified-loop` skill (`skills/verified-loop/SKILL.md` + `references/loop.md`), the independent `agents/loop-verifier.md` (read + Bash only), and `commands/verified-loop.md`. The skill implements: verifiable goal (a command returns pass/fail), doer does not judge (dispatch loop-verifier in an independent context), persistent memory (Tried / Verified facts / Open in a `wiki/questions/Loop: <goal>.md` page), and honest failure (declare UNMET at the cap, never fake a pass).

## Key Recent Facts

- Fable 5, Claude Code `/goal`, and Claude Managed Agents are all real (verified against official docs). Parameter Golf is OpenAI's challenge, misattributed in the article. The memory scores 0.839/0.700/0.364 are unverified; the 73% figure is real but reframed. All corrections are quarantined in [[Loop Engineering]], not built against.
- Naming: skill is `verified-loop`, not `loop`, to avoid clashing with the harness runtime `/loop` interval runner. This is iterate-until-verified, not a scheduler.

## Recent Changes

- Created: [[Loop Engineering]] (concept), verified-loop skill, loop-verifier agent, verified-loop command
- Updated: CLAUDE.md Plugin Skills table, wiki router Operations table + footer skip list, index.md (Total pages 34 to 35), concepts/_index.md (new Agent Engineering section), .raw/.manifest.json address_map

## Plugin State

- **Version**: 1.7.0 (verified-loop skill shipped this cycle; plugin.json + marketplace.json synced, CHANGELOG [1.7.0] added, release notes at docs/releases/v1.7.0.md). No git tag created locally; user controls tag + push timing.
- **Skills**: 12 (wiki, wiki-ingest, wiki-query, wiki-lint, wiki-fold, save, autoresearch, canvas, defuddle, obsidian-bases, obsidian-markdown, verified-loop)
- **Agents**: 3 (wiki-ingest, wiki-lint, loop-verifier)
- **Scripts**: `allocate-address.sh`, `tiling-check.py`, `boundary-score.py` (opt-in). verified-loop ships NO scripts by design.
- **DragonScale**: all four mechanisms shipped, opt-in. Address counter at 4 (c-000003 assigned to Loop Engineering).
- **Hooks**: 4 (SessionStart, PostCompact, PostToolUse auto-commit on Write|Edit, Stop).

## Style Preferences

- No em dashes (U+2014) or `--` as punctuation. Periods, commas, colons, parentheses. Hyphens in compound words are fine.
- Short and direct responses. No trailing summaries.
- Parallel tool calls when independent.

## Active Threads

- Work is on branch `claude/fable-5-loop-engineering-h6at8u`, draft PR #2 (open, mergeable-clean, no CI configured, no review comments). Session is subscribed to PR activity with a ~1h self check-in loop.
- v1.7.0 release bookkeeping done this cycle: plugin.json + marketplace.json to 1.7.0, CHANGELOG [1.7.0], docs/releases/v1.7.0.md, README (12 skills, skills table, tree). No git tag created; user controls tag + push timing.
- Remaining optional follow-up: a worked end-to-end example loop.
