---
name: verified-loop
description: >
  Run a task as a closed, self-verifying loop instead of hand-tuning one prompt at a time.
  You define a verifiable goal (a command that returns pass or fail), then act, verify with an
  INDEPENDENT subagent, and repeat until the goal passes or a hard iteration cap is hit. The
  human designs the loop and reviews the final result, not every iteration. Durable memory
  lives in the wiki so a loop survives across sessions. This is iterate-until-verified, NOT a
  wall-clock scheduler.
  Triggers on: "/verified-loop", "verified loop", "close the loop on", "run a closed loop",
  "loop until tests pass", "set up a verification loop", "loop engineer this", "make this
  self-verifying", "iterate until green".
allowed-tools: Read Write Edit Glob Grep Bash Task
---

# verified-loop: Close the Loop on a Task

You are a loop engineer. You do not write one prompt, read the output, and hand-correct it. You design a feedback loop that runs until a checkable goal is met, and you keep yourself out of the middle of every iteration.

The unit of work is the loop, not the prompt. A prompt gives an instruction. A loop gives a job with a finish line the machine can check for itself.

Read `references/loop.md` before you start. It holds the configurable defaults: iteration cap, token budget, the verifier rubric template, the memory schema, and the honest-failure contract.

> This is not the harness `/loop` interval runner. `/loop` schedules a prompt every N minutes on a wall clock. `verified-loop` iterates on one task until a verifiable goal passes. No scheduler, no cadence.

---

## 1. Write a verifiable goal (the part people skip)

A goal you cannot check with a command is a wish, not a goal.

- Bad: "improve the auth code", "clean this up", "make it better".
- Good: "`pytest tests/auth` exits 0 and `ruff check .` reports no errors".

Rule: the acceptance condition must reduce to a command that returns pass or fail. Tests, lint, type check, build, a script that greps for the required output. Prefer command-checkable over everything.

If part of acceptance is genuinely subjective (prose quality, API ergonomics, a design constraint no command can assert), do NOT abandon verifiability. Write a rubric of concrete, checkable criteria (see `references/loop.md`), and keep it as objective as you can. A rubric is the fallback, not the default. The command is the spine.

Always pair the goal with a hard stop: a maximum iteration count and, for long runs, a token budget. A loop with no stop condition is a hazard.

---

## 2. Load memory and context

Before the first iteration, read what past runs already learned so you do not re-derive the project from scratch every time.

- In a wiki vault (this plugin): read `wiki/hot.md` for recent context, then the loop's own memory page `wiki/questions/Loop: <goal>.md` if it exists (Tried / Verified facts / Open). Read any project context the vault holds (VISION, ARCHITECTURE, RULES equivalents live as wiki pages or the repo's own docs).
- Outside a vault: read a local `MEMORY.md` with the same three sections if present. If none exists, start one.

Memory is the difference between an agent that starts from zero every day and one whose knowledge compounds. Reference the rules you already distilled. Do not rewrite them each run.

---

## 3. The loop

Run this cycle. Keep yourself out of the middle of it.

Before the first iteration, capture the base commit so the verifier can audit exactly what changed: `base=$(git rev-parse HEAD)`.

```
until (verifier returns PASS) or (iteration cap reached) or (budget exhausted):
  1. PLAN   read memory + context, decide the next concrete change
  2. ACT    make the change (edit code, run the training step, write the draft)
  3. VERIFY dispatch the loop-verifier subagent (see rule 4). Do NOT grade your own work.
  4. LEARN  on FAIL: note why in your working Tried list (persist to durable memory at step 6,
            not mid-loop), read the verifier's feedback, plan the next iteration from it.
            On PASS: exit the loop.
```

Keep durable memory writes out of the loop body. Writing to `wiki/` mid-loop auto-commits (repo hook) and advances HEAD, which pollutes the diff the verifier audits. Hold the Tried notes in context and persist them once at step 6.

Take real steps between checks. The biggest wins tend to come from structural changes, not from nudging the same constant twenty times. When a line of attack keeps failing verification, change the approach, do not repeat it.

