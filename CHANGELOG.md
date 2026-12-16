# Changelog

## Unreleased

- **Energy is what the body has.** `energy: { body?, collapse? }`. A Will that
  declares a body's reserves (`body: { reserves: { battery: 0.8 } }`) feels
  100 × the lowest of them, read through the stem's door on a new `body`
  channel (`will.body(...)`, `stem.reportBody`), applied at the next tick and on
  the replay tape. Resting saves its effort but restores nothing. A Will with
  no body holds at full and never collapses; this is now the default. `body:
  'simulated'` keeps the countdown, which rest and sleep refill, and `collapse`
  (`true`, `false`, or `{ minGapSeconds }`) says whether it may collapse into
  forced rest. A rest or sleep now stands the master down for a span (as long
  as the body asks, or the `seconds` it names), and a forced rest yields to a
  pending instruction, to a message addressed to the Will and to what a facet
  handed up. Low energy no longer bypasses the executive interval: a fall into
  critical is said once (`energy.level.critical`), by salience. The prompt says
  the level, the reserve that sets it and what restores it; the cost table is
  gone. An effector's ack may name only a declared reserve (`{ battery: 0.8 }`):
  any other metric is refused and logged, by either ack path. **Breaking:** a
  Will that relied on the countdown must say `energy: { body: 'simulated' }`.
- **A Will feels its budget.** `budget: { usdPerDay, spentUsd? }` gives it a
  day's dollars, the day UTC's. The stem counts each priced call to the day and
  sends the band it reaches through its door, on a new `budget` channel, so it
  is on the replay tape: from 80% the deliberate threshold rises by 0.15; from
  90% by 0.3 and the executive interval doubles; at 100% no master's or facet's
  call is made, an open conversation included, until 00:00 UTC. Regulation and
  the senses go on, and the Will feels it ("running low", "nearly spent",
  "spent") in interoception and in its prompt, in words and no number. Dollars
  stay out of state. The bands are options (`budget.bands`); `budget.low`,
  `budget.spent` and `budget.restored` come on the event bus. The pace is a
  third term of `readEffectiveParams`, written into neither the base nor the
  persona prior. The budget's metrics have one writer.
- **The executive interval is read where it is set.** `isFresh`, the stall
  warning and inhibition read the effective interval each tick; they kept the
  constructor's.
- **A provider of the host's own works without a key where it needs none.**
  An entry in `llm.providers` with no `apiKey` lost its `wire` and `baseUrl`
  too, so a test-mode or replay Will on such a provider failed every tick with
  "has no known wire", though the host had declared it. The endpoint now
  reaches the engine with or without a key; a route to a keyless provider still
  falls back to the default. `ProviderCredential.apiKey` is optional. A
  provider that refuses a call sent with no key (401 or 403) is now reported as
  a missing key, naming where to set one.
- **A host says what to add to a model's requests.** `llm.providers.<name>
  .requestFields`, by model id, in the provider's own words: how long it thinks
  before it answers, most of all. They follow the model, not the Will, because
  one Claude model's way of switching thinking off is an error on every other.
  They are on the completion's record. A field the engine writes is refused when
  the Will is built.
- **A model that takes no temperature still deliberates.** Newer models (Claude
  since Opus 4.7) refuse any sampling temperature, and the propose pass sends
  one. The refusal was swallowed, so on those models a Will never had options to
  weigh and nothing said so. The engine now learns it from the first refusal and
  calls without one, and a propose pass that fails is logged. On those models
  the `creativity` trait no longer widens the options; the prompt still asks
  for them.
- **A persona review with no verdict is not a clean one.** An answer that was
  empty, cut short or refused counted as a review that found nothing. It now
  reports `ran: false`, and its ceiling leaves room for a model that thinks.
- **A provider's safety refusal is logged**, where it was an empty answer.
- **A mind can run over several providers.** Checked by calling real servers on
  more than one wire, which no test had done:
  - A provider of the host's own is reachable: `llm.providers.<name>.wire` was
    documented and dropped, so its calls went to the default model. A default
    provider's entry there now also serves it, ahead of the environment.
  - Prices and windows are a provider's own. Two that offered one model shared
    the first one's. **A provider that states prices and leaves a model out now
    reports that model as unpriced**, where it took another provider's price.
  - Cached input is counted on the OpenAI and Google wires, where it was billed
    as new, and Google's thinking is counted as output.
  - DeepSeek, Mistral and Ollama are sent `max_tokens`, the name they read.
    They were sent one they do not, and so had no ceiling.
  - Replies stream on the OpenAI wire.
  - A streamed reply is asked for again when the provider is busy, until its
    first word is out. An error sent inside a stream fails the call, where half
    a reply passed for a whole one.
  - A routed model that cannot answer leaves the call to the default model, and
    the record and the bill name the one that answered.
- **A route has its own level.** `ModelRoute.requestFields` go over the model's,
  and a call says whether the mind chose to deliberate (`LLMCallMeta.deliberate`,
  in the ledger and on a `RoutingRule`).
- **An `apiKey` may be a function**, called for every request.

- **A host can describe its world, and change it while the Will runs.** `world` on
  `Will.create()`, `Will.wake()` and `WillConfig`, `will.describe()` after
  (`describeWorld( id, world )` on the stem, `POST /world`, `WILL_WORLD`):

      { context?, kinds?: [ { name, description?, minds?, relations? } ], position? }

  Every field is optional. It is merged: what is not mentioned is not changed, and
  withdrawing is said outright. Nobody could change it before, and a mind resumed
  somewhere else went on describing the old place.
  - **What it is told and what it finds are kept apart**, and it reads both. Neither can
    change the other.
  - **A position** says what it is there, what it answers for and to whom
    (`## My Place Here`). What it answers for weighs somewhat more in its attention
    (`positionLean`, 0.4, measured). It can also find that something is its to look after,
    with nobody having said so. A position that ends becomes something it remembers.
    **It grants nothing**: abilities and the arbiter never read it.
- **A host can read what the Will makes of its world**: `will.world()`, `GET /world`,
  `will://world`. What it was told beside what it found, how things stand to each other,
  how sure it is, and `differs`, where the two cannot both be so.

  **What changes for a host:** the world belongs to the place, so a resume and a wake take
  it from the config given then. A resumed Will used to keep the environment of the profile
  it was saved under; under another profile, or none, it no longer does. `WorldProfile`'s
  `context` is optional, and a context that gives orders now logs a warning. `attachWorld`,
  which did nothing, is gone, and so are `WorldInterface`, `WorldEntity` and
  `ActionResult.createdEntities`. `validateWillIdentity` takes no `profileContext`;
  `validateWorld` guards it. The prompt's `## My Role` is `## How I Am Thinking Now`.
