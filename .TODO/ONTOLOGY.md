# ONTOLOGY — how a mind comes to know what kind of world it is in

> **Standing:** DESIGNED · 2026-12-10 · amended 2026-12-11; P0 to P5 landed; P6 (an MCP host says what its tools are for and what they found) designed 2026-12-14. §2 and §3 were read from `main` at 1fa2ac8, with the faults in §3 measured there (§3.8 and §3.9 at 6f53f29); all of §3 is fixed, and §4 and §5 exist in the engine

> An ontology is three questions: **what kinds of thing are there, how do they
> stand to each other, and what do they mean to me?** Every mind answers them.
> This document says how a Will answers them today, where it cannot, and what to
> build so that it can do it anywhere.
>
> **The shape of the answer.** The engine ships no ontology of the world, and
> never should. The host may *describe* its world; the mind *learns* it; the two
> are kept apart and both are kept. Most of the machinery exists. What is missing
> is small, and it is the part that joins the rest together.

---

## 1. What this is for

A Will is a general-purpose mind. It is dropped into a greenhouse, a game, a
home, a company or one person's phone, and it has to find its feet there the way
a person does: learn what things are called, what they are, what goes with what,
who to ask, and what is now its job. [[SIGNAL_BOUNDARY]] §0a puts the goal in one
line: *drop the mind in anything and it syncs the body.* That epoch built the
doors. This one is about what the mind **holds** once the world has come through
them.

So no host is the frame here. An organization is one world among several, and
the design is right only if it would read the same with the organization removed.
Four worlds are used throughout to keep it honest:

| World | Kinds it deals in | What the Will is there |
|---|---|---|
| A greenhouse robot | bed, valve, seedling, pest | caretaker of the beds |
| A companion on a phone | friend, plan, worry, birthday | a friend to one person |
| An innkeeper in a game | guest, cellar, debt, rumour | keeper of the inn |
| An organization | order, supplier, delivery, invoice | whatever post it is given |

**Words are not the problem. Being only words is.** A persona can already say
*"I look after the north beds and I answer to Ines."* The model reads it and
often behaves well. But nothing else in the mind can see it: attention does not
lean towards the north beds, a goal cannot point at them, a signal about a valve
there looks like any other signal, and nothing notices when the sentence stops
being true. A representation is the same knowledge in a form the other faculties
can read, weigh, revise and forget.

---

## 2. What represents the world today

More than is obvious, and all of it stays. Anything below that this document
appears to propose again is a mistake in this document.

| The question | What already answers it | Where |
|---|---|---|
| Who or what is this? | One dossier for anything met, held under an anchor that is not its name: familiarity, felt valence, reliability, how well it is placed | `known.entity.tracker.ts` |
| Are these two the same? | Cautious recognition by name, `suspectedSameAs` for a doubt, and the mind's own verdict through `sameAs` | `known.entity.tracker.ts`, `social.identity.ts` |
| Where is it found? | Handles: someone → a place, private or not, and when they last spoke there. A place others can hear is a referent of its own | `social.identity.ts` |
| What is this person like? | Mental model, reputation, bond, and empathy, all under the same anchor | `theory.of.mind.ts`, `reputation.tracker.ts`, `attachment.evaluator.ts` |
| What have I learned about it? | Facts, stored as beliefs `about` an anchor, with confidence, evidence, fading and rehearsal | `commands.ts`, `integrator.ts` |
| Do I need to know more? | A pull that rises with *familiar but unplaced*, and becomes a goal aimed at that one referent | `known.entity.tracker.ts`, `goal.manager.ts` |
| What can be done with it? | Abilities found in the situation and bound to the someone or something in it | `affordance.synthesizer.ts` |
| What is usual here? | Patterns and trends drawn from clusters of episodes; expectations per signal | `clustering.ts`, `generative.model.ts` |
| What is me, and what is the world? | A closed list of the mind's own types. Everything else is world | `sense.boundary.ts` |
| Who am I? | Persona, values, traits and style, with one writer. What the host says about the place is stored beside it, as `environment` | `identity.entity.ts` |

**The relations that exist are fixed ones**: someone to place, record to record
(*same as*), goal to referent, fact to referent, act to target. Each was built
for a mechanism that needed it, and each works. [[KNOWN_ENTITY]] had the rest in
mind from the start. Its dossier table has a row reading *links to beliefs and
episodes about it: the dossier is the index over scattered knowledge*. **That row
was never built**, and most of §3 is its absence. (P1 built it: §3.2, §4.3.)

One split here is already exactly right and is easy to miss. The persona travels
in the artifact; `environment` does not. A woken mind takes its *character* from
its artifact and its *surroundings* from whoever woke it (`PMALoader.load`).
§4.6 is that split, carried through.

---

## 3. What it cannot do — measured

Each of these was run against the real engine on 2026-12-10, with no model in the
loop, except §3.4, where there is nothing to run and the claim is a reading of the
code. The harness was an assembled mind (`anatomy: 'mind'`, fixed clock) or the
single faculty named.

### 3.1 Most of what it learns about anyone is lost

**This one is a defect, not a gap.** Two beliefs merge when they share a category
and at least half the tags of the shorter list (`integrator.ts`, `_shouldMerge`).
Every fact learned about a referent carries `social`, `known-entity` and
`keid:<id>`. So two facts about two *different* people already share two tags of
three, and merge. The statement that arrived second is dropped, and its evidence
is counted towards the first.

| Path | Facts learned | Facts held |
|---|---|---|
| In a conversation (a facet) | 3 about one person, 1 about another | **1**, now with 4 supporting episodes |
| By the master | 2 about one person, 1 about another | **1** in mind. All 3 are written to state, where the prompt does not look, and come back after a restart |
| Ordinary beliefs, each tagged `site` | *the north gate opens at six*, *the crane is out of service* | **1** |

Everything a mind perceives is how it gets to know someone, conversation included.
Every sense warms a dossier (`known.entity.tracker.ts` listens to `senses.*`): how
familiar, by what name, where, how reliable. What it *concludes* about them, from
whatever it perceived, is written as a fact down one of these two paths.
Conversation is the one with no second copy. What a percept cannot yet do is count
towards anyone but its **source**, which is §3.5.
`known.entity.facet-writepath.test.ts` replaces the merging step with a stub, which
is why a green suite never saw any of this.

