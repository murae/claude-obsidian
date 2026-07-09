---
type: meta
title: "Hot Cache"
updated: 2026-07-09T00:00:00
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

- **Version**: 1.6.0 (a new skill was added this session; a minor version bump to 1.7.0 + release notes is a pending follow-up, not yet done)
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

- Work is on branch `claude/fable-5-loop-engineering-h6at8u`; a draft PR will be opened.
- Pending follow-ups if desired: bump plugin.json + marketplace.json to 1.7.0 with release notes, and add a worked end-to-end example loop.