- **A signal can say what it is about.** Six signals about six deliveries, from one
  source, made one dossier: the source's, better known each time. Now every way in takes
  `about`, the host's own id for each thing, with its kind and name if it has them
  (`sense()`, an effector's result, MCP `perceive`, `POST /perceive`, a wire message, an
  injected event's `payload.about`):

      about: [ { id: 'erp:D-9', is: 'delivery', name: 'Cement delivery' },
               { id: 'erp:S-4', name: 'Delta', as: 'supplier' } ]

  - Each becomes something the mind knows, and whatever it perceives, holds in mind or
    remembers says which one it was about. Its host's id is beside its name, because a
    hundred things may be called *Cement delivery*.
  - **What you place in the world is known the same way**, with nothing to add: its id is
    the thing, its type is the kind. And what it holds now reaches the mind, where only
    its name or description did.
  - Two ids are two things, whatever they are called. Only the mind can find that they are
    one (`sameAs`). A name that two of them bear means neither, so an act aimed at that
    name reaches neither and the mind is told.
  - A thing that only passed is let go. A name used to keep anything for good. What keeps
    one is the mind having something of its own about it: a fact, a bond, a goal, a name it
    gave. What you placed is kept while it stands. Its memory still says which it was.
  - What you call a thing and what the mind finds it is are both shown, and neither
    changes the other.
- **An ability can say what kind of thing it is for**: `of: [ 'delivery' ]` beside `binds`.
  It is offered on those and on nothing else. The mind can still mean to do it to anything.

  **What changes for a host:** an entity you place now has a dossier of its own, unless it
  is an injected event or an act of somebody's (`message`, `action`, `expression`,
  `social_signal`, `communication`). One of a kind the mind has not settled is offered no
  `binds` ability without `of`. A `known-entity` can have `vouched`, `nameBy` and
  `unremarked`; those marked `unremarked` stay out of the artifact. `known_entity.<id>
  .resolution` is written only for someone or something there was still something to find
  out about. Say nothing in `about`, place nothing, and nothing changes.
- **A mind learns what the things in its world are.** It had two kinds for everything,
  person or thing, fixed at first sight by the sense it arrived through, and everything
  only heard of was a person: a valve somebody mentioned was offered `reach-out`. Now:
  - It says what something **is**, in its own words (`knownEntityUpdates[].is`), and can
    take it back (`isNot`). No kind is built in. A thing can be of several, each is a
    belief that is reinforced and fades as any other, and what is known of a kind
    (*valves stick in the cold*) is under `## Kinds I Know` while one is in view.
  - Whether it is **someone or something** is a question of its own, `minds`, and can be
    open. What the mind says settles it, for one thing or for a whole kind; until then
    whoever is heard to speak is someone, what is otherwise perceived is something, and
    what is only heard of is neither and has nothing offered on it. An act the mind
    itself means to do is open to it in every case.
  - How one thing **stands** to another is a belief with a `relation`, and is read from
    both ends: *looks after the north gate*, *Mara: opens it at six*.
  - Only those with minds are company (`social.active_agents`). A mind among nothing but
    instruments counted itself in company, and felt watched by them.
  - A person's line says where they are reached, who else hears it there, what the place
    is called, and when they last spoke there. It said `never answered me there` of
    everyone, because nothing recorded an answer.
  - A thing named *the main valve* was taken to be named by any sentence with a *the* in
    it, so what was known of it was shown without saying what it was about.

  **What changes for a host:** `binds: 'entity' | 'object'` is `'someone' | 'something'`;
  the old words are read for one release more. A `known-entity` has `minds`, absent when
  not settled, where it had `kind`. A handle has `private` where it had `kind`, `place`
  holds the place's own id, and `lastUsedTick` and `lastAnsweredTick`, which were never
  written, are gone. `## People I Know` is `## Who and What I Know`, and its recall
  section `known` (`people` is still understood). `PMA_SCHEMA_VERSION` is 3: the artifact
  has `kinds`, and `relation` on a belief. Snapshots and artifacts from before load; an
  artifact of version 3 is not for an earlier release, which would take every place and
  thing in it for a person. In state there is a new entity type, `concept` (`co:valve`),
  and it is the mind's own: a host's own entity of that type is no longer perceived. A
  `known-entity` also has `is` and `mindsBy`, and a belief's `about` can hold a `co:` id,
  which has no dossier.
- **One slip in an answer no longer costs the rest of it.** A list or a number where one
  name belongs threw, and everything else that answer had learned went with it. A list
  now says it of each.
- **Someone known only by what is believed of them survives waking from the artifact.**
  Its beliefs reached state a tick after the mind woke, and in that tick anyone without a
  name whom it had met once was forgotten.
- **A fact says whom it is about, and is found under them.** The prompt listed *is
  allergic to nuts* among the mind's beliefs and nobody was named. What is known about
  someone now stands on their own line, the strongest first, with
  how much more there is; anywhere else a belief names its subject. Beliefs,
  conversations, acts and what was noticed all carry `about`, resolved to the same
  someone however they were referred to: an address, a name, a private thread. So
  memory can answer *what happened with Mara*, and when two records turn out to be one
  person, their facts and episodes are too. Whoever a call is with is always in view.
  The instructions described the block for what was learned about people and the closing
  list of blocks left it out, in both seats; it is on the list now.
  **What changes for a host:** a learned fact has `about: [ … ]` and no longer the tags
  `social`, `known-entity` and `keid:<id>`; the memory of a conversation or an act has
  `about` and no longer `entity:<id>`. Snapshots and artifacts from before load, their
  tags read as subjects. `EpisodicConsolidator.query` takes `about`.
- **How close a mind is to someone reaches its thinking.** The bond was saved under one
  name and read under another, so it was never on the person's line, and empathy was no
  stronger for someone close than for a stranger. Now it is, as it was meant to be.
  **What changes for a host:** a Will with strong bonds is moved more by how those
  people feel.
- **Two beliefs that differ are both shown.** The prompt hid near-duplicates by how
  many words they shared, so it could hide *is not allergic to nuts* behind *is
  allergic to nuts*. It now hides one only when another in view says the same thing.
  Building the prompt's context took 0.9 s at 4,000 beliefs and takes under 2 ms.
- **What was learned while reaching out is kept.** Beliefs formed in that focus were
  dropped with everything but the words said.
- **A name is not a second person.** Recording something about someone by name, where an
  id was asked for, made an empty record for the name itself.
- **Someone met on two channels stays one person in a new life.** The portable artifact
  now carries every address that means them.