> **Fixed (P0, 2026-12-10).** Measured again before the fix, on the session logs of
> four real minds: 429 of 867 beliefs had been merged away, and of the 231 that
> could be matched to what was said, **2 were repeats**.
>
> **What merges now.** Two beliefs are one when category, `keid:` subject and
> wording agree, wording being everything but capitals, spacing and the marks that
> end a word. Going by how alike the words are was tried first and is not safe. It
> scores *is allergic to nuts* against *is not allergic to nuts* as 1.0, and *Ines
> manages Mara* against its reverse the same, and the whole suite passed with it.
> Merging drops a statement, so it is allowed only when nothing is lost.
>
> **Three faults beside it, fixed with it:**
> - *One id, two beliefs.* Conversation beliefs are numbered from 0 in every woken
>   mind, so a day's facts were saved over the day before's and were gone one
>   restart later.
> - *One belief, two copies.* The master writes its own copy of each belief, on
>   purpose: it must commit with the cycle or not at all. When the belief was
>   merged that copy stayed, and a restart brought it back with the number the
>   model had typed, 85 included. The store now removes it.
> - *A repeat that weakened.* It was judged by its own one sighting. A fact told
>   twenty times stayed at 0.60, and a firm belief fell from 0.82 to 0.71 when it
>   was seen again and the mind was surer.
>
> **The same four minds replayed**, through the real store and prompt builder:
>
> | | stated | held before | held now | after a restart, before | now | beliefs in the prompt |
> |---|---|---|---|---|---|---|
> | A | 137 | 63 | 136 | 137 | 136 | 4,874 → 6,033 chars |
> | B | 102 | 56 | 102 | 102 | 102 | 4,949 → 5,219 |
> | C | 235 | 104 | 234 | 235 | 234 | 5,576 → 5,898 |
> | D | 29 | 25 | 29 | 29 | 29 | 5,438 → 5,619 |
>
> `tests/unit/beliefs.merge.test.ts` holds it, through the real integrator on both
> paths; 30 of 30 mutations are caught.
>
> **What it changes elsewhere.** An epistemic goal measures progress by how many
> beliefs the mind has gained, and half of them used to vanish, so such goals now
> finish sooner. An idea put in other words is a second belief and does not
> strengthen the first (§8.6).

### 3.2 A fact has no subject once it is shown

The anchor survives only as a tag. It earns a fact extra weight while a goal is
aimed at the same referent, and then the line is rendered as
`- [social_belief] studies coral reefs (confidence: 60%)`. Nobody is named. The
person's own line in `## People I Know` shows how the mind *feels* about them and
how to reach them, and nothing it has learned.

Around that sit three smaller faults of the same kind:

- A fact about a valve is filed as a `social_belief`, and the prompt shows at most
  eight beliefs per category. **Eight lines is everything the mind can have in
  view about everyone and everything it knows.** The rest is reachable by recall.
- `_resolution` counts a name and encounters and ignores facts. A mind that has
  learned ten things about someone is no nearer to having placed them.
- Memory uses three keys for one subject. Beliefs say `keid:<anchor>`.
  Conversations and acts say `entity:<address>`, which nothing looks up. A percept in
  working memory keeps the id of the *percept*, so the memory of a thing changing
  no longer says which thing.

> **Fixed (P1, 2026-12-10).** §4.3 says how. Measured on the same records:
>
> - One real mind's three old facts, in the old format, stood under two subjects and
>   were about one person. Woken under this, all three are on that person's line.
> - With their logs replayed, three of the four minds show the same beliefs as before.
>   The fourth shows as many, in 58 characters fewer. The one that could be woken whole
>   had a prompt 24 characters longer: the names of two output blocks.
> - Building the prompt's context took 905 ms at 4,000 beliefs and takes 1.1.
>
> `tests/unit/facts.have-subjects.test.ts` and `memory.has-subjects.test.ts` hold it,
> reading the rendered line from a whole mind; 110 of 110 mutations are caught.
>
> **Two faults found beside it, fixed with it.**
> - *How close the mind is to someone was never on their line.* The bond is saved as
>   `strength` and was read as `attachmentStrength`, here and in `empathy.simulator.ts`,
>   so a mind felt no more with someone close than with a stranger. The test of the
>   line had the wrong name in its fixture.
> - *A belief formed while reaching out to someone was lost.* That focus keeps only the
>   words it says, and beliefs went by what the focus kept.

### 3.3 There are two kinds in the universe, and the first guess is final

`kind` is `sentient` or `thing`. It is decided once, from the sense a referent
arrived through, and no code revises it. A purchase order the mind reasoned about
before meeting it is recorded as **`sentient`**, and from then on it is offered
everything that can be done with a person.

Sentience is a real distinction, worth its own field, and the engine needs it. It
is just not the same question as *what is this?* A valve and a rumour are both
`thing`, and that is all the mind is able to hold about either.

> **Fixed (P2, 2026-12-11).** §4.2 says how. The same order, reasoned about before it
> is met, is now undecided and is offered nothing. Told it is an order, and that orders
> are things, it is offered what can be done with a thing. The mind can say it was wrong
> about anyone, and what it says stands.

### 3.4 It cannot hold how two things stand to each other

*Ines runs the greenhouse. This valve feeds that bed. The guest in room two owes
the guest in room four.* Each can be written as a sentence, and the sentence is
attached to one of the two at most. From the other end it cannot be found.

> **Fixed (P1 and P2).** P1 let a fact have two subjects, and it has stood on both lines
> since. P2 adds how the first stands to the second, and the line says who does what: on
> the greenhouse's line the fact reads *Ines: runs it*, where it read *runs it*.

### 3.5 It knows the messenger and not the message

A host sends `{ delivery: 'D-9', supplier: 'Delta', status: 'late' }` from a
source called `erp`. The data arrives whole, as it should. The dossier it forms is
about **the source**. After six such signals the mind had one dossier, unnamed,
rendered as `something` and counted as better known each time. It knew nothing of
any delivery.

An ability called `expedite`, described as *push a late delivery* and bound to
objects, was then offered exactly one target: the webhook.

Something the host *places* in the world fares differently and no better. It is
perceived (*Cement delivery changed*), but its attributes are not carried and no
dossier is made. The mind is told that something changed and not what.

> **Fixed (P3, 2026-12-11)**, by §4.4.

### 3.6 Naming things properly would break two rules that were right for people

These are not faults yet. They become faults on the day §3.5 is fixed.

- **Same name, same someone.** Two deliveries both called *Cement delivery*, met
  5,000 ticks apart, were fused into one. For people that rule is careful and
  useful. For a world full of things named after what they are, it is wrong
  almost every time.
- **Named, therefore never forgotten.** A thousand named things were all kept, and
  always would be, because the forgetting rule skips anything with a name. A
  person's name is worth keeping for good. A parcel's is not.

> **Both rules changed in the step that fixed §3.5 (P3, 2026-12-11)**, as §4.4 says.