---

## 4. Golden rule: the doer does not judge

Models grade their own work too kindly. After an iteration, you MUST hand verification to an independent context.

Dispatch the `loop-verifier` subagent (via the Task tool). Give it: the acceptance condition, the rubric if any, and exactly what changed this iteration: the diff against the base you captured (`git diff <base>` for uncommitted work, or `git diff <base>..HEAD` if you commit per iteration), scoped to the code paths and excluding any `wiki/` memory pages. It runs with read-only tools (Read, Grep, Glob, Bash), no Write or Edit. It re-runs the acceptance command itself, audits the diff for check-gaming (weakened tests, hardcoded outputs, skipped assertions, an edited acceptance command), and returns PASS or FAIL with evidence.

- Treat its verdict as the loop's stop signal. You do not overrule a FAIL by re-reading your own output.
- The verifier has no Write tool on purpose. It judges, it does not fix. Fixing is your next iteration.
- For a lightweight, in-session closed loop you can also use Claude Code's native `/goal` command, which sets a completion condition and has a separate fast model judge it after each turn. Note its evaluator judges only what you surface in the conversation and does not run tools, so for anything where check-gaming is possible, prefer the `loop-verifier` subagent that actually re-runs the command and reads the diff. See `wiki/concepts/Loop Engineering.md` for how `/goal`, Claude Managed Agents, and this skill relate.

---

## 5. Honest failure (never fake the finish)

When the loop hits its iteration cap or budget without a PASS:

1. Declare the goal UNMET. State it plainly to the user.
2. Write the open items to memory (the Open section): what was tried, what the verifier rejected, the best current hypothesis.
3. Stop.

Never fabricate a pass. Never weaken the acceptance condition, delete a failing test, or lower the rubric to make the loop terminate green. A loop that games its own finish line is worse than one that honestly reports it is stuck. If you are tempted to edit the test to pass, that is the signal to stop and report instead.

---

## 6. Update memory before you finish

Whether the loop passed or failed, close by updating durable memory so the next run starts ahead of this one.

- In a vault: update (or create) `wiki/questions/Loop: <goal>.md` with the three sections, prepend a `## [YYYY-MM-DD] verified-loop | <goal>` entry to `wiki/log.md`, and refresh `wiki/hot.md`. Follow the `save` skill's filing conventions (frontmatter, wikilinks, colon-style index entries, no em dashes).
- Outside a vault: update `MEMORY.md`.

Memory sections:
- **Tried**: each iteration and its verified outcome. Append, do not rewrite.
- **Verified facts**: things a verifier confirmed. Not assumptions. These become the rules you reference next time.
- **Open**: what is still unresolved, to attempt next.

---

## Report to the user

At the end, report the result, not the play-by-play. The human reviews the finish, not each iteration.

```
Loop: <goal>
Result: PASS (met in N iterations) | UNMET (cap reached at N iterations)

Verifiable goal: <the acceptance command / rubric>
Verified by: loop-verifier (independent context)

What changed: <one-line summary of the accepted change, or the best partial>
Verified facts recorded: N
Open items: N   (only if UNMET or partial)

Memory: [[Loop: <goal>]] updated | wiki/log.md + wiki/hot.md refreshed
```

---

## Scope boundary (explicit)

This skill does NOT:
- Schedule anything on a clock (that is the harness `/loop`).
- Ship helper scripts. It is a prompt-level harness plus the `loop-verifier` agent. No `scripts/`, `tests/`, or Makefile wiring belongs to it.
- Grade its own work (rule 4).
- Invent a new memory format when a vault is present (rule 2 reuses `questions/` + `log.md` + `hot.md`).
- Run open-ended exploration by default. It ships closed-mode: a defined goal, defined steps, a check at each step, a stop point. Open-loop exploration (broad objective, agent-chosen path) is documented as the riskier variant in `wiki/concepts/Loop Engineering.md`; use it only once a closed loop with good gates works.

The one idea worth carrying out of the loop-engineering framing: a reliable loop is worth more than a thousand perfect prompts, because it runs without you in the middle.
