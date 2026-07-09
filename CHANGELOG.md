# Changelog

All notable changes to claude-obsidian. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## [1.7.0] - 2026-07-09

### Added

- **`verified-loop` skill** (`skills/verified-loop/SKILL.md` + `references/loop.md`): a closed, self-verifying task loop. The goal must reduce to a command that returns pass or fail (a concrete rubric is the explicit fallback). The loop acts, verifies with an independent subagent, and repeats until the goal passes or a hard iteration cap is hit. On the cap without a pass it declares the goal UNMET and stops; it never fabricates a pass or weakens the acceptance condition. Durable memory reuses the vault (`wiki/questions/Loop: <goal>.md` for Tried / Verified facts / Open, plus `log.md` and `hot.md`), with a local `MEMORY.md` fallback outside a vault.
- **`loop-verifier` agent** (`agents/loop-verifier.md`): the independent verifier. Read-only tools (Read, Grep, Glob, Bash), no Write or Edit, so it cannot grade-by-doing or trip the auto-commit hook. It re-runs the acceptance command in a clean context and adversarially audits the diff for check-gaming (weakened or deleted tests, hardcoded outputs, loosened assertions, an edited acceptance command).
- **`commands/verified-loop.md`**: thin `/verified-loop` slash-command wrapper.
- **`wiki/concepts/Loop Engineering.md`** (address `c-000003`): the concept with provenance, following the vault's `[sourced]`/`[derived]`/`[conjecture]` discipline. It quarantines the source article's unverified claims (corrects Parameter Golf as OpenAI's challenge, flags the memory scores as unverified) while grounding the pattern in Anthropic's public guidance and the real `/goal` and Claude Managed Agents primitives.

### Changed

- `CLAUDE.md` Plugin Skills table, `skills/wiki/SKILL.md` Operations routing table and Community Footer skip list, `wiki/index.md`, `wiki/concepts/_index.md`, `wiki/log.md`, `wiki/hot.md`, and `.raw/.manifest.json` `address_map` updated for the new skill and concept page.
- Version synced to 1.7.0 across `plugin.json` and `marketplace.json`.

### Not in this release

- No helper scripts for `verified-loop` by design (unlike the DragonScale mechanisms). It is a prompt-level harness plus the verifier agent.
- Open-loop (exploratory) mode is documented in the concept page as future work; the skill ships closed-mode only.

## [1.6.0] - 2026-04-24

### Added (DragonScale Mechanism 4, opt-in)

- **Boundary-first autoresearch**: `scripts/boundary-score.py` computes `(out_degree - in_degree) * recency_weight` across the wikilink graph and emits top-K frontier pages. `/autoresearch` invoked without a topic now offers the top-5 frontier pages as research candidates when the vault has adopted DragonScale.
- `tests/test_boundary_score.py` — 35 unit tests covering frontmatter parsing, recency weight, wikilink extraction (with code-block guard), graph construction, scoring, CLI interface.
- `make test-boundary` target + integration into `make test`.

### Changed

- `skills/autoresearch/SKILL.md` — new Topic Selection section with three paths: explicit (A), boundary-first (B, opt-in), user-ask (C, default without DragonScale).
- `commands/autoresearch.md` — no-topic usage documented for both modes.
- `wiki/concepts/DragonScale Memory.md` — Mechanism 4 flipped from NOT IMPLEMENTED to shipped; exact scoring formula and "what is NOT included" callout added. Version bumped to v0.4.
- Version synced to 1.6.0 across plugin.json and marketplace.json.

## [1.5.1] - 2026-04-24 (Phase 3.6 hardening)

### Fixed

- `scripts/tiling-check.py`: `--report PATH` now resolved against VAULT_ROOT and rejected if it escapes (security: prevents hostile or accidental writes outside the vault).
- `.vault-meta/legacy-pages.txt`: rollout baseline corrected from 2026-04-24 to 2026-04-23 (matches earliest addressed page in the seed vault).
- `AGENTS.md`: wiki-fold listed in the skills table; stale claim that "all skills use only name/description" narrowed to newer skills (older skills still carry allowed-tools for Claude Code compatibility).
- `skills/wiki-ingest/SKILL.md`: resolves the internal contradiction between "immutable .raw/" and "maintain .raw/.manifest.json" — user-dropped source documents remain immutable; only the manifest is wiki-ingest-maintained.
- `docs/install-guide.md`: version 1.2.0 -> 1.5.0 with a DragonScale optional-install callout.

## [1.5.0] - 2026-04-24

### Added (DragonScale Memory extension, opt-in)

- **Mechanism 1 — Fold operator** (`skills/wiki-fold/`): extractive, structurally-idempotent rollups of `wiki/log.md` entries into per-batch meta-pages under `wiki/folds/`. Dry-run via stdout by default (does not trigger PostToolUse auto-commit hook); commit mode explicit.
- **Mechanism 2 — Deterministic page addresses** (opt-in): `scripts/allocate-address.sh` flock-guarded atomic allocator; new `address: c-NNNNNN` frontmatter convention; re-ingest idempotency via `.raw/.manifest.json address_map`. `wiki-ingest` and `wiki-lint` skills feature-detect DragonScale setup.
- **Mechanism 3 — Semantic tiling lint** (opt-in): `scripts/tiling-check.py` uses local `nomic-embed-text` via ollama to flag candidate duplicate pages by cosine similarity. Banded thresholds (error/review/pass) documented as conservative seeds with manual calibration procedure.
- `wiki/concepts/DragonScale Memory.md` — full design spec (v0.3) with four mechanisms, scope boundary, and primary-source citations.
- `bin/setup-dragonscale.sh` — idempotent installer that provisions `.vault-meta/` counter, thresholds, and legacy-pages manifest.
- `tests/` — shell + python test suite for the allocator and tiling-check. Run via `make test`.
- `Makefile` — developer targets (`test`, `setup-dragonscale`, `clean-test-state`).

### Changed

- `hooks/hooks.json` PostToolUse now stages `.vault-meta/` in addition to `wiki/` and `.raw/` so DragonScale runtime state is captured by the auto-commit hook.
- `skills/wiki-ingest/SKILL.md` and `skills/wiki-lint/SKILL.md` gained opt-in DragonScale sections behind feature-detection guards; original behavior unchanged for vaults that have not run `setup-dragonscale.sh`.
- `agents/wiki-ingest.md` explicitly forbids parallel sub-agents from calling the allocator (single-writer rule for address assignment).
- `agents/wiki-lint.md` extended to describe Address Validation and Semantic Tiling checks.
- Stale `allowed-tools` frontmatter removed from `wiki-ingest` and `wiki-lint` SKILL.md (kepano convention: only `name` and `description`).
- Version strings synced across `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, and documentation.

### Security

- `scripts/tiling-check.py` locks `OLLAMA_URL` to localhost by default. Remote endpoints require `--allow-remote-ollama`. Symlinks and vault-root escapes are rejected before any read.

### Not in this release

- **Mechanism 4 — Boundary-first autoresearch**: documented in the spec as a future proposal; no code shipped. `skills/autoresearch/SKILL.md` unchanged.

## [1.4.3] - prior

Previous state. See git log for details.