### 3.7 Its place in the world is one string, fixed at birth

`WorldProfile` is a list of ability names and a paragraph. The persona is another
paragraph. Role, duties, who to answer to and what this place deals in can all be
written there, and none can be pointed at, or revised by what the mind learns.
Nor can a host change it later: no call takes a new one, and a mind resumed from
its snapshot under a *different* profile goes on reciting the old place.

The prompt does have a section called `## My Role`. It describes the
*architecture* ("the unified cognitive core") and not the mind's place anywhere.

*Fixed in P4 (§4.6, §4.7):* the place is the host's to say, at any time, and is what the
host there now says. That section is now `## How I Am Thinking Now`.

### 3.8 It speaks of everything as a person

The machinery is general and has been since the dossier shipped. The words over it
were written for people and never caught up. One mind, offline, that had met Ines, a
potting shed and a soil probe, and had only heard of a valve:

| What | Result |
|---|---|
| `## People I Know` | lists all four. The probe is `something — reliability: 32%` |
| The valve it had only heard of | `sentient`. Offered `reach-out` and `greet` |
| Curiosity about the probe | becomes the goals *Get to know someone I keep encountering* and *Get to know the people I keep encountering but barely know* |
| Who is keeping it company (`social.active_agents`) | 4, with one person there. With only a sensor, 1 |

That last number is read by shame (who is watching?) and by belonging (am I alone?).
A mind among nothing but instruments counted itself in company.

> **Fixed (P2, 2026-12-11).** The section is `## Who and What I Know`, each line says
> someone, something, or that this is not settled, and only those with minds are
> company: 1, 0. The faculties that model *other minds* (theory of mind, reputation,
> empathy, conversation) keep their words for people, because people are what they are
> about.

### 3.9 A place exists only where somebody spoke

*Room* came into the engine from chat. A follow-up promised in private had gone out
where everyone could read it, and the cure was to tell the two apart: a handle is a
`dm` or a `room`, and a room gets a dossier of its own. The cure is right and the idea
is narrower than its name. What it holds is *a conversation others can hear*. Beneath
the words the inputs are already general, and the host supplies them: which
conversation this is, whether it is private, what the place is called.

Three things are not general, or not true:

- **The words.** `dm` and `room` are a chat application's. A guest in an inn has a room
  and it is the private one.
- **A place cannot be met any other way.** A probe that reports from the potting shed
  for a year never makes the shed known.
- **The place and the person were never joined.** `Handle.place` was declared and never
  written, so a person's line gave the address (`discord:1531…`) and the place's name
  stood on a line of its own, unconnected. `lastAnsweredTick`, *the only evidence that
  a route works*, was never written either, so the mind was told that every person it
  knew had `never answered me there`, including whoever was talking to it.

> **Fixed**: the first and third by P2, the second by §4.4 (P3, 2026-12-11).

---

## 4. The design

Seven decisions. Each names the rule it rests on and the check that will hold it.
A decision whose check is not written is not done.

### 4.1 The engine ships no kinds

The mind's own types are a closed list; the world's are open strings. That is
already the rule at the sense boundary, and it extends to everything here. There
is no built-in `person`, `customer`, `order` or `device`, and no code may ask
whether something *is* one.

*Why not a starter set?* Because every starter set is somebody's world. The first
engine branch on `order` is the moment a Will stops being a mind and becomes a
product for whoever has orders.

*Check:* two fixture worlds with nothing in common, the greenhouse and the inn,
run through the same suite with no change under `src/`. A second test fails if a
word from either fixture's list of kinds appears as a string literal in `src/`.

### 4.2 A kind is something the mind knows

Two questions that were one field are now two: **what is this?** and **is it someone or
something?** A kind becomes a record the mind holds, in a new mind-own entity type,
`concept`. A referent can be of several kinds at once, since a person is also a doctor
and a guest, and each is held with a confidence and can be revised.

```ts
/** A KIND of thing the mind knows, by its own word for it. */
interface Concept {
  id:     string       // the word itself, `co:valve`: no clock, no RNG (R2), no two alike
  name:   string       // 'valve'
  minds?: boolean      // are these someone or something? absent = the mind has not said
}

/** On the dossier, in place of `kind: 'sentient' | 'thing'`. */
  minds?:   boolean    // someone · something · absent = not settled
  mindsBy?: 'verdict' | 'voice' | 'kind' | 'sense'
  is?:      Array<{ concept: string; confidence: number }>    // what its beliefs say
```

> **Amended 2026-12-11, before it was built.** As first written this kept the dossier's
> `kind` and let it go on meaning sentience. It is now `minds`, and only the name and
> the type changed: either way a third value was needed, for what the mind has not
> settled. The reasons are that a kind already answers the same question with `minds`,
> so a thing and its kind now say it in one word and the one can take it from the
> other; that a field called `kind` beside one that holds the kinds tells every reader
> something false; and that *absent* says *undecided* without a word for it. Snapshots
> and artifacts with `kind` are read as they were meant. The second amendment is that a
> thing's kind is held as a belief (below), where the first draft gave it a confidence
> and a fading of its own.

- **Learned in reasoning.** `knownEntityUpdates` gains `is` (*"is": ["valve"]*). A
  word not held yet creates the concept. `isNot` takes one back, at once: a kind the mind
  has said it was wrong about is let go, where one it is only less sure of fades. Both go
  by that one door. A sentence in `newBeliefs` whose relation is *is* keeps its words and
  loses the relation, because the words may be *is not a doctor, whatever they say*.
- **That this is a valve is a belief**, with two subjects and the relation `is` (§4.3).
  So it is doubted, reinforced by a repeat, rehearsed, faded, let go and carried in the
  artifact exactly as everything else the mind believes, with no second machine to do
  it. The dossier's `is` is read from those beliefs each tick and never written to. A
  confidence of its own on the dossier would have been the second home for knowledge
  that §7 forbids.
- **What is known of a kind is beliefs about the kind.** *They stick when it is cold* is
  a belief whose subject is `valve`. So a concept carries no description in P2: a
  description is something a host *declares*, and comes with declaring (§4.7), as does
  `source`. A kind with nothing known of it and nothing that is one is let go. (P3: that
  the mind has said whether they are someone or something is something known of it.)
- **A kind is named as anyone is.** `keid` takes its word, as `about` does, and the
  fields mean what they mean for a referent: `learned` is what is known of all of them,
  `minds` whether they are someone or something, and `sameAs` another word for the same
  kind. Two words are fused only when the mind says so. Where a word is both somebody's
  name and a kind, it means the somebody.