- **What the mind learned is what it holds.** Two beliefs were merged when they
  shared a category and half their tags, whatever they said. Every fact about
  anyone carries the same two tags, so four facts about two people were held as
  one. In the logs of four real minds, 429 of 867 beliefs had gone that way. Two
  beliefs are now one only when they say the same thing about the same someone.
  Beside it: facts from a conversation are no longer saved over the ones learned
  before a restart; a repeated belief leaves no second copy to come back after one;
  a fact is dated when it was learned, not at the last integration pass; and a
  repeat strengthens a belief up to what all its evidence supports, where it used
  to leave it or lower it. **What changes for a host:** a mind holds about twice as
  many beliefs (the prompt still shows at most 30), and goals that measure learning
  by new beliefs finish sooner.
- **Storage keeps the last few snapshots, not every one.** Every persist wrote
  the whole mind to a new file and nothing deleted the old ones: an always-awake
  Will added about 1,700 a day, over 1 GB. The last `maxPersistedSnapshots`
  (default 5, `Infinity` for all) are now kept, on any `StorageAdapter` that can
  `delete`. A snapshot is named in `kept.json` before it is written and an old
  one is deleted only after the new one and `latest.json` are, so a crash at any
  point resumes and leaves nothing behind. A mind that could not be loaded is
  never deleted by the blank one that follows it. **On upgrade**, the snapshots
  already in storage stay: see the README's *What storage keeps*.
- **One persist at a time.** Two that overlapped could finish out of order and
  leave `latest.json` on the older one, so the mind woke without its last ticks.
- **A true record replays, however busy the machine was.** The chain holds the
  order two recalls landed in, not how far apart they came, and each one read
  the episode store and marked what it surfaced a moment after it landed. Two
  landing together could show the mind other strengths than the replay found, so
  a true record was reported as diverging. A recall now reads and marks in the
  step that chains it: `semanticQuery` takes that work as an optional third
  argument.
- **A quick answer to an escalation is no longer lost.** Answers were applied
  before new asks were raised, so a yes given in the same tick as its ask found
  nothing to answer: it was dropped, and the act was refused as unanswered when
  its hold ran out. The answer now waits for the ask.
- **A woken mind goes on telling its story.** The narrator kept the restored
  list of pivotal events by reference, and state is frozen: its first chapter
  after a wake, and every one after that, threw and was lost. It now takes its
  own copy. It also writes when it last told the story, so a wake no longer sets
  it off at once.

## 0.11.0 — 2026-11-09 · the mind is given the whole, and can prove what it did with it

A mind handed part of an answer, and not told it is part, is reasoning from
someone else's conclusions. A live Will looked up the same member 65 times
because every reply was cut to 120 characters before it reached her. Her record
of what she had said was cut at 100, and the trace an operator read to judge her
was cut again, so the analysis of her rested on the same cuts she did. This
release closes two epochs. **Lossless**: every cut that lost data is gone, and
what one model call is shown stays bounded but never silently. **Record
anchoring**: everything that reaches a mind and everything it does is
hash-chained in the order it happened, so anyone can check that the record is
unaltered and raise the same mind from it.

> **The pictures:** `docs/graphs/lossless-loop.svg` and
> `docs/graphs/record-anchoring.svg` — each arc in one diagram.

### Nothing she is given is cut

- **What she said and heard is whole, and a second conversation is
  remembered.** `conversation.sent` and `.received` carry `text`, every bubble;
  readers fall back to `preview`, so an older history still reads. Episodes were
  deduplicated on the first 100 characters of an item's JSON, which is the same
  boilerplate for every exchange: only the first person she spoke with was ever
  consolidated. Identity is now the item's id plus a hash of its content, and
  conversation ids are deterministic (sim tick and a hash of the words).
- **What she takes in is whole.** Exteroception dropped every change past the
  50th in a tick and social perception every signal past the 20th, and marked
  them seen. Both caps are gone. A host's own summary is no longer cut as if the
  engine had written it. A file someone hands over is its own item, whole,
  instead of 24,000 characters inlined into every place the message's words go.
- **Her thought crosses between her own parts whole.** Reasoning reached the
  facets at 400 characters and the master sync at 600; goals after the second,
  and self-observations after the fifth, were dropped unread. A facet's account
  of itself (introspection, narrative, skills, re-prioritised goals) now reaches
  the mind, and identity updates apply once each, on the next tick.
- **She keeps what she has, and forgets in days.** The forgetting rate was 0.02
  per second, so an episode was gone in about twenty seconds, and a mind woken
  from its artifact had a rate of 0.44–0.79 written in: a live Will held zero
  episodes on every one of 2,095 ticks. Beliefs decayed per tick and were gone
  in about sixteen minutes; they now decay per second of running time
  (`beliefDecayPerSecond`; a saved per-tick rate is ignored, not reread), a weak
  belief in about three days and a firm one in about thirteen. Count caps on
  her stores dropped from memory but not from state, so a forgotten item came
  back on the next boot; what she lets go of now stays gone. Her acts are
  remembered beyond the last six. A model of another person fades in days and
  is let go.
- **Attention protects what she attends to.** The allocator named its focus
  `entityId` and working memory read `targetEntityId`: since v0.1.0 no item
  was ever marked attended, so attention protection and rehearsal never ran.
- **Every call fits its window, and nothing leaves it silently.** The host
  declares a context window per model (`llm.contextWindow`,
  `providers.<name>.contextWindows`, matched like prices; undeclared is 128k),
  resolved for the routed model before the prompt is built. An item larger than
  a page becomes a document of fixed 8k-token pages. Each section shows the
  most relevant few and says how many it holds. The mind asks for a page or a
  section with `[RECALL]` and gets it on the same seat's next call, and over
  budget the view tightens rather than cutting. Each call's record says what
  its view was.
- **What she read is recallable by meaning, a page at a time.** Every page of
  an observation is embedded, split to the embedder's own limit
  (`maxInputTokens`), never cut; a hit names the page it matched.
- **The operator's record is whole.** The session log no longer cuts what it
  records, so a trace is built from what she was actually shown.
- **Every act leaves its record.** Found running her real GitHub tools: a host
  ack outside a plan emitted no outcome; an answer arriving after its act was
  given up on was dropped (it is now taken in, tied to the act); a preempted
  act already sent to a host was deleted, so its answer reconciled against
  nothing. Abilities declare `requires`, and the always-offered floor holds only
  what needs no arguments.
- **Transient provider failures are retried**: 500, 502, 503, 504 and 529, as
  429 always was.

### What she did can be proven

