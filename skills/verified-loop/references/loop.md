# Loop Program

This file configures the verified-loop skill. Edit it to match your project and risk tolerance. The skill reads it before every run.

It is the analogue of `skills/autoresearch/references/program.md`: a small, user-owned config that keeps the loop from re-deriving its own rules each run.

---

## Acceptance Condition

Every loop needs one. State it as a command that returns pass or fail.

- Default form: a shell command whose exit code is the verdict. `pytest tests/ && ruff check .` passes only if both exit 0.
- The acceptance command is sacred. The loop may never edit it, weaken it, or narrow its scope to reach a pass. Changing the bar is not progress.
- If you cannot express acceptance as a command, write a rubric (below) and keep the command for the part that can be checked.

---

## Rubric (only when a command is not enough)

Use a rubric when acceptance has a genuinely subjective component. Keep each criterion concrete and checkable by a reader, not a matter of taste.

Template (one criterion per line, each independently gradable):

```
- [ ] The public API adds no new required parameter to existing callers.
- [ ] Every new function has a docstring stating inputs, outputs, and failure mode.
- [ ] No file exceeds 300 lines after the change.
- [ ] The change touches only the files listed in scope; no drive-by edits.
```

The loop-verifier judges each criterion as met or not met with a reason. A rubric criterion is not a vibe. If you cannot say what would make it fail, it is not a criterion.

---

## Stop Conditions

A loop with no stop is a hazard. Always set both where relevant.

- Max iterations: **8** (default). Raise for hard tasks, but never remove.
- Token budget: optional. For long autonomous runs, set a ceiling; when it is reached, stop and report.
- Wall-clock: not managed here. If you need a scheduled cadence, that is the harness `/loop`, a different tool.

On reaching a stop condition without a PASS: declare the goal UNMET, write Open items to memory, and stop. Never fabricate a pass.

---

## Verification Policy

- Doer does not judge. After every iteration, dispatch the `loop-verifier` subagent (independent context, read-only tools: Read, Grep, Glob, Bash, no Write or Edit).
- The verifier re-runs the acceptance command itself and audits the diff for check-gaming (weakened or deleted tests, hardcoded outputs, loosened assertions, an edited acceptance command, swallowed errors, silently narrowed scope).
- PASS requires: acceptance command passes in the verifier's clean run, no check-gaming in the diff, every rubric criterion met.
- A single verifier is enough for a command-checkable goal. For high-stakes or subjective acceptance, dispatch two or three verifiers with distinct lenses (does it reproduce, is it gamed, does it meet the rubric) and require a majority PASS.

---

## Memory Schema

Durable memory is what makes a loop compound across sessions. Three sections.

```
## Tried
- [YYYY-MM-DD, iter N] <what was changed> -> <verified outcome: PASS/FAIL + one line>

## Verified facts
- <a fact a verifier confirmed. Not an assumption.>

## Open
- <what is still unresolved, to attempt next>
```

Rules:
- **Tried** is append-only. Do not rewrite history.
- **Verified facts** holds only what a verifier confirmed. Promote a hypothesis here only after it survives verification. This is the difference between noting a bug and turning it into a reusable rule.
- **Open** is the to-do frontier for the next run.
- In a wiki vault, this memory lives in `wiki/questions/Loop: <goal>.md`, mirrored into `wiki/log.md` (append at top) and `wiki/hot.md` (overwrite). Outside a vault, a local `MEMORY.md`.

Read memory before starting. Update it before finishing. Reference the rules, do not rewrite them.

---

## Mode

- **closed** (default): defined goal, defined steps, a check at each step, a stop point. Reliable, improves each pass, stays inside a normal budget. Start here.
- **open**: broad objective, agent chooses the path. Powerful for exploration, but burns tokens and, without sharp gates, drifts. Only move to open mode after a closed loop with good gates works. Documented in `wiki/concepts/Loop Engineering.md`.

---

## Loop Archetypes (starting shapes)

All share one skeleton: goal, act, verify, correct, repeat until done. Pick the closest and specialize the acceptance condition.

- **Code**: read context, plan a change, edit, run tests, read errors, fix, stop when the suite and lint are green.
- **Research**: define the question, search, summarize, cross-check each claim against a source, stop when confidence crosses a threshold. (This vault already ships this as `autoresearch`.)
- **Content**: topic + audience + goal, draft, an independent critic scores against success criteria, rewrite, publish when it clears the bar.
- **Ops/other**: any task where "done" can be reduced to a check someone other than the doer can run.

---

## Notes

- This program file is prose the skill reads, not executable config. There is no parser and no schema validation. Keep it short and unambiguous.
- Related real primitives, compared in `wiki/concepts/Loop Engineering.md`: Claude Code `/goal` (native, lightweight, evaluator judges the conversation), Claude Managed Agents (hosted, rubric + max_iterations for long runs), and this in-session harness with the `loop-verifier` subagent.