- **Sentience becomes revisable**, as `social.identity.ts` already says it is. It
  follows the evidence in this order, and the weaker never unsettles the stronger:

  | | What says so | |
  |---|---|---|
  | `verdict` | the mind said it, of this one | *the order bot is something* |
  | `voice` | it was heard to speak | someone |
  | `kind` | the surest of its kinds that the mind has said it of | a fourth guest is someone before they say a word |
  | `sense` | it was perceived, and nothing above has spoken | something, as today |
  | *none* | it is known only by hearsay | **undecided**: no ability is offered on it, and its line says so |

- **A kind is settled by the mind and by nothing else.** It goes from the kind to the
  thing, never back. One draft of P2 let a kind take after what was of it: Ines is a
  helper and is someone, so helpers are someone, and a trolley called a helper was
  offered a greeting. Going from one to all of them is a conclusion, and conclusions are
  the mind's (§7). Noticing that it might is §8.4.
- **All of this says what comes to mind, and forbids nothing.** It decides what is
  *offered*. An act the mind means to do toward something is open to it whatever that
  something is, so a mind that talks to its ferns can.
- **A known kind is most of knowing a thing.** `_resolution` counts the kind and
  the facts beside the name and the encounters. Nobody has to *get to know* a
  parcel, because they know what a parcel is. Someone is more than their kind, and for
  them it counts as any fact does. Without this, §4.4 would raise a curiosity goal for
  every object that passes.

*Why a type of its own, and not a dossier?* A dossier is something in the world,
and the synthesizer offers acts on every one of them. A mind must never be
offered to water the idea of a seedling.

**An ability says whom it is for in the same words.** `binds: 'entity' | 'object'` is
`binds: 'someone' | 'something'`, and the old words are read for one release more.

**What is shown.** A referent's line carries its kinds and how sure the mind is of each.
What it knows of a kind is under `## Kinds I Know`, and only while something in view is
of that kind; the others are counted there and can be asked for. A kind it knows nothing
of is already said by its word, on the line of whatever is of it.

*Rests on:* [[KNOWN_ENTITY]], *a mind, not a database*. *Check:* `concept` is in
`MIND_OWN_ENTITY_TYPES`, held by `sense.boundary.completeness.test.ts`, so a mind
never perceives its own ideas as events. `kinds.are-learned.test.ts` takes a hearsay
referent to undecided, then to something, and watches which abilities are offered at
each step; puts each kind of evidence against each weaker one; and has the mind greet
something it was never offered a greeting for. All of it runs in both worlds, with
nothing declared in either.

### 4.3 Facts have subjects, and a relation is a fact with two

```ts
/** Added to a belief. */
  about?:    string[]   // anchors or concept ids · absent = the world at large
  relation?: string     // how about[0] stands to about[1], in the mind's word
```

**The sentence stays the belief. The structure is only its index.** If the index
is wrong, the mind has misfiled something it still knows. If the structure were
the truth, every sentence that did not fit it would be lost, which is the mistake
[[LOSSLESS]] spent an epoch undoing.

`relation` is there only when there are two to stand to each other, and the order they
are named in is part of it: *Ines, the greenhouse, runs*. The engine reads exactly one
such word, `is`, which joins a referent to its kind (§4.2). Every other is the mind's
own, carried and shown and never interpreted.

What this buys without any new machinery: a relation has confidence, evidence,
history, fading, rehearsal and a place in the artifact, because a belief has all
of them. *Ines runs the greenhouse* can be doubted, reinforced and forgotten. A
belief about a **kind** (*valves here stick when it is cold*) is the same record
with a concept as its subject.

- **Rendering.** What the mind knows about a referent is shown on that referent's
  line, bounded, with the count of what is not shown and recall for the rest.
  Wherever else a fact appears, it names its subject. The prompt also hid
  near-duplicates by word overlap (above 0.70), comparing neither subject nor *not*:
  one of two people's identical facts was hidden, and so was one of two that
  contradict each other. Both were held and could be recalled. Showing subjects
  makes them differ, and the comparison has to know it.
- **Merging** *(landed, P0)*. Two beliefs with different subjects never merge. With
  the same subject, the *text* has to agree, and where there is a relation, the
  relation and which of the two comes first *(P2)*. Shared tags alone are never enough, and
  nor are similar words. A fact repeated after two referents were found to be the
  same someone is one, because `about` resolves to the anchor (*One key*, below).
- **One key.** Conversations, acts, percepts in working memory, and the episodes
  made from them all carry `about`, resolved to the anchor. Then *what happened
  with this valve* is a question memory can answer, and [[KNOWN_ENTITY]]'s
  unbuilt row is built.

*Rests on:* the same rule, *not a database*. A triple store would hold relations
more neatly, outside everything that makes a belief a belief. *Check:* the tests
drive the real integrator end to end and read the **rendered line**, because a
helper-level test let this exact value fall once already.

#### How P1 does it *(landed)*

**The mind is one, and so is its prompt.** The executive and every facet build their
prompt through one function, from one context; only the focus differs. Everything P1
adds goes in there once, and what a cycle learned is turned into beliefs by one
function whichever seat learned it. *Check:* the two seats' `## People I Know` and
`## My Beliefs` are compared byte for byte on one state.

**The mind was never invited to say what it learned about anyone.** Both seats'
instructions describe the `KNOWN_ENTITIES` block, and both seats' closing list of
available blocks left it out. On a real mind's 723 executive answers it was written
once, against 715 for self-observations, which is on the list. Conversation is how a
mind gets to know people, and the conversation format was one of the two. The lists
now come from the blocks the parser reads (`OUTPUT_BLOCKS`). That the missing name is
*why* it was hardly ever written is likely and not shown: no live model was asked.
*Check:* a block the instructions describe and the list omits fails a test.

**One rule for who is meant.** `about` is resolved by `resolveKeid`, which an act's
target already goes through: an anchor, an address, a name, and now also a private
thread only one someone is reached at, and the address behind an anchor held without
its alias (an artifact carries no alias table). What resolves to nobody is kept as it
was written, and tried again, so a name heard before its owner is met finds them.
The tracker uses the same rule: a name written as a `keid` used to mint a second,
empty someone.

**Subjects follow the someone.** The integrator resolves every subject each tick.
When two referents turn out to be one, their facts become facts about one, and two
that now say the same thing are one belief, with both their evidence.

**What is shown.**

| | |
|---|---|
| A fact about a referent in view | on their line, the strongest first, then how many more and how to ask for them |
| Whoever this call is *with* | is always in view, and shows more of what is known |
| A fact about anyone else | under `## My Beliefs`, beginning with their name |
| The focus has no `beliefs` scope | the people, without the facts |