- **What a mind did can be proven unaltered.** A Will created or woken with
  `anchoring: { every, record, anchor, sign?, resume? }` hash-chains every
  record it produces — session log, completions, inbound envelopes, policy
  verdicts — into one chain, in the order produced, and hands the host each
  entry to keep and, every `every` simulation ticks (and at the first tick, a
  pause and the end), a digest of the chain's head to anchor where the operator
  cannot rewrite it. The chain is VLX hash contract v2, so one verifier checks
  both; it commits to each record's hash, so a shredded record still verifies.
  `verifyChain(entries, from)` is exported. Anchoring is off the mind's path:
  replay is byte-identical with it on, and a failing hook reaches the `error`
  event, never the tick loop.
- **`will verify`, and replay from the record chain.** `will verify <dir>
  [--key public.pem] [--replay]` checks the files `fileAnchoring(dir, { every,
  sign? })` keeps: the chain is unbroken, every digest names an entry in it, and
  every digest is signed by the given Ed25519 key (`ed25519Signer`,
  `ed25519Verifier`). It reports what is still unanchored. `--replay`
  (`replayChain`) re-executes the mind from the chain's genesis, hands every
  input back at its place — a model answer, a recall or a late verdict lands
  where it landed live, whatever the latency was then — and names the first
  entry the mind does not reproduce. It never calls a model. `verifyRecords`,
  `fileAnchoring` and `replayChain` are exported.
- **Everything that reaches a mind is in its record chain.** The genesis now
  carries the config (without hooks, adapters or any secret), the `WILL_*`
  settings, whether the mind has semantic memory, and a stored snapshot's hash.
  Newly chained: a woken mind's PMA, whole; pause, resume and archive; each step
  of the clock; every recall's answer; and a model call that failed, with why.
  Replaying a mind's own answers now also returns `truncated`, `stopReason` and
  cache tokens, and counts usage as the live call did.
