---
description: Run a task as a closed, self-verifying loop. Define a verifiable goal, then act, verify with an independent subagent, and repeat until the goal passes or a hard iteration cap is hit.
---

Read the `verified-loop` skill. Then run the loop.

Before starting, read `skills/verified-loop/references/loop.md` to load the stop conditions, verifier policy, and memory schema.

Usage:
- `/verified-loop [goal]`: run a loop toward the given goal. If the goal is not already a command that returns pass or fail, first rewrite it as one (or as a concrete rubric) and confirm the acceptance condition before iterating.
- `/verified-loop`: ask "What is the goal, and what command tells us it is met?" Do not start looping without a verifiable acceptance condition and a hard iteration cap.

Non-negotiables:
- The doer does not judge. After each iteration, dispatch the `loop-verifier` subagent to verify in an independent context. Do not accept a pass you graded yourself.
- Always set a stop condition (max iterations, default 8). On reaching it without a pass, declare the goal UNMET, record Open items to memory, and stop. Never fabricate a pass or weaken the acceptance condition.

This is iterate-until-verified, not a scheduler. For a wall-clock cadence ("every N minutes"), that is the harness `/loop`, a different tool.

After the loop ends, if a wiki vault is present, update the loop memory page `wiki/questions/Loop: [goal].md`, prepend an entry to `wiki/log.md`, and refresh `wiki/hot.md`. Report the result (PASS in N iterations, or UNMET at the cap), how it was verified, and the open items, not the play-by-play.