**The duplicate filter** is gone, and in its place is the store's own rule for when two
beliefs are one (`identityOf`, §3.1): same category, same someone, same sentence. The
prompt allows one difference more, the person's name at the start of the sentence,
because their line has said it. Three ways of going by the words were tried, and each
hid a fact nothing else in view had stated:

| Going by | It hid |
|---|---|
| the share of words in common (what there was) | *is not allergic to nuts* behind *is allergic to nuts* |
| the same, in order | the south greenhouse behind the north one |
| all of the words but the small ones | *works with Ines* behind *works for Ines* |

On four real minds the first hid 7 of 501 beliefs, and at least two of those said
something the one in front of them did not. A true rewording may now be shown beside the
original, which costs a line; §8.6 is the way to have that back. The filter compared
every pair held, and this reads each belief once.

**A goal lifts what is known about its subject**, and not about everybody. Every fact
and every curiosity goal shared one tag, so one curiosity lifted them all.

**Memory.** `about` is its own field and not a tag: dreaming passes tags from one
episode to another, and a subject must not travel that way. Asking memory for someone
by name answers with the episodes about them first. An episode is filed under who they
are when it is remembered, and both sides are resolved again when it is asked for, so
what happened with two records of one someone is found under either.

**The artifact** carries every address that means someone. It used to carry the people
alone, so one person met on two channels came back as two. An artifact from before has
no addresses in it; the anchor an address would mint is tried instead.

**Placing them.** A fact says as much as two meetings towards knowing who someone is.
A nameless someone is not let go while something is known of them.

**What is not done here.** A fact about somebody the mind has no record of does not
create one; it names them where it is shown. Saying what something *is*, or whether it
is someone, does (P2): the mind has then placed it. Things in a signal get their
dossiers in P3.

### 4.4 A signal can say what it is about

```ts
/** Added to the base of every sensory input. */
  about?: Array<{
    id:    string     // the host's own id, namespaced as handles are: 'erp:D-9'
    is?:   string     // its kind, in the host's word
    name?: string
    as?:   string     // the part it plays in this signal: 'supplier' · 'where'
  }>
```

Optional, and absent means exactly today's behaviour. When present, each referent
gets its dossier through the anchors that exist. The channel keeps its own, since
whether a source is reliable is worth knowing.

A host-placed entity needs no new field: its id is the referent, its type is the
kind, and its attributes are the data. Exteroception carries all three.

**A place is one more thing a signal is about**, and `as` says so. That is the second
fault of §3.9: the shed the probe reports from becomes known the way a place somebody
speaks in does, with the same dossier, and needs no rule of its own.

The host is still never asked to explain, only to say what it already knows: which
thing this is. Pulling that out of the payload for it would mean the engine
guessing at field names, and [[SIGNAL_BOUNDARY]] is clear on which side of the
line meaning belongs.

Two rules from §3.6 change **in the same step**, not after it:

- **An id in `about` is an identity the host vouches for.** Two of them never fuse
  by name; only the mind's own `sameAs` can join them. A speaker's handle stays
  what it was, an address, and recognition for people is unchanged.
- **A name given by a host does not make a thing unforgettable.** What does is the
  mind having some reason to keep it: a bond, a fact learned, a goal, a part in
  its position. Otherwise it fades like any blip. What it *taught* remains, in
  beliefs about its kind.

And an ability may say which kinds it is for, which answers [[ORGANS]] §7's first
question:

```ts
{ name: 'expedite', description: 'Push a late delivery', binds: 'something', of: [ 'delivery' ] }
```

*Check:* the measurement of §3.5 becomes the test. Six signals give six dossiers,
and `expedite` is offered on the deliveries and never on the webhook. Beside it, a
volume test passes 10,000 named things through and asserts what is still held.
**A name is data.** `name`, `is` and `as` can come from strangers, so they render
on one line with breaks removed, and a test proves that a name cannot open a
section of the prompt.

#### How P3 does it *(landed 2026-12-11)*

Each of these was left open above, or was found to be wrong while building it.

- **What the host calls a thing is kept apart from what the mind finds it is** (§4.5).
  The dossier gains `vouched: [ { id, is } ]`, the host's own ids for it and the kind
  it says each is of. `is` is still read from beliefs alone. A line says both and says
  which is which: *I am told it is a delivery* beside *what it is: a nuisance (60%)*.
  The host's word begins a kind like any other, so the mind can say things of it.
- **The host's id is shown.** Two things called *Cement delivery* are told apart by
  `erp:D-9` and `erp:D-12` and by nothing else, so that is how the mind is shown them
  and how it can name one. A name borne by two vouched things means neither: an act
  aimed at *Cement delivery* is not sent to whichever came first, and the mind is told
  that it reached nobody.
- **Fusing.** Two vouched things never fuse by name. One vouched and one only heard of
  do, as ever: *the cement delivery* somebody mentioned is the one that then arrived.
  One vouched and one that was met some other way are a doubt for the mind to settle,
  since a supplier called Delta and a caller called Delta may be two.
- **Two ids are never one by accident.** An anchor is a 32-bit hash of the id, so among
  ten thousand things one run in a hundred would have made two of them one. An anchor
  already held for another id is minted again.
- **Being named in a signal does not settle that it is something** (§8.9). A customer is
  named in the same field as a parcel, and the host was not asked which is which. It is
  undecided until a kind, a voice or the mind says. Once the mind has said that
  deliveries are something, every delivery is. So what a mind has said of a kind is now
  a reason to keep the kind, where before it went with the last thing of it.
- **`of` is the host saying what an act is for**, so it is offered on what is of that
  kind, believed or told, unless what is settled about the thing contradicts `binds`.
  Without `of` nothing changes.
- **What the mind has of its own about a thing is what keeps it**: a fact, a kind, a
  name, a feeling or a verdict it gave, a bond, a goal still open, an act under way.
  Wondering what it is does not count: that goal is raised by the dossier, and the two
  would keep each other for good.
  A vouched thing with none of these is *unremarked*. It fades at the rate of any blip,
  and it is listed after everything that is not, so a busy host cannot push the people
  a mind knows out of its view. Two things are never let go: what the host has placed
  and not removed, because it is still there, and whoever has spoken.
- **What is let go leaves nothing behind but memory.** Its addresses and its curiosity go
  with it, except an address the mind joined to it itself. An episode keeps the host's
  id, so it can still say which delivery it was, and is found by it. If the thing comes
  back it is the same referent, because its anchor is made from its id.
- **An event is a signal, not a thing.** What a host injects as an event, or places as an
  act of somebody's (`message`, `communication`), gets no dossier. Its own `about` is
  read instead. Everything else a host places is a thing, and is what its signal is about.
