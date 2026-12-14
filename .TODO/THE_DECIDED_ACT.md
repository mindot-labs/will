# The decided act

> **Standing:** DESIGNED · 2026-12-14 · all five fixes and the two run-4 faults built in will#226, unreleased; gated by tests, every rule line mutation-checked; seen working on one live run (Lora, DeepSeek, n=1)

> Found live: Lora on DeepSeek, three runs on 2026-12-14 (Will `main` with
> ONTOLOGY P0–P5). Nothing here comes from P0–P5; each gap is older. Each is a
> decision the mind made that never became the act it decided, and in every case
> the mind was not told. This doc is the design; the fixes ship in one PR.

The common shape: a decided act travels executive → (ideomotor | plan | deliberation)
→ affordance field → selector → motor → host or audition. Four hops on that road
dropped part of the decision silently. A mind reasons from what it is told came of
its acts (`## What Became Of What I Did`), so a silent drop is worse than a refusal:
she plans on top of an act that never happened.

## 1. An innate stance the mind names is never willed

**Seen.** She decided `check-time` 14 times in run 3 (8 in run 2) and it never
reached the host. "check-time has been in my plans six times and never dispatched."

**Cause.** `buildIdeomotorIntents` (`executive.engine/commands.ts`) wills only
host abilities (`source: 'external'`). Every innate name hits
`if( !INNATE_SCHEMA_BY_ID.has( t ) ) unresolved.add(…); continue` — no intent, no
report. 4c9e37b (v0.9.0) named the stances in the output schema so the mind could
use them, and kept them out of `unresolved`, but never made naming one do
anything. The floor copy of `check-time` competes unwilled, and one winner per
tick goes to the willed GitHub reads.

**Fix.** An innate stance the executive names is willed like a host ability: an
`ideomotor.intent` for that schema. One that binds anything (`inspect` binds a
percept) needs a target the mind knows, as `towardReferent` already demands of
host abilities; willed toward nothing it is reported, never enacted blind.
It still only enters the competition — the selector decides.

## 2. A plan step cannot carry its arguments

**Seen.** 7 GitHub calls in run 3 went out as `list_commits (no args)` and failed
on missing owner/repo. Every one was plan-1's frontier step.

**Cause.** `PlanStep` has no args; the planning engine copies named fields and
drops anything else; `plan.frontier.ts` writes `parameters: {}`. A plan prior is
admitted at willed salience and weighted like will (`plan: 0.30, will: 0.30`), so
an empty step can beat the willed intent that has the args. Its failure feeds the
plan's retry, which re-projects the same empty step.

**Fix, root.** `PlanStep.args`: the executive may give a step its args exactly as
it gives an action its args; the planning engine keeps them (create, revise,
persist, restore); the prior carries them. The `[PLANS]` format shows `args`.

**Fix, the check.** An affordance whose schema `requires` specifics its
parameters do not hold is not `available` (synthesizer `_build`). Whatever
source built it — plan, ideomotor, entity-bound — it cannot win the selector.
It carries what it is `lacking`, kept apart from unmet preconditions: in
`## Abilities Available Now` an ability lacking only its specifics is still one
she has (she supplies them by willing it), never "not available to me". Read as
unavailable, a person-bound tool with a required arg would never be willed again.
The motor refuses the same thing at dispatch, as a failed outcome that names
what was missing, because a composite's sub-intents never pass the selector.
Test: if either broke, an act would reach a host without what it cannot be done
without.

## 3. A deliberating facet's words are dropped

**Seen.** Run 3, t162: facet-1 deliberated, was offered `reach-out` toward
Fabrice, chose it, and wrote the full dated report in `args.content`. Nothing was
sent. The outreach pass, given no gist, saw "Okay" and said "Nothing to add".

**Cause.** `extractChosen` (`agency/engines/deliberation.engine.ts`) keeps only
the action `type`; `_commit` takes parameters from the candidate. The facet's
args — words or ability args — never reach the intent.

**Fix.** Deliberation keeps the chosen act's args. Choosing to speak (an innate
schema whose mode is `communicate`), its words become `gist` (the master's rule:
the outreach pass authors in the conversation's voice; what the deciding mind
wrote is its direction, `commands.ts` "it lands in `gist`, never `content`").
Any other act keeps its args whole — a tool's own `body` is the tool's. One
split (`splitDecidedArgs`) serves the master and the facet.

## 4. An outreach turned away is never asked again

**Seen.** Run 3, 14:22:00: `already composing an outreach to ke:1sqlkux — not
opening a second`, then `[motor] outreach authoring never ran for "reach-out"`.

**Cause.** The audition's in-flight guard returns `{ bubbles: [] }` with neither
`answered` nor `withheld`. The motor logs and holds the intent `awaiting`, but
`_deliver` only runs for `selected` intents or ones with authored words, so
nothing asks again — although both comments promise it "comes back round". After
15 ticks the sweep writes it as a **failed** time-out.

**Fix.** The audition says why no pass ran (`OutreachResult.deferred`, only for
the in-flight guard). The motor asks again for that one alone — a dead author
or a full budget asked every tick is the nineteen-pass loop `answered` closed —
and asks after the await clock, never before it, so the clock still writes it
off on time.

## Checks

`tests/unit/agency.the-decided-act.test.ts` (and `outreach.duplication` for the
audition's flag). Every rule line was mutated in a worktree; all 40 mutants
killed. One clause with no rule behind it (`isArgs` refusing an empty object)
was removed rather than tested.

## 5. "I chose not to" does not say what

**Seen.** The withheld record reads `⊘ chose not to **reach-out** — I considered
speaking and chose not to.` No one, no words. Beside her own earlier reasoning
("[Report] …"), she concluded "The report to Fabrice is out… Delivered".

**Fix.** A recent act names whom it was toward (the name the mind learned, never
an id), and a withheld outreach says what was on her mind. The section stays a
statement of fact, no instruction (build cogs, not behaviours).

## Found on the live run that checked these (run 4)

Run 4 (same host, same model, this branch) showed every fix above land:
`check-time` chosen 20 times and reconciled, no GitHub call without its args (7
in run 3), the dated report sent to Fabrice, turned-away outreach asked again
and never stranded. It also surfaced two older faults, fixed here:

- **An introspection block read whole.** DeepSeek left `identifiedBiases` out;
  the parser handed the block on as it came and `introspection.engine.ts` threw
  on `.length`. The parser now reads it into the shape its type promises (lists
  of text, a one-string answer as a list, an absent explanation as `''`).
- **Her own anchor offered as a name.** The synthesizer fell back from a learned
  name to the mind's anchor (`ke:1nfojcb`), and the motor and `enact` did the
  same — the outreach pass was told to reach out to "ke:1nfojcb". A name is now
  the learned one, else the host's own id (ONTOLOGY P3), else "someone"; the
  anchor travels as the target, never as what to call them.

## Not in scope

- Learned composites can still expand an external step with empty parameters;
  the motor check (§2) now refuses it with a reason. Binding step params is
  separate work.
- `paramPriors` are never learned (no writer of `agency.outcome.params`).
- The host's `inspect` sees only Discord; the mind aims it at GitHub entities.
- A described world for Lora (home channel, the team) — a host change.
- Two known-entities for one person (`Fabrice`, `fabrice8`).
