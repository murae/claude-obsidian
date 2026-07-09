---
type: concept
title: "Loop Engineering"
address: c-000003
domain: agent-engineering
created: 2026-07-09
updated: 2026-07-09
tags:
  - concept
  - agent-engineering
  - loops
  - verification
  - memory
status: developing
related:
  - "[[DragonScale Memory]]"
  - "[[Compounding Knowledge]]"
  - "[[Persistent Wiki Artifact]]"
  - "[[LLM Wiki Pattern]]"
  - "[[concepts/_index]]"
sources:
---

# Loop Engineering

Loop engineering is the practice of designing a verifiable feedback loop for an agent, rather than hand-tuning a single prompt. Instead of prompt to output to human review to correction to next prompt, the human defines a goal a machine can check, and the agent runs act to verify to repeat on its own until the goal passes or a stop condition is hit. The bottleneck the pattern removes is the human sitting in the middle of every iteration.

This vault ships the pattern as the `verified-loop` skill and the `loop-verifier` agent. This page is the concept and its provenance.

> [!warning] Source quality
> The framing that prompted this page is a machine-translated marketing article on building loops with Fable 5 (a rewrite of Lance Martin's write-up cited under Primary Sources). Its core ideas are sound and match Anthropic's public guidance, but several of its specific factual claims are wrong or unverified. Corrections and confidence tags are in Extracted Claims and Primary Sources below. Tags: **[sourced]** = directly citable, **[derived]** = follows from sourced material, **[conjecture]** = reasoning without a specific source.

---

## The Durable Pattern

Four ideas carry the weight. These are well-grounded, independent of the marketing article.

1. **Verifiable goal.** "Done" must reduce to a command that returns pass or fail (tests pass, lint clean), not an opinion ("improve X"). If you cannot check it with a command, it is a wish. When acceptance has a subjective part, encode it as a concrete rubric, not vibes. **[derived from Anthropic guidance on grounding agents in tool feedback]**

2. **The doer does not judge.** Models grade their own work too kindly. Verification belongs to an independent context: a fresh-context subagent, or a separate evaluator model, that did not do the work. Anthropic's public guidance states the generator must never grade its own work, and its Fable 5 prompting guidance reports fresh-context verifier subagents tend to outperform self-critique. **[sourced]**

3. **Persistent memory.** A loop that forgets between sessions restarts from zero. Durable memory (what was tried, what a verifier confirmed, what is still open) lets knowledge compound. Promote a hypothesis to a "verified fact" only after a verifier confirms it, then reference the rule instead of re-deriving it. **[derived]** This is the same premise as [[DragonScale Memory]] and [[Compounding Knowledge]].

4. **Closed before open.** A closed loop has a defined goal, defined steps, a check at each step, and a stop point. An open loop takes a broad objective and lets the agent choose the path. Closed loops are reliable and stay in budget; open loops explore but burn tokens and drift without sharp gates. Start closed. **[conjecture: a practitioner heuristic, not a measured result]**

Boris Cherny (Claude Code) is quoted to the effect that "my job is to write loops." The shift from prompt engineering to loop engineering is a real change in emphasis in Anthropic's tooling, though "loop engineering" as a named term is community framing built on that guidance, not an official Anthropic methodology. **[sourced for the "my job is to write loops" fragment and the emphasis; the coined term is community usage]**

---

## The Loop

Every archetype shares one skeleton:

```
goal -> act -> verify -> correct -> repeat until done
```

The load-bearing word is verify. "Clean landing" is not a stop condition. "All /auth tests pass and lint is clean" is. The agent knows exactly when it is done, and the human is not in the middle.

### Six building blocks

Documented here (kept out of the skill procedure to keep it lean):

1. **Cadence and stop condition.** A goal that is true or false, plus a hard cap so the loop cannot run forever.
2. **Isolation (worktrees).** Parallel agents each in their own git branch and directory, so they do not step on each other.
3. **Skills as durable context.** Project knowledge written once and read each cycle (vision, architecture, rules), so the loop does not re-derive the whole project every pass.
4. **Connectors (MCP).** A loop that sees only the filesystem is small. Connectors let it read a tracker, query a database, open a PR, notify a channel.
5. **Verifier subagent.** An independent context that decides when the loop is done. Not the doer.
6. **Memory.** Plain files outside the conversation recording what was tried, what happened, what is still open.

### Four archetypes

- **Code**: read context, plan, edit, run tests, read errors, fix, stop when green.
- **Research**: define the question, gather sources, cross-check claims, synthesize when confidence crosses a threshold. (This vault ships it as `autoresearch`.)
- **Content**: topic and audience and goal, draft, an independent critic scores against success criteria, rewrite, publish when it clears the bar.
- **Sales/ops**: define the target, enrich, personalize, quality-review, escalate to a human. Any task where "done" can be reduced to a check.

---

## Real Primitives (verified)

The pattern maps onto tools that actually exist, as of July 2026:

| Primitive | What it is | Best for |
|---|---|---|
| Claude Code `/goal` **[sourced]** | Sets a completion condition. A separate fast model (defaults to Haiku) evaluates after each turn and returns yes/no plus a reason, looping until met or cleared. Requires Claude Code v2.1.139+. | Lightweight, in-session closed loops. Note: the evaluator judges only what is surfaced in the conversation and does not run tools, so it cannot catch check-gaming on its own. |
| Claude Managed Agents (CMA) **[sourced]** | Anthropic hosts the orchestration; managed or self-hosted sandbox runs tools. Outcomes defined by a required markdown rubric; a grader returns pass/fail feedback each iteration. `max_iterations` optional (default 3, max 20). | Long-running hosted tasks (hours), not minutes. |
| `verified-loop` + `loop-verifier` (this plugin) | In-session harness. After each iteration, dispatches an independent subagent that re-runs the acceptance command and audits the diff for check-gaming. | Loops where check-gaming is possible and you want the verifier to actually run tools and read the diff. |

---

## Extracted Claims (from the source article, checked)

Verified against live web on 2026-07-09 (events postdate the January 2026 model cutoff, so these rest on current web sources).

- **Fable 5 is a real model** (Anthropic, Mythos-class, released around 2026-06-09). **[sourced]**
- The material behind the article is **Lance Martin's (Anthropic) June 2026 experiments plus an official Fable 5 prompting guide**, not a formal study of the model's internals. The "Anthropic published a study on how Fable 5 works internally" framing overstates it. **[sourced correction]**
- **Parameter Golf is real, but it is OpenAI's challenge** (minimize held-out FineWeb loss with a model under 16MB, 8x H100, 10-minute training budget), not an Anthropic benchmark. The article misattributes it to Anthropic. The "~8 hours autonomous" figure is the ML-engineering agent's runtime in Martin's experiment, not a rule of the challenge. **[sourced correction]**
- **~6x pipeline improvement** of Fable 5 over Opus 4.7 on Parameter Golf: reported consistently in secondary write-ups of Martin's experiment. A single practitioner result, not a peer-reviewed or officially published benchmark. **[sourced, medium confidence]**

> [!gap] Unverified numbers
> The cross-session memory scores "Fable 5: 0.839, Opus 4.7: 0.700, Sonnet 4.6: 0.364" could not be confirmed from any independent source. The ordering is plausible; the exact values are not corroborated. Separately, an independent academic Continual Learning Bench (arXiv 2606.05661, Berkeley/Snorkel) reports different metrics, does not feature Fable 5, and argues agents mostly "confuse memory with learning", which is in tension with the marketing framing. **[conjecture / unverified]**

> [!gap] Distorted figure
> The "73%" figure is real but attached to a different metric: verifier subagents in an independent context caught roughly 73% of seeded issues, versus 7 to 33% for self-critique in the same context. The article's "verifies 73% of its own diagnoses into reusable rules, vs Opus 4.7 at 17%" reframes and distorts this; the 17% attribution is not independently confirmed. **[partially sourced, reframed]**

---

## Implications for This Vault

- The `verified-loop` skill implements the durable pattern (verifiable goal, doer does not judge, honest failure, wiki-backed memory) and deliberately quarantines the unverified marketing claims here rather than building against them.
- Memory reuses existing machinery: `wiki/questions/Loop: <goal>.md` for the Tried / Verified facts / Open triad, `wiki/log.md` for the chronological record, `wiki/hot.md` for live state. No new memory format was invented.
- The vault itself is a loop's long-term memory across sessions, which is the one place loop engineering and the LLM Wiki pattern reinforce each other.

---

## Primary Sources

- Fable 5 announcement: https://www.anthropic.com/news/claude-fable-5-mythos-5
- Fable 5 / Mythos 5 model docs: https://platform.claude.com/docs/en/about-claude/models/introducing-claude-fable-5-and-claude-mythos-5
- Claude Code `/goal`: https://code.claude.com/docs/en/goal
- Claude Managed Agents overview: https://platform.claude.com/docs/en/managed-agents/overview
- Managed Agents (defining outcomes / rubrics): https://platform.claude.com/docs/en/managed-agents/define-outcomes
- Managed Agents (engineering): https://www.anthropic.com/engineering/managed-agents
- Lance Martin, "Designing loops with Fable 5" (primary source for the 6x and 73% figures; returned 403 to automated fetch, corroborated via secondary reporting): https://x.com/RLanceMartin/article/2064397389189071163
- OpenAI Parameter Golf (the misattributed challenge): https://openai.com/index/parameter-golf/ ; https://github.com/openai/parameter-golf
- Continual Learning Bench (independent academic, different metrics): https://arxiv.org/abs/2606.05661

---

## Connections

See [[DragonScale Memory]] for this vault's memory-layer architecture, which is the substrate a long-running loop writes to.
See [[Compounding Knowledge]] for why persistent memory is the precondition for a loop that improves across sessions.
See [[Persistent Wiki Artifact]] for the durable-Markdown-as-memory idea the loop's memory relies on.
See [[LLM Wiki Pattern]] for the broader pattern this composes with.