- **Host inputs reach the mind at the next tick, through the transport's door.**
  `sense()` / `senseText` / `senseSignal`, `confirmEffectorExecution` (with its
  `observation`), `confirmMessageDelivery`, `resolveEscalation`, `injectEvent`
  and the wake signal are enqueued and applied at the next tick, as a transport
  peer's envelopes always were, and are recorded and chained there. `await
  will.sense()` still resolves when its turn completes. Inbound records are on
  the simulation tick, the axis every other record uses.
- **A wall-clock mind's clock holds still between ticks.** `clock.now` moves
  only when the clock steps, as a fixed clock's always did. Work landing between
  ticks used to read a time nothing recorded.
- **Fixed:** a reply's `conversation.out` session record carried the wall clock
  in its `tick` field. A verdict an async arbiter returned after `stop()` was
  applied and chained after `session.end`. Archiving now waits for verdicts
  still out, and gives up any that arrive later.

### Also

- **Stopped means stopped.** Archiving a Will (`stop()`, `hibernate()`) used to
  sleep one tick interval and hope: a tick that ran longer finished after the
  archive snapshot was taken, and calls still in flight answered after the Will
  was gone — billed, written to disk, chained after `session.end`. It now wakes
  the loop and waits for it to leave, detaches every engine — audition releases
  the turns and the outreach authoring that wait on a facet decision a stopped
  mind will not make — and then waits for every engine's work in flight
  (`awaitPending`, now part of the engine contract), within `stopTimeoutMs`
  (default 30s; work past it is given up and logged by name). `session.end` is
  the session's last record.
- **Debug dumps follow the rule every other file a Will writes follows.** Full
  prompts, responses and `token-report.jsonl` are written only when file logging
  is on and the Will is not in test mode, under `WILL_DATA_DIR` (default
  `./data`) — a test or a mock-model Will no longer leaves `./data/wills/*/debug`
  in whatever directory it ran from. `TokenTracker` takes `ledgerDir` in place of
  `willId` + `writeLedger`.
- **An escalation is held as long as the world needs, and a person's no means
  "not this one".** `Verdict.holdTicks` lets an arbiter say how long its answer
  takes: a review step or a veto window outlasting the fixed 30-tick hold used
  to expire every such ask, and the mind learned from the expiry that nobody
  answers when nobody was yet allowed to. The hold is recorded on the verdict
  tape and replayed. A denial now defaults to `parameter` finality instead of
  `class`, because a reviewer turning down one release has not forbidden the
  ability; a host that means never passes `'class'`. `Will.resolveEscalation()`
  is on the facade, so a host can answer the asks its arbiter raises without
  reaching into `.stem`.

Throughout: the quiet path is unchanged. Without `anchoring` nothing is
chained, and with it replay is byte-identical, because anchoring is off the
mind's path. A small item renders exactly as before; what changed is that a
large one is paged and counted instead of cut. Determinism, replay equivalence
and snapshot/restore hold. **Breaking, all deliberate:** host inputs take
effect at the next tick, not at once; `TokenTracker` takes `ledgerDir` in place
of `willId` and `writeLedger`; a denial defaults to `parameter` finality; and
belief decay is per second, under a new name.

## 0.10.0 — 2026-08-31 · the mind knows its own doing from the world's

A mind that cannot tell what it did from what was done to it cannot be surprised,
cannot learn from an act, and cannot trust its own memory of having spoken.
Signals were arriving through several doors and one set of bypasses, leaving
through a single class with seven jobs, and *whose doing* a signal was got
inferred late — by which point only the mind could tell, and that is the one
thing it cannot work out alone. This epoch gives the boundary a shape: **one door
in that requires an assertion, one crossing out, and an answer that comes back as
facts the mind perceives rather than a verdict it is handed.**

> **The picture:** `docs/graphs/signal-boundary-loop.svg` — the whole arc in one
> diagram.

- **The door is called `sense()`, and it refuses a signal that will not say whose
  doing it was.** `perceive()` and `ingestText()` are gone, along with every
  alias beside them — one name for one thing. Provenance is now a required
  assertion at the edge (`exafferent | reafferent | unknown`), because a host
  knows whether it is relaying the world or handing back the mind's own act, and
  the mind cannot recover that fact afterwards. The bypasses that used to write
  percepts directly — the wake after an absence, `inspect`, an inbound percept —
  route through the same door. **Breaking**, and deliberately so: a signal that
  cannot say where it came from is the defect this epoch exists to end.

- **A percept has one shape.** `perceptEntity()` makes tick and provenance
  structural rather than remembered, and the five existing writers were retrofitted
  onto it. Two of them had been leaking: the outbox minted one immortal percept per
  message the mind ever successfully sent, and the wake percept had a fixed id and
  no tick, so *"I was offline for three hours"* sat in front of the executive
  forever. A percept is swept two ticks after it lands. It is not a memory.

- **Only the world can surprise her.** The rupture gate counts exafferent percepts
  and nothing else, so the mind's own echo coming back off a channel can no longer
  shake a commitment it just made. Neither can `unknown` — which one transport was
  silently forcing on every message it carried.

- **What a host says back is facts, not a verdict.** An effector ack now splits by
  what it carries: the *fate* of the act in `description`, the *facts* it learned
  in `observation`, arriving as a reafferent percept the mind perceives, remembers
  and can recall. Whole, too — the old path truncated a host's answer at 120
  characters, so a Will could look someone up sixty-five times and never once hold
  what it found.

- **The crossing out was one class doing seven jobs.** It is now three that each
  own one, and the tick ordering they all depend on stayed with the controller
  because neither collaborator owns the tick. Verified by injecting mutations into
  the moved code rather than by a green suite — a pure move passes by construction,
  which proves nothing.

- **The wire says who spoke.** A transported mind carries provenance, direct-ness
  and thread across the wire, and can be interrupted again.

- **And then a live COO put the boundary to work.** With the signals finally
  legible, one afternoon of watching a mind run surfaced six faults that no test
  could see, each the same shape — a value produced, crossing a boundary, and the
  far side not looking where it landed. She decided to contact someone and never
  did, because a facet that reasoned and came back with nothing was
  indistinguishable from a dead one, and the intent rotted into a *failed act* —
  teaching her she is bad at speaking from passes where she never spoke. She told
  the person in front of her that the message had gone, because the reply format
  promised her the handoff *"reaches them"*. She broadcast an approval request and
  then truthfully denied sending it seven times, because nothing wrote it into her
  record of what she had said. An act with no object was damped later than one with
  an object — not less — so a read whose answer never changes ran forty-eight times
  in eighteen minutes, half of them three ticks apart. A person she had just
  answered was a different person to satiation, because a reply is filed under the
  address it was spoken on and a self-initiated message is aimed at the anchor. And
  a conversation facet was keyed by the address rather than the person, so the guard
  that stops the mind opening a second thread on someone it is already talking to
  had **never once fired** — every master-willed outreach spawned a rival that
  composed blind, and answered a question the open thread had answered twenty-seven
  seconds earlier.

Throughout: the quiet path is byte-identical. Provenance defaults nowhere — an
untyped edge is normalised to `exafferent`, never to `reafferent`, so the mind
errs toward being surprisable rather than toward dismissing the world as its own
echo. Determinism, replay equivalence, snapshot/restore and the 100K-tick
bounded-growth soak all hold; every satiation arm remains a weight that decays to
nothing at its window edge, never a veto, so a mind can always change its mind.

## 0.9.0 — 2026-08-07 · the mind learns said from answered, and who from where

Two things a mind needs that this one did not have. The first: sending a message
and being answered are different facts, and only the first was ever recorded — so
a Will asked the same question eleven times in two and a half minutes and, from
the inside, every one of them was the first. The second: a `keid` was minted by
the transport, so identity *was* an address — one human met on two channels was
two people, and "how should I reach them?" collapsed into a roster guess about
where they were last seen.

> **The pictures:** `docs/graphs/answered-loop.svg` and
> `docs/graphs/identity-and-route.svg`.

- **A message now learns whether anyone replied.** Delivery is a fact about the
  channel; being answered is a fact about the world, and it arrives later. The
  outbox accepting a message had been the whole of the evidence, so `reach-out`
  sat at 28 enactments and 28 successes — habit and expected value climbing with
  every repetition, against a satiation brake that is bounded and decays. A turn
  now carries whether it was answered, **and what was said back**: the flag alone
  proved worse than silence, because it invites the mind to act as though it has
  the answer — live, that put a wrong meeting time in front of a third party.

- **A silence is something the mind can learn from.** `socialStanding` was built
  to carry "they never answer me" and never could: it learns from
  `interaction.occurred`, which fires when somebody *does* something, and a
  silence is nobody doing anything. A new `social.responsiveness` signal reaches
  reputation as reliability — calibrated so that replying to two messages in
  three holds steady — and reaches goals, where **being answered is the progress,
  never the sending**. Nine unanswered messages used to complete a goal outright.

- **A decision not to speak has somewhere to be written.** Silence was offered in
  the prompt and implemented nowhere, and the prompt even warned against what
  then happened: a facet concluded there was nothing new to say and wrote *that*
  into the reply block, because it was the only block it had. `[NO_MESSAGE]` is
  now real — parsed, honoured on both paths, recorded and never sent. On the
  reply path it suppresses the words and nothing else, so choosing silence never
  costs the mind what it learned from listening.

- **An intention that has been acted on is finished.** Nothing ever retired an
  `ideomotor.intent`; they were cleared only when the executive next ran and
  declined to name the same action, so between cycles a willed reach-out stood in
  state and competed every tick until it won — twice, byte-identical, 25 ticks
  apart. Damping a permanent pull only delays it. The intention is now discharged
  by being enacted, which is what an intention is.

- **A someone is no longer an address.** An anchor (`ke:<opaque>`, minted
  deterministically so replays match) is the referent; the addresses it was met
  at become aliases, and the rooms it is reachable in become **handles** carrying
  the circumstances — private or shared, and when it last answered there. That
  last is evidence rather than configuration, so a mind prefers a DM because that
  is where this person actually replies. Deliberately not social-only: a document,
  a repo, a room each have a what and a where, and the where changes while the
  what stays put. A shared room now earns a dossier of its own.

- **An identity the mind cannot settle is a question, not a failure.** Recognition
  will only absorb a thin handle into an established relationship — fusing two
  real people who share a name would take one of them's whole history — so the
  same human established on two channels stayed two people, permanently and
  silently. The near-miss is now kept and shown, and the mind can settle it
  itself; its verdict may fuse two established referents, because it has evidence
  a name-match does not.

- **A reply goes back to the room it was asked in.** `isDM` had been computed on
  every Discord inbound since that bridge shipped and used only to pick a roster
  field — the one fact that makes a room the right or wrong place to say
  something, derived at the edge and discarded. It now travels as
  `Stimulus.direct` into a handle's kind.

Riding with it, from the same stretch of main: the other half of the gap between
what a mind meant and what the world received.

- **An action that names nothing now says so.** The executive's actions bias the
  agency competition rather than commanding it, so a `type` matching no schema was
  never a dispatch error — nothing downstream objected, and nothing told the mind.
  An unopposed no-op is indistinguishable from an act that was tried and achieved
  nothing, and a mind reasons from the difference: observed live, a Will spent
  eleven consecutive actions on an invented `query`, watched nothing come of them,
  and concluded *"five consecutive queries with no memory trace is a failure
  mode"* — setting out to diagnose its own memory, the one explanation that was
  not true. An unresolvable name is now reported back as a percept, and cleared
  once the mind names something real.

- **A mind is told what its own stances are.** It could only learn action names
  from whichever affordances won the salience competition into its percepts, so
  it invented plausible ones for everything else — `query`, `message`, and
  `search_docs` before it (#103). The always-available set is now named in the
  output schema, including that `reach-out` is how one says something to someone.
  The abilities wording no longer claims a Will has *no* abilities when it merely
  has no acquired ones; its own body was never in question.

- **A message the mind writes now reaches the person it wrote it for.** The
  communicate leg of `buildIdeomotorIntents` looked for the addressee on
  `action.target` only — a field the output guidelines never documented, while
  telling the mind to put specifics in `args`. So a Will would author real
  sentences into `args: { to, content }`, no `ideomotor.intent` was formed,
  nothing competed, nothing was enqueued, and the words were gone. The same
  branch also dropped `args` wholesale, so even a correctly-targeted communicate
  arrived at `ProactiveCommunicator` wordless and hit its own "didn't write
  anything" arm. Both are fixed, and the guidelines now document
  `{type, reasoning, expectedOutcome, target?, args?}` so the mind is not left
  inferring the contract. This mattered beyond a lost message: reafference
  works, so a Will concluded it was "repeating a failed strategy" and formed the
  belief that the person it was addressing would not answer. (#109)

- **The mind is no longer told about an ability it does not have.** The static
  output guidelines carried a worked example naming `search_docs` — a tool that
  exists nowhere in the engine. The abilities block that renders real
  affordances is correctly gated on having some, so for a Will with *no*
  effectors the fictional one was the only affordance-shaped thing in its whole
  prompt. Minds duly planned around it, attempted it, and reported the results
  to people. The guidance now describes `actions` as expressing intent — which
  is what the agency pipeline actually does — and says plainly that when there
  is no abilities section there are no abilities, so saying so is the honest
  move. Affordances are named in exactly one place now, which makes the
  zero-ability case right by construction rather than by luck. (#103)

- **A goal you abandon stays abandoned.** `abandonGoal` recorded its reason by
  pushing onto the goal's `tags`, and goals hand those arrays straight to state
  entities, which are deep-frozen — so the push threw, the goal stayed active
  and kept competing for salience, and the rest of that tick's deferred effects
  were lost with it. The reason now lives on its own `abandonedReason` field,
  and goals copy their arrays across the state boundary in both directions
  rather than sharing them (which also fixes the same latent crash in
  `addGoal`'s append to a parent's `subGoals`). (#104)

- **A file is something someone said.** An attachment-only Discord message —
  which is what the client *produces* when you paste long markdown — has an
  empty body, and the bridge dropped it before perception: no percept, no log
  line. From the mind's side the person had gone silent. Such messages are now
  perceived, text-like attachments are read into the percept, and everything
  else is named so the Will can ask about it. Fetching is restricted to
  Discord's own CDN, size-capped, and the contents enter fenced and labelled as
  handed over rather than spoken. `readAttachments: false` opts out and still
  names the file. (#105, #106)

- **…and they arrive as a Map, not a list.** The first cut of the above iterated
  `message.attachments` directly. discord.js hands over a `Collection`, which
  extends `Map`, so `for..of` yielded `[id, attachment]` pairs and every field
  read `undefined` — a shared file was announced as `unnamed` and never fetched.
  Every test stayed green, because the fake injected an array. Both shapes are
  normalised now, and the regression test uses the `Map` shape that actually
  ships: it fails against the old code, which is the only reason to trust it.

Throughout: the quiet path is byte-identical. A Will that has spoken to nobody
writes no responsiveness records and emits no metrics; determinism, replay
equivalence, and snapshot/restore hold — the anchor is hashed from the first
address seen rather than counted or clocked, precisely so a recorded run and its
replay mint the same id.

## 0.8.0 — 2026-07-29 · the mind thinks at more than one depth

A mind does several kinds of work, and they were all being done by one model.
Summarising the last hour is not the same act as deciding what to do next, and a
Will was paying — in latency, in money, in capability left on the table — as
though they were. Now the mind's thinking can run on different substrates
depending on what the thinking *is*: its deliberation on something deep, its
rolling summary on something cheap, its voice on something fast. What decides is
the character of the moment, not a plan or a price.

- **The mind reports how much a moment demands.** Every LLM call now carries
  `demand` (0..1) alongside its attribution — a *cognitive* measure, not a
  commercial one: how consequential or uncertain this instant is. The master and
  its facets forward the effort gate they already compute (uncertainty, prior
  confidence, novelty, a pending reply, stress load); deliberation forwards the
  stakes of the choice under contest; structurally background work reports a low
  constant, because summarising is background whether the mind is calm or in
  crisis. The field is inert with respect to cognition — nothing reads it back,
  so routing can never become a hidden input to the mind.

- **One question, one answer.** Roles could already have their own models, but
  by a separate route: each got its own director, chosen when a facet was
  *spawned*. A conversation facet therefore held its spawn-time model for life,
  even as its work changed. The role map now compiles into routing rules
  evaluated per call, so a facet follows the work it is actually doing. Absent
  any configuration this is byte-identical — a single-model Will emits no rules
  at all.

- **A Will can be told who it is talking to, and is never guessed at.** The
  engine carried defaults — a provider, a model, and a key fallback that ended
  at `ANTHROPIC_API_KEY` no matter which vendor was configured. That last one
  meant a Will pointed at one provider could quietly hand its secret to another.
  All three are gone: provider, model and key are named or the mind says so
  plainly at boot rather than failing at the first tick.

- **Twelve providers are first class, and each is called by its own name.**
  Anthropic · Z.ai GLM · OpenAI · Google · DeepSeek · Moonshot · Alibaba Qwen ·
  xAI · MiniMax · Mistral, plus local Ollama and vLLM — and any other name once
  it declares its wire. What the transport branches on is the *dialect*, never
  the vendor, which is what lets the vendor stay honest: reaching Kimi as
  `openai` because it speaks that wire put a false provider on the completion
  tape and in every cost breakdown.

- **What a call costs is the host's arithmetic, not the engine's.** The built-in
  price table is gone. It could not be kept current from inside an npm release —
  twenty of the models in real use had no row, and an unpriced model silently
  billed at Sonnet's rate, overstating a budget model's output by ~54× with
  total confidence. Prices are now declared per provider by the host, an
  unpriced model reports cost 0 with `priced: false`, and dollars have left
  simulation state entirely: tokens are a physical fact of a call, dollars are
  accounting over it.

**Throughout:** a Will with no router, no provider map and a single model is
byte-identical to one built before any of this existed. Routing is an external
oracle like the LLM itself — the completion tape records the provider and model
that actually served each call, replay re-feeds rather than re-decides, and a
run reproduces byte-for-byte whether its router is absent, present, or since
reconfigured. Host-supplied prices have no determinism surface at all: they can
change between a recording and its replay and the run still holds. A router that
throws, or names a provider with no credential, degrades to the default model —
a routing mistake never kills a running mind.

### Also in this release

Two epochs' worth of work sat on main. The story above is the routing one; the
**policy-reafference tail** rides along, and is listed here so release
archaeology does not have to reconstruct it from the log:

- **The finality taxonomy splits three ways** (#87). A refusal's `'instance'`
  fate was really two things wanting opposite responses, so the enum became
  `'class' | 'parameter' | 'context'` — `parameter` dents availability lightly,
  `context` touches nothing at all, and an arbiter fault now refuses as
  `context` instead of decaying into a competence-scarring timeout.
- **"Denials That Teach" — the conformance pack, S1–S9** (#88), and the
  vocabulary reconciliation behind it (#83, #86): these are OUR names for the
  distinctions the joint RFC with the HELM builders established, never their
  wire spellings.
- **The counterfactual survives the ack** (#89). The bound a denial reports
  reached the verdict tape but was dropped before the outcome the mind actually
  learns from. Tape and outcome now agree.

**None of it is reachable from this package.** `PolicyArbiter`, `Verdict` and
`finality` are not exported, and nothing reads the new fields yet — that is the
next phase, and it stays blocked upstream on an open question in the joint RFC
(a scalar `allowed` cannot be told from a ceiling or a floor). So this release
publishes no policy contract, and the RFC's conclusion cannot contradict one.
The policy epoch gets its own release when it closes.

Also: the release ritual itself (#81, #82, #90) — `RELEASE.md` now records
**when** to cut, not just how.

## 0.7.0 — 2026-07-22 · the mind learns may from can

Policy reafference: a Will can now be given a boundary — a policy deciding what
it may enact — and the boundary is *felt*, never announced. A refusal arrives
through the same channel as every other consequence of acting, so the mind that
meets it does what minds do with consequences: it learns. What it may not do
fades from its reach without touching what it knows how to do; a hard "never"
makes it let go of what it was still weighing; and when the answer is "not
without asking," it holds the act and asks. The distinction every mind acquires
early — *can* is ability, *may* is permission — now grows the same way
everything else in a Will grows: by living it.

- **The boundary is met as world resistance, never as a dialog.** Enforcement
  lives in the stem, below the SDK, at the one tract every outward effect
  already crosses: a Policy Decision Point (any provider — a local declarative
  rule table ships; the seam is provider-agnostic) judges each host-bound
  invocation, and a denial returns as a host-rejection-shaped outcome at the
  next tick boundary — the exact lifecycle of a world that said no. The mind
  never sees a permission prompt; it experiences a body that cannot do the
  thing. Every verdict is captured on a willId-keyed tape, so replay never
  re-consults a live (or absent) policy engine.

- **Refusal teaches availability, never incompetence.** A refused action does
  not touch the skill: value, habit, and parameter priors stay exactly as
  earned, because *forbidden* must not be learned as *unskilled*. Instead a new
  availability layer — kept strictly apart from competence — absorbs the
  refusal: the ability competes more weakly for the body (a `class` "never"
  cuts hard, an `instance` "not like that" barely dents), yet is never removed
  from the field, so the mind still occasionally reaches — and a policy that
  has since relaxed is re-discovered. Left unrefused, availability quietly
  climbs back to open.

- **A hard "never" is let go, not argued with.** When the boundary declares the
  very schema the mind is deliberating forbidden outright, the deliberation is
  released — the same tombstone machinery the world's own ruptures use, with
  its own reason (`policy-refusal`) and no successor committed: the field
  re-forms and the next tick chooses afresh. And by construction a refusal
  contributes nothing to exafferent rupture — **a mind cannot be shaken by its
  own boundary**, only informed by it.

- **When the answer is "ask first," the mind asks.** An escalated action is
  held — the executor stops the clock on it — while the Will voices a
  first-person ask, once. An approval releases the very same intent to the
  world; a denial refuses it; silence degrades to a refusal after a window
  sized for a human to answer. The ask is a plain voice for now (the mind's own
  authored voice is designed in `.TODO/ESCALATION_VOICE.md`); the holding, the
  asking, and the learning from the answer are all real.

Throughout: a Will with no policy configured is byte-identical to one built
before the boundary existed — the seam ships dark, and every phase kept replay
equivalence, determinism, and snapshot/restore green. The verdict vocabulary
(`finality`, `counterfactual`) deliberately matches the receipt-field proposal
made upstream to external policy engines, so one contract serves both sides of
the collaboration.

## 0.6.0 — 2026-07-20 · the mind knows its own echo

Exafference: the split between *what I did* and *what happened to me*. Every
enaction now predicts its own sensory footprint, so the world coming back at a
Will is sorted into its own echo (attenuated, never alarming) and the world's
own moves — which can now soften its engagement, revoke a commitment it was
still weighing, and confirm actions no host ever acknowledged.

- **Corollary discharge — every percept knows whose doing it is.** Enactions
  register a TTL'd *expected-consequence descriptor* (the efference copy
  predicted an action's reward; this predicts its sensory footprint), and
  Exteroception splits incoming afference against them: a match is
  `reafferent` — our own words echoing back, a quote-back, a change on exactly
  the entity we acted on — tagged with its intent id and attenuated (×0.25 by
  content, ×0.5 by entity correspondence, never zeroed: a *surprising*
  consequence of our own act can still climb). Everything else is
  `exafferent`. Matching is deliberately high-precision (FNV-1a content hash,
  verbatim containment, exact target) because over-attribution — muting a real
  world event — is the dangerous direction.

- **The world can revoke engagement, not only out-compete it.** Exafferent
  salience above the workspace threshold becomes *rupture*: it softens the
  Will's switch cost immediately and erodes a new `situation.stability` signal
  that both owners of switch resistance read, so focus only hardens in a
  settled world. Past a higher gate rupture **revokes a still-deliberating
  commitment outright** — race-safely, via a tombstone honoured a tick later
  by the deliberation and motor engines — with *no successor*: the field
  re-forms and the next tick chooses afresh, and the deliberation facet owns
  the interruption in character ("something shifted and I let go of what I was
  weighing"). Because only exafferent percepts count, **a Will can never be
  ruptured by its own echo.**

- **Sensory reafference learns — an action the world visibly answered is no
  longer learned as a failure.** When an echo confirms an intent no host
  acked, the skill accrues competence and the awaiting intent is freed instead
  of sitting to timeout and being scored as failure. The confirmation is
  graded by *felt* valence — the per-entity valence the mind holds for the
  thing that came back, else ambient mood — inside bands sized to the
  evidence, so a bad mood alone can never teach a Will that a working skill
  failed.

- **Action-conditioned prediction: the mind stops surprising itself.** The
  engines whose prediction errors gate workspace entry (attention, affect,
  stress) now recognise a swing as their own doing: a self-caused observation
  carries reduced weight for exactly one observation — enough that the Will no
  longer recruits its own executive over the predictable wake of its own acts,
  while a genuine world deviation the very next tick still lands at full
  force. Those same error signals now feed rupture, so a world-caused internal
  storm can interrupt a Will while its own interoceptive wake cannot.

- **Composite immediate-switch.** A challenger strong enough to break off a
  multi-step routine now takes the body the *same* tick instead of idling one
  — the routine's parent is tombstoned rather than deleted, which is what made
  the immediate hand-over safe.

- Sense-channel percepts (bus-only) and the engines' own model errors both
  reach rupture; both carry the echo guard. `docs/graphs/exafference-loop.svg`
  (graph 22) draws the whole loop, and the agency pipeline gains the rupture
  edge.

Throughout: a Will in a quiet world behaves exactly as it did before — the new
paths are inert without a live descriptor or an enaction — and determinism,
replay equivalence and snapshot/restore hold unchanged.


## 0.5.0 — 2026-07-15 · WhatsApp, and a choice of executive

The second channel bridge — `npx -y @mindot/will whatsapp`, QR-pair and go —
and a second production LLM provider: GLM-5.2 over Z.ai's Anthropic-compatible
endpoint, at roughly half Sonnet's rate for an always-on mind.

- **`will whatsapp` — a persistent mind on WhatsApp** (second channel bridge).
  QR-pairs as a linked device (Baileys); credentials persist next to the PMA so
  later runs reconnect silently. Every author is a learned entity
  (`whatsapp:<number>`), each chat its own thread, proactive utterances route
  last-shared-group → DM — and a DM jid is *derivable from the number*, so an
  unmet addressee is still reachable. New `@mindot/will/whatsapp` subpath
  (`connectWhatsApp`); `baileys` + `qrcode-terminal` as optionalDependencies,
  lazily imported, tsup-external. **Unofficial protocol — ban risk; the guide
  (docs/channels/whatsapp.md) says use a spare number.** The `WaLikeSocket`
  seam is where a ToS-clean Cloud API transport would slot in later.
- docs: the Discord guide now names `ZAI_API_KEY`/GLM as the other way to give
  the mind a real executive.

- **GLM (Z.ai) is a supported provider — `WILL_LLM_PROVIDER=glm`.** Z.ai ships a
  real Anthropic-compatible endpoint, so GLM rides will's Anthropic wire rather
  than the non-streaming OpenAI scaffold: it gets token streaming, the TTFT
  deadline, prompt-cache breakpoints and structured output — full parity, the
  second production provider. Defaults to `https://api.z.ai/api/anthropic/v1`
  (the `/v1` is required — verified against the live endpoint) and
  model `glm-5.2` (pin `glm-5.2[1m]` for the 1M context); `ZAI_API_KEY` alone
  selects it; `WILL_LLM_BASE_URL` points the same provider at any other
  Anthropic-compatible gateway. Priced in the token tracker at $1.40/$4.40 per
  Mtok.
  Fixes along the way: the executive's default model was **hardcoded to a Claude
  id**, so any non-Anthropic provider without an explicit `WILL_LLM_MODEL` sent
  `claude-sonnet-4-5-*` to the wrong host — it is now provider-derived. Errors
  from the Anthropic wire name the actual provider instead of always saying
  "Anthropic API 401".

## 0.4.0 — 2026-07-15 · a mind in your Discord server

The first **channel bridge**: `npx -y @mindot/will discord` puts a persistent
mind in a server where people already are — it perceives the room, decides for
itself when to speak, learns everyone, and comes back as the same self.

- **First-run UX: a broken LLM now fails at boot, not into silence.** The hosts
  ping the executive's provider before raising a mind: a bad key, an empty
  balance, or an unknown model exits with the provider's own reason instead of
  booting a Will that perceives and can never speak (config errors are fatal;
  rate limits / 5xx only warn). Waking from an artifact now says so when
  `WILL_IDENTITY` is set but ignored. The Discord bridge stopped subscribing to
  discord.js' deprecated `ready` event (polls `isReady()` instead).

- **`will discord` — a persistent mind in a Discord server** (the first channel
  bridge, `src/channels/`). One command (`npx -y @mindot/will discord`) puts a
  Will in a server: every author is a learned entity (`discord:<userId>`), every
  channel its own conversation thread, silence a valid outcome, and proactive
  utterances route via a durable roster (last shared channel → DM → home
  channel). New `@mindot/will/discord` subpath export (`connectDiscord`);
  `discord.js` ships as an optionalDependency and is imported lazily. Docs:
  `docs/channels/discord.md`; example: `examples/discord.ts`.

- **Deterministic replay now holds end-to-end with the LLM in the loop** — the
  R2-d capstone (record a run's completions → re-feed into a fresh same-seed
  run → byte-identical state) is re-enabled and passing. Three fixes: facet
  decision effects land tick-quantized (`CompletionInbox`), replay re-feed is
  prompt-keyed (order-independent), and facet reasoning launches from a
  per-tick pump with the tick's frozen snapshot (never at raw report time).
  Facet spawning/reasoning flexibility unchanged; live replies shift by ≤1 tick.

## 0.1.0 — 2026-07-02 · first public release

An engine for persistent machine minds: 38 cognitive faculties across seven
systems, a learning agency pipeline, five sensory channels, and a dual-process
LLM executive — deterministic, persistent, and portable.

- Continuous tick-clock cognition: energy, sleep, affect (~25 continuous
  dials), memory consolidation, goals, beliefs, autobiographical narrative
- Agency pipeline: affordances found in the situation → selection →
  deliberation → motor schemas → reafference (skills proceduralise)
- Planning-as-prior: plans bias the one action competition (no side channel)
- PMA (Persistent Mind Artifact): distill → restore/fork a mind across
  process boundaries
- Deterministic core: seeded RNG, fixed clock, tick-pure engines, LLM
  record/re-feed seam (known gap: concurrent facet-chain interleaving —
  see .TODO/FACET_REPLAY_DETERMINISM.md)
- Zero-key quickstart: `bun run examples/hello-will.ts` (mock executive)
- Apache-2.0