- **`about` is carried whole**: on the percept, in working memory, in the episode, and on
  the line of each. It is part of what makes two percepts two. A burst of messages heard
  as one is about all that any of them was about.
- **A malformed entry is dropped, and said so in the log.** One without an id names
  nothing. The signal itself is never refused for it.

#### A host whose abilities come over MCP (P6)

Found 2026-12-14, giving Lora a world before 0.12.0: a host that registers its abilities
with `connectMcpEffectors` could say neither of the two things above. Every tool became an
ability with no `of`, and every result an observation about nothing, so a host on MCP got
none of P3. The bridge now takes both, from the host, and reads no payload itself:

```ts
connectMcpEffectors( will, source, {
  tools: { pull_request_read: { of: [ 'pull request' ], binds: 'something',
                                args: addresses => ( { method: 'get', ...prOf( addresses ) } ) } },
  about: ( tool, observation, args ) => referentsIn( tool, observation ),   // the host's own reader
} )
```

- **`tools[ name ]`** says, per tool by its own name, what an act is for: `of` and `binds`,
  as on any ability. `args` reads the tool's arguments from the addresses of the thing it is
  aimed at (the host's own id among them, `ctx.targetAddresses`). They fill what the mind
  did not give, and never overwrite what it did.
- **A tool with an `args` reader declares no `requires`.** `requires` means no situation
  supplies those arguments, and the thing aimed at now does. A call that still lacks one is
  refused by the handler, as before, and says which.
- **`about`** is the host reading its own payload: it knows GitHub's shape, the engine does
  not (§7, *a payload reader that guesses which field is the id*). It is asked on a result
  that is not an error. What it returns goes to `EffectorResult.about`, and from there as
  any `about` does. If it throws, the observation still arrives, about nothing, and the log
  says why.

*Check:* a fixture server's tool, given `of` and an `args` reader, is declared with them and
without `requires`; aimed at a thing, it is called with the arguments read from its address
and the mind's own beside them; its result carries what `about` said, and a throwing `about`
loses nothing else. Each rule line mutated. *Then* a live host (§6, P6).

**What the live host found (2026-12-14, Lora runs 5 and 6).** The seam held: 48 GitHub
reads aimed at `mindot-labs/ripplix`, their arguments read from its id, none refused for
want of one; the repository, its commits and their author arrived as things of the kinds she
was told. `will.world()` showed two older faults, both outside the seam:

- **A fused record came back on every wake.** A woken snapshot wins and the artifact fills
  only what it lacks (`PMALoader.load`, LOSSLESS P3). A record the snapshot fused away
  (`kea-<id>` held, `ke-<id>` deleted) is exactly what it lacks, so the artifact's older copy
  was seeded back beside its alias, and the snapshot saved after carried both: one person
  listed twice, and a "reach out" offered toward the absorbed one. *Fix:* the loader seeds
  nothing of a relationship whose id the woken state holds as an alias of another, and the
  tracker's restore drops a record whose id is an alias, which repairs a snapshot that
  already carries one. *Check:* a woken state with the fusion, given the artifact from
  before it, holds one record; a state holding both restores to one; each line mutated.
- **What her own acts sensed became things.** A result comes in as `system:<schema>`,
  reafferent: she caused it. The tracker bound every percept's source as something met, so
  `system:check-time` and `system:list_commits` were things in her world. *Fix:* a reafferent
  percept's source is herself acting, as `agent-self` is; what it found is its `about`, which
  is met as before. *Check:* a reafferent result meets its `about` and mints nothing for its
  source; a host signal (exafferent) still does.

### 4.5 Declared and learned are never mixed

The host may say how its world is. The mind may find it otherwise. **Neither ever
overwrites the other.**

- A declaration is held as a declaration. It does not fade, and the mind cannot
  edit it.
- A learned belief belongs to the mind. No declaration can change or delete it.
- When they disagree, both are shown as what they are: *I was told the north gate
  opens at six. I have found it shut at six three times.*

That last line is the point of the whole design. A record that only ever agrees
with its source adds nothing to the source. The gap between what a place says
about itself and what a mind has found there is the most useful thing that mind
can bring back, in a greenhouse as much as in a company. So there is **one map of
what exists, and never one set of beliefs about it.**

*Check:* the two are separate types with separate writers, and a test fails if
either writer can reach the other's records.

### 4.6 A position is held, not been

A person who changes jobs is the same person somewhere else. So the mind's place
in a world is neither its persona nor a goal. It is a thing of its own.

```ts
interface Position {
  as:          string                                      // 'caretaker' · 'friend' · 'innkeeper'
  where?:      string
  answersFor?: Array<{ what: string; about?: string[] }>   // kinds or referents
  answersTo?:  string[]                                    // referents
}
```

There is no `source` on it. The declared half is a `Position` and the learned half is a
belief (*How P4 does it*, below), so where one came from is which of the two it is.

| | Persona | Position | Goal |
|---|---|---|---|
| Answers | who I am | what I am *here* | what I am after now |
| Ends | never | when I leave, or it is withdrawn | when it is met |
| Travels in the artifact | yes | no. It becomes a memory: *I used to keep the north beds* | yes |

What makes it a representation is that three faculties read it:

1. **Attention.** A percept about something I answer for weighs more. A goal already
   does this for the *acts* aimed at its target and the *beliefs* that share its
   tag. A position does it for what is *noticed*. Bounded, and it competes like
   everything else.
2. **Goals.** A mind with none, which today has only its persona's prose to draw
   from, has its duties. A duty raises goals and is never finished by one.
3. **The prompt.** `## My Place Here`, in the first person. The present
   `## My Role` is renamed to what it describes, so the mind is not told two
   things under one word.

**A position is never a permission.** What a Will may do is decided where it is
enforced now: the grants and the policy arbiter. A position tells the mind what is
*its to do*, never what it is *allowed* to do, and no sentence in one can widen
the other.

**It can be learned as well as given.** *People here come to me when a pump
fails.* Anyone's real role drifts from their title, and a mind that can notice
that has understood its place better than its description did. A mind may also
hold several positions, or none, and none is not a fault.

*Rests on:* the persona/environment split in `identity.entity.ts`, and *build the
cog, not the behaviour*: nothing here dispatches work. *Check:* a position
claiming it may spend money changes no verdict. A wake under a new host carries
the old position as a memory and never as a claim.

### 4.7 One door to describe a world

```ts
interface WorldDescription {
  context?:  string        // prose about the place: what a profile's `context` is today
  kinds?:    Array<{ name: string; description?: string; minds?: boolean
                     relations?: Array<{ name: string; to: string; description?: string }> }>
  position?: Position | Position[]
}
```

Given at creation or at any time after, always by **merge**: a kind not mentioned
is a kind not changed, and withdrawing one is said outright. On a resume or a
wake, what is *declared* comes from the host that is there now, as the name
already does, and what is *learned* comes with the mind. A `WorldProfile`
becomes a description plus its abilities, so the five built-in ones stay valid as
they are. That is this document's half of [[ORGANS]] §7's ninth question. The old
world hook in `src/types.ts`, whose `attachWorld` has been a no-op for some time,
is removed in the same step, so that there is one door and not a door beside a
painting of one.

**Every field is optional and an empty description is a good one.** A mind told
nothing learns its world from scratch, as it does now. Describing a world shortens
the first week. It must never become the price of entry.

*Check:* the portability test of [[SIGNAL_BOUNDARY]] §0a, extended. An engineer
describes a world it has never seen, reading only this contract and one example.
And a mind resumed under a different description speaks of the new place (§3.7).

#### How P4 does it

**One record of what was said.** `src/cognition/declared.world.ts` is the one writer
of `world.declared`, a single entity that holds the description as merged so far. It
writes no belief, kind or dossier, and nothing else writes it. Its context is also put
into the identity prompt, through that entity's own writer.

| When | What the declaration becomes |
|---|---|
| Creation | the profile's description with `WillConfig.world` merged over it |
| A resume or a wake | the same, from the host there now. What the old one declared is gone, as what it called the mind is |
| While running | merged, at the next tick, through the inbound door every other input uses. So it is recorded, chained and replayed |

In a merge a kind is found by its word, as a learned one is (`conceptIdOf`), and only
the fields given change. Withdrawing is written: `null` for the context or the position,
`withdrawn: true` on a kind. Every word passes the identity guard first, because all of
it reaches the prompt.

**A declared kind is not a learned one.** It makes no `concept`. The two share an id, so
each is shown beside the other on one line: *I was told: opens at six. What I know of
them: …*. What a kind is told to be (`minds`) settles a thing of that kind only while
the mind has said nothing itself, and goes when it is withdrawn. Once the mind holds
something of its own about a kind it was only told of, it holds the kind.

**What I answer for, given or found.** The declared half is the position. The learned
half is a belief like any other, joining me to it by one relation the engine reads,
`answer for`, as it reads `is`: *I answer for the north beds*. So it is doubted,
repeated and faded, and needs no second store. `agent-self` may therefore be one end of
a belief, beside another subject, and still never has a dossier.

**Leaning.** One function (`leaning`) raises a percept's weight when it is about
something I answer for: the thing itself, or anything of that kind. What I was told, I was
told; what I found leans as far as I am sure of it. It is read where the
mind chooses what to notice: the allocator, working memory's contest for a slot, and the
order of `## Percepts`. The salience its host sent stays as sent, so a position never
decides what may *interrupt* (the rupture gate and the executive's wake-up read the
host's number). `s + lean · sure · s · (1 − s)`: nothing that weighed nothing begins to
weigh, and nothing passes 1. `positionLean` is an option of the attention config, and its
default is measured (§8.2).

**Duties and goals.** Nothing in the engine turns a duty into a goal. The mind has them
in view, and the cycle that already wakes a goalless mind is where it draws on them.

**Leaving a place.** When what I am or where I am it changes, the old position is written
as an episode: *I used to be the caretaker at the north house. I answered for …*. A change
in what I answer for alone is not a departure. What I had found I answer for was found
*there*: each such belief carries a mark of the place, stays exactly as it is, and counts
only while I hold a position at that place. Going back, it counts again. One found while I
held no position was found nowhere in particular, and counts wherever I am. A wake does the
same, since the artifact carries the position it was distilled under and never hands it on
as one. Only that one: the positions held before it are episodes, and an artifact carries
no episodes, so what is left of them after a wake is what the mind came to believe there.

**A host that says nothing has nothing declared.** On a resume and a wake the record is
what that host gives then, so one that gives no world leaves none, and one that added to it
with `describe()` while the mind ran gives that again.

*Checks.* No file but the writer names the entity type in a write, and the writer cannot
name a belief, a kind or a dossier. A position that says it may spend money changes no
verdict and no grant, and no module of the policy or the grants reads one.

---

## 5. How it meets the world, in both directions

**Outward**, a Will puts its understanding to use in three places: the acts it
finds (an ability offered on the right kind of thing, and not on the envelope it
came in), the way it speaks (*the north valve*, not *something*), and the goals it
forms about particular things.

**Inward**, the same structure holds the mind itself. `agent-self` can be one end
of a relation (*I keep the north beds*, *Ines showed me how*), and it never gets a
dossier, because the self-model is its dossier. Where it stands in the world is
then the same sort of knowledge as how anything else stands in it. That is what
lets it ask whether it is still true.

**Back to the host**, read-only: the kinds it holds, the relations it has found,
how sure it is, and where it disagrees with what it was told. A host can look at
that. It can never write to it.

#### How P5 does it

`viewWorld( state )`, as `will.world()`, `GET /world` and the `will://world` resource. It
is computed from state on request, holds no reference into it, and gives: what was told;
each kind, with what was told of it beside what was found; each thing, with the same; the
relations found; what the mind has found it answers for; and `differs`, where the two can
be compared exactly:

- told it is one kind, and found to be others and not that one;
- told that a kind, or a thing of it, is someone, and found to be something, or the reverse.

**A sentence is never judged against a sentence.** No measure of text tells a paraphrase
from a contradiction (§8.6). *Opens at six* and *found it shut at six three times* are
handed back side by side with how sure the mind is, and whoever reads them sees it.

---

## 6. Phases

Each lands alone, leaves the suite green, and is useful if the next never comes.

| Phase | What | Done when |
|---|---|---|
| **P0** ✓ | **The merge defect (§3.1).** Landed 2026-12-10. Beliefs merge on what they say, never on tags alone, and never across `keid:` tags | 4 facts in, 4 held, on both paths, through the real integrator. A fact told twice still reinforces. Belief count and prompt size compared before and after on a replayed run |
| **P1** ✓ | **Facts with subjects (§4.3).** Landed 2026-12-10. `about` on beliefs, conversations, acts and percepts; facts on the referent's own line; resolution counts them | The rendered line names its subject. Memory finds an episode by referent. Old snapshots and artifacts load, their `keid:` tags read as subjects |
| **P2** ✓ | **Kinds and relations (§4.2, §4.3).** Landed 2026-12-11. `concept`, `is`, `relation`, revisable sentience; the general words of §3.8, and a place joined to whoever is reached in it (§3.9) | Both fixture worlds learn kinds from scratch, with nothing declared |
| **P3** ✓ | **Signals about things (§4.4).** Landed 2026-12-11, with the fusing and forgetting rules in the same change, and `of` on abilities | §3.5 as a passing test, and the volume test |
| **P4** ✓ | **The door and the position (§4.5, §4.6, §4.7).** Landed 2026-12-11. `world` at creation, resume and wake, `describe()` while running; `## My Place Here`, attention and a duty found | Both worlds described. A position changed while running. One worked example |
| **P5** ✓ | **The view back to the host (§5).** Landed 2026-12-11. `will.world()`, `GET /world`, `will://world` | A host reads a disagreement between its record and the mind |
| **P6** | **An MCP host says it too (§4.4).** Designed 2026-12-14. `tools` and `about` on `connectMcpEffectors` | Lora, described as Mindot's COO with GitHub's repositories, pull requests, issues, commits and people, runs live: what she reads is about things, `pull_request_read` is offered on pull requests, and `will.world()` shows what she made of them |

P0 depended on nothing here and went first, then P1. P3 must
not ship before P2: without kinds, every object that passes becomes something to
be curious about.

A host that already keeps a registry of its own kinds is served by P3 and P4. It
generates its description from that registry and names its ids in `about`. It needs
nothing more from the engine, and the engine needs to know nothing about it.

---

## 7. What must not be built

- **A vocabulary in the engine** (§4.1).
- **A graph store.** A second home for knowledge, outside fading, evidence and
  rehearsal, would be the one nobody's mind lives in.
- **Relations written from co-occurrence.** Two things in one signal are two
  things in one signal. The mind decides what joins them. `as` is shown to it and
  is not turned into a belief.
- **A payload reader** that guesses which field is the id.
- **A declaration that corrects a belief**, or a belief that edits a declaration.
- **A position that grants anything.**
- **The whole map in the prompt.** Kinds are shown when something in view is of
  that kind. The rest is a recall away.

---

## 8. Open questions

1. **Does a fact fade with its subject?** Beliefs fade at one rate, and
   [[KNOWN_ENTITY]]'s doctrine is that what matters fades more slowly. A bond
   could slow the facts beneath it. To be measured after P1, not guessed before.
2. **How much should a position weigh in attention?** Enough to lean, not enough
   to blind. The number is measured on a run, never picked. *Measured in P4, offline,* on
   the real working memory: streams of 12 to 40 percepts at once, a fifth of them mine,
   with no model in the loop. What is mine gains steadily and never levels off, so only
   the cost can set the number. In two of the three streams (most things middling, or most
   things faint) no strong stranger (0.8 or more) is lost even at 0.9. In the third, where
   one thing in six is strong, each step costs more than the last:

   | Lean | Mine held | Strong strangers held |
   |---|---|---|
   | 0 | 28.9% | 93.3% |
   | 0.2 | 32.8% | 92.0% |
   | **0.4** | **36.7%** | **90.4%** |
   | 0.5 | 38.7% | 89.3% |
   | 1 | 49.4% | 81.8% |

   0.4 is the most it can be with nine strong strangers in ten still noticed there. The
   nine in ten is a choice; the number follows from it. *Still owed:* the same count on a
   living Will, whose host's numbers will have a shape of their own.
3. **Who told me?** A fact with a subject can also carry its source, and then a
   mind can see that what it knows about one person came from another in
   confidence. That is worth having. Whether it belongs on the belief or on the
   episode behind it is undecided.
4. **When should an episode cluster suggest a kind?** `SemanticClustering` already
   finds groups and describes them. Letting it *propose* a concept for the mind to
   accept is natural, and it waits until learned kinds exist to compare with. The same
   goes for noticing that every helper it has met is someone (§4.2): said to the mind, it
   is an observation it can agree with or not.
5. **What does one Will owe another about kinds?** Two Wills in one place may use
   one word for two things. Nothing here settles that. A host that reads `world()` from
   both can see it.
6. **How does a mind say "I already believe that"?** A repeat reinforces only when
   the sentence is the same, and real minds nearly always put it another way (2 in
   231). No measure of text can tell a paraphrase from a contradiction. The mind
   can, and it has its beliefs in view when it forms one. Letting it name the belief
   it is repeating, as `sameAs` already does for people, is the likely answer. P1
   asked the model for one thing more (whom a belief is about) and left this, so that
   what each does can be told apart. It can go with P2 or stand alone.
7. **Can a mind be attached to a place, or a thing?** [[KNOWN_ENTITY]]'s table says
   attachment applies to all. It is fed only by `interaction.occurred`, which only a
   conversation raises, so in practice it applies to whoever talks. What would stand in
   for an interaction with a garden is a real question and not a wiring job.
8. **Who is company *now*?** P2 counts those with minds. It still counts everyone with a
   mind the Will has ever met, whether they spoke a minute or a month ago, and shame and
   belonging read the number as who is here. The fix is a sense of presence, and that
   wants its own measurement of how long someone stays in the room after they last spoke.
9. **Should being seen settle that it is something?** It is the one guess left that the
   mind did not make (`sense`, §4.2). It is the weakest, so a kind, a voice or a word from
   the mind overturns it, and without it a host whose things are only ever perceived
   would have nothing offered on them until each was reasoned about. *Answered in P3:* it
   stays for what a signal comes from, and is not made for what a signal is about (§4.4).
   The host says what an act is for with `of`, and the mind settles a kind once for all.
10. **How does a mind speak of a kind before it has met one?** *Valves stick in the cold*,
   said before anything is a valve, is kept well in `newBeliefs` about `valve`: it waits
   under the word and finds the kind when there is one. Recorded under `knownEntityUpdates`
   it reads as a name the mind has heard, so *valve* gets a record as something, and that
   name then comes before the kind. Nothing is lost, and what is said of all valves no
   longer reaches them. Turning such a record into the kind by itself is the wrong repair:
   the same rule would make an idea of a Robin nobody has met, the day a bird is called a
   robin. The mind knows which it meant. Letting it say so is the likely answer, once a
   live mind has been seen to need it.

---

## 9. Related

[[KNOWN_ENTITY]] (the node this completes) · [[SIGNAL_BOUNDARY]] (the doors, and
the portability test) · [[ORGANS]] §7 (two of its questions are answered here) ·
[[LOSSLESS]] (why the sentence stays the truth) · [[DISCORD_SURFACE]] (places as
referents, live) · [[PLANNING_AS_PRIOR]] (why a duty biases and never dispatches)
· [[EXAFFERENCE]] (the boundary a new mind-own type must join) ·
[[CONTAINMENT_BOUNDARY]] (what a Will may reach, which a position never says)
