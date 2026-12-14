// ─────────────────────────────────────────────────────────────
// src/agency/types.ts  —  core contracts for the agency pipeline
// ─────────────────────────────────────────────────────────────
//
// The vocabulary of a mind that *finds* its actions in the situation rather
// than looking them up in a catalog. An Affordance is a possibility the current
// state affords; a MotorSchema is the control program that would enact it; a
// LearnedSkill is what the Will has accreted about running that schema; a
// SchemaOutcome is the reafference that teaches it. Nothing here owns behaviour —
// these are the stable nouns every agency engine references.
//
// See AGENCY_PIPELINE_TODO.md for the end-to-end design.
// ─────────────────────────────────────────────────────────────

/** Where an affordance came from — its evoking origin in the perception field. */
export type AffordanceSource =
  | 'innate'      // always-on floor; needs no object (orient, rest, reflect, wait)
  | 'perceptual'  // evoked by a salient percept (inspect this, attend to that)
  | 'social'      // evoked by someone known (reach out to them)
  | 'repertoire'  // a learned composite skill whose trigger matches now
  | 'ideomotor'   // pre-activated by the executive imagining the outcome
  | 'plan'        // pre-activated by an executing plan's current frontier step (top-down prior)
  | 'external'    // a host-owned domain effector (move, attack, trade …) dispatched to the world

/** A body-state gate. If any precondition fails, the affordance is unavailable. */
export interface SchemaPrecondition {
  metric: string
  op:     'gt' | 'lt' | 'gte' | 'lte' | 'eq'
  value:  number
}

/**
 * What kind of target a schema binds when it becomes an affordance: 'someone' = each
 * known-entity with a mind; 'something' = each without one; 'percept' = a salient
 * percept; 'none' = objectless. One the mind has not settled is bound by neither.
 */
export type SchemaBinding = 'none' | 'someone' | 'something' | 'percept'

/** What a host may declare. 'entity' and 'object' were the words until 0.11, and are read for one release more. */
export type DeclaredBinding = Exclude<SchemaBinding, 'percept'> | 'entity' | 'object'

/** A binding as it was declared or saved, in the words used now. */
export function readBinding( v: unknown ): SchemaBinding {
  return v === 'entity' ? 'someone' : v === 'object' ? 'something'
    : v === 'someone' || v === 'something' || v === 'percept' ? v : 'none'
}

/** Whether an ability is an act toward someone or something the mind knows. */
export const bindsReferent = ( v: unknown ): boolean => [ 'someone', 'something' ].includes( readBinding( v ) )

/**
 * A MotorSchema — a parameterized control program, not a flat effector row.
 * `kind: 'primitive'` runs a body directly (an internal stance, a communication,
 * or an external host invocation). `kind: 'composite'` expands into an ordered
 * policy over sub-schemas (this is where a *created* skill actually executes).
 */
export interface MotorSchema {
  id:            string
  kind:          'primitive' | 'composite'
  source:        AffordanceSource
  /** Normalized intrinsic cost 0..1 (effort / energy demand). */
  cost:          number
  /** What this schema binds to when afforded. */
  binds:         SchemaBinding
  /** The kinds of target it is for — see `EffectorDeclaration.of`. */
  of?:           string[]
  /** Body-state gates evaluated against live metrics. */
  preconditions?: SchemaPrecondition[]
  /** Sub-schema ids, in policy order — composite schemas only. */
  composedOf?:   string[]
  /** Intrinsic affective prior (−1..1) before any learning has occurred. */
  baseValence?:  number
  /** What the schema is *for* — its meaning, carried to the host on enaction. */
  description?:  string
  tags?:         string[]
  /** Specifics it cannot be done without — see `EffectorDeclaration.requires`. Never on the floor. */
  requires?:     string[]
}

/**
 * How a host declares a domain effector to a Will. A bare string is the
 * name-only form (`CUSTOM_ABILITY_WIRING.md` Phase 1). The object form seeds the
 * ability as a *learnable affordance*: `description` is its meaning; `cost`,
 * `valence`, and `preconditions` are the intrinsic priors the mind starts from
 * before reafference refines them through use. Args still bind from the
 * situation — this is not a tool-call parameter form.
 */
export type EffectorDeclaration =
  | string
  | {
      name:           string
      /** What the ability is for — its meaning, carried to perception + the host. */
      description?:   string
      /** Intrinsic effort/energy demand 0..1 (default 0.15). */
      cost?:          number
      /** Intrinsic affective prior −1..1 the mind expects before learning (default 0). */
      valence?:       number
      /** Body-state gates; the affordance is unavailable unless all pass. */
      preconditions?: SchemaPrecondition[]
      /**
       * Whether the ability targets a specific *perceived* target (default
       * 'none'). 'someone' binds it to each known-entity with a mind, 'something'
       * to each without one — so the Will can `give`/`greet` someone or
       * `use`/`pick-up` something in particular; the bound target reaches the host
       * as `ctx.targetEntityId`.
       */
      binds?:         DeclaredBinding
      /**
       * The kinds of target it is for, in the host's words: `[ 'delivery' ]`. It is then
       * offered on what is of one of them, believed or told, and on nothing else. Goes
       * with `binds`. It says what comes to mind, never what may be willed (ONTOLOGY §4.4).
       */
      of?:            string[]
      /**
       * Routing tags folded into the schema (merged with 'external'/'host').
       * A tag the drive system recognises lets a homeostatic drive lift this
       * ability in the competition when pressing. `driveUrgency`
       * (agency/selection.scoring.ts) recognises exactly three families, and
       * ANY OTHER TAG CONTRIBUTES ZERO to the drive term:
       *
       *   • 'regulatory' | 'self-care' | 'rest' → max(energy, sleep)
       *   • 'social'                            → the social drive
       *   • 'self-protection'                   → max(stress, threat)
       *
       * There is no epistemic or curiosity drive, so an ability whose purpose is
       * knowing routes to nothing here and competes on goal relevance, reward
       * and `novelty` instead. Tags outside these families are still useful as
       * routing/provenance markers — they just do not reach a drive.
       */
      tags?:          string[]
      /**
       * Specifics the ability cannot be done without — an MCP tool's `required`
       * args. Such an ability is not offered on the floor: a situation that
       * supplies none of them does not afford it, and an affordance must never
       * arrive at execution with empty arguments. It is reached by will, with
       * them (`args`), and still competes.
       */
      requires?:      string[]
    }

/**
 * The specifics a schema `requires` that these parameters do not hold.
 *
 * One rule for every place an act is weighed or sent: the field will not offer
 * it (`AffordanceSynthesizer`) and the motor will not dispatch it. An empty
 * string is not a specific — a mind that wrote `"repo": ""` has not named one.
 */
export function missingRequired(
  schema:     Pick<MotorSchema, 'requires'>,
  parameters: Readonly<Record<string, unknown>> | undefined,
): string[] {
  return ( schema.requires ?? [] ).filter( k => {
    const v = parameters?.[ k ]
    return v === undefined || v === null || ( typeof v === 'string' && v.trim().length === 0 )
  } )
}

/** Arg keys a mind uses for the words themselves — what it means to say. */
const WORDS_ARG_KEYS   = new Set([ 'content', 'message', 'text', 'body' ])
/** Arg keys naming the addressee — resolved into `targetEntityId`, never parameters. */
const ADDRESS_ARG_KEYS = new Set([ 'to', 'recipient', 'target', 'targetEntityId', 'entityId' ])

/**
 * A decided act's args, split the one way every decider uses: the words it wrote
 * (`said`, which becomes the outreach's `gist` — direction for the pass that
 * speaks, never sent verbatim) and the specifics the act itself takes.
 *
 * The master did this inline; the deliberation facet kept nothing, so a report a
 * facet wrote into `args.content` while choosing `reach-out` was never seen by
 * the pass that went on to decide there was "nothing to add".
 */
export function splitDecidedArgs( args: unknown ): { said?: string; parameters: Record<string, unknown> } {
  const a = ( args && typeof args === 'object' && !Array.isArray( args ) ? args : {} ) as Record<string, unknown>
  const said = [ ...WORDS_ARG_KEYS ]
    .map( k => a[ k ] )
    .find( v => typeof v === 'string' && v.trim().length > 0 ) as string | undefined
  const parameters: Record<string, unknown> = {}
  for( const [ k, v ] of Object.entries( a ) )
    if( !WORDS_ARG_KEYS.has( k ) && !ADDRESS_ARG_KEYS.has( k ) ) parameters[ k ] = v
  return { ...( said ? { said } : {} ), parameters }
}

/** The effector name of a declaration, whichever form it takes. */
export function effectorName( d: EffectorDeclaration ): string {
  return typeof d === 'string' ? d : d.name
}

/**
 * An Affordance — a possibility the current state affords *for this body now*,
 * with its parameters already bound from the thing that evoked it. Parameters
 * are never separated from the situation that supplies them, so there is no
 * "empty params" failure mode. Affordances are transient: the field is rebuilt
 * every tick from live perception.
 */
export interface Affordance {
  id:              string
  /** The MotorSchema this would enact. */
  schema:          string
  source:          AffordanceSource
  /** Parameters bound from the evoking context (e.g. focus text, target name). */
  parameters:      Record<string, unknown>
  /** Bound target entity id, when the schema binds an entity. */
  targetEntityId?: string
  /** Entity id of the percept / known-entity that evoked this. */
  evokedBy?:       string
  /** Anticipated affective outcome −1..1 (learned, falling back to schema prior). */
  expectedValence: number
  /** Learned value estimate 0..1 for this schema in like contexts. */
  expectedReward:  number
  /** Normalized cost 0..1 in the current body state. */
  cost:            number
  /** Proceduralization 0..1 of the underlying schema (0 = deliberate, 1 = habit). */
  habitStrength:   number
  /** Preconditions satisfied in the current state, and nothing it requires lacking. */
  available:       boolean
  /**
   * What it requires that this offer does not hold — set only when that is the
   * one thing keeping it from being taken. Not "unavailable" to the mind: it can
   * will the act with the specifics; the field just cannot take it without them.
   */
  lacking?:        string[]
  /** Schema tags, carried so selection can route drives/risk without the registry. */
  tags:            string[]
  /** The ability's declared meaning (external effectors) — what it is for. */
  description?:    string
  /**
   * Top-down planning bias 0..1 — set when an executing plan's frontier step
   * projected this affordance (source 'plan'). It lifts activation in the
   * competition WITHOUT bypassing it (the plan biases; the field still decides).
   */
  planBias?:       number
  /**
   * Top-down volitional bias 0..1 — set when the executive DELIBERATELY willed this
   * affordance (source 'ideomotor'), carrying the confidence it decided with. Like
   * planBias it lifts activation without bypassing the competition: a willed act must
   * still out-compete the field, but it no longer arrives with the same standing as an
   * ambient possibility. Without this term the ideomotor leg created candidates the
   * arithmetic could not tell apart from idle ones, and a cheap unconditional reflex
   * ('express', cost 0.02) beat a deliberate 'reach-out' 176 times out of 176.
   */
  willBias?:       number
  /**
   * Learned social standing of this affordance's addressee, −1..1 (0 = neutral or
   * unknown). Set only for an act aimed at someone. Every input is LEARNED, none
   * hardcoded: ReputationTracker's trustworthiness — which is fed by
   * `interaction.occurred` and so only became live once inbound conversation reached
   * social cognition (#113) — weighted by that model's own confidence, plus the mind's
   * current affective tone as a gentle tilt on reaching out at all.
   *
   * This is what makes "they never answer me" reach the competition: it arrives as a
   * fading opinion of a person the mind formed itself and can revise, not as a damping
   * curve applied behind its back.
   */
  socialPrior?:    number
  /**
   * Policy availability 0..1 (POLICY_REAFFERENCE P2) — learned from refusals,
   * distinct from `available` (precondition satisfaction) and from competence.
   * Present only when < 1 (a refusal has dented it); absent ⇒ fully available,
   * so a never-refused Will's field is byte-identical. Damps positive activation
   * in the competition without flipping its sign, so a suppressed ability still
   * gets an occasional re-probe and can climb back as availability recovers.
   */
  availability?:   number
  /**
   * How much of this act's OWN footprint is still live, 1 → 0 (EXAFFERENCE P5).
   * Set when a consequence descriptor for the same (schema, target) has not yet
   * expired — the mind has just done this and does not yet know how it landed.
   *
   * Damps the pull to do it again, and decays back to 0 on its own, so a silence
   * that starts to matter can still out-compete it. Without this the executive's
   * standing `ideomotor.intent` outlived the act it produced: the same two
   * messages were delivered to the same person three times, ~21 ticks apart,
   * each time as though it were the first.
   */
  justEnacted?:    number
  /**
   * How much of a DELIBERATED verdict on this act is still standing, 1 → 0.
   *
   * The mirror of `justEnacted`: that one is the fading pull not to repeat
   * something done, this is the fading weight of having already chosen. Set
   * when System 2 resolved a contest in this act's favour and the settlement
   * has not yet aged out.
   *
   * It does two things with one quantity, which is why it is a quantity and not
   * a flag. The verdict gets force, so System 1 does not coin-flip its way to a
   * different answer on the next tick of the same flat field; and the margin to
   * the runner-up widens past the selector's gate, so System 2 is not recruited
   * for a question it has already answered. Flatness is what summons
   * deliberation — the verdict is what gives the field the shape it lacked.
   *
   * Without it, a live COO deliberated 149 times in 7 hours, median 17s apart,
   * re-reaching the same conclusion about an externally-blocked goal until she
   * wrote "this is a fact, not a diagnosis I need to reach again".
   */
  settled?:        number
  /** Provenance: the plan whose frontier step projected this affordance. */
  planId?:         string
  /** Provenance: the frontier step id — flows through to action.outcome so the plan advances. */
  stepId?:         string
  tick:            number
}

/**
 * PlanLink — where an act sits in a plan: the frontier step it serves, if any.
 * Rides on the `agency.outcome` so the PlanningEngine can advance the step the
 * act was committed from.
 *
 * NAMED, AND NAMED THIS, BECAUSE IT USED TO BE CALLED `provenance`
 * (SIGNAL_BOUNDARY P3). Two unrelated concepts shared that word in one codebase:
 * this one, and `SignalProvenance` — whether a signal came from the world or
 * from the mind's own act. The signal sense is the one the vocabulary needs, so
 * this one gives the word up. An inline `{ planId?, stepId? }` in three
 * signatures is also how the collision stayed invisible; a name can be grepped.
 */
export interface PlanLink {
  planId?: string
  stepId?: string
}

/**
 * EfferenceCopy — the forward model's prediction of an action's own consequences,
 * emitted *before* enaction so reafference has something to compare against.
 */
export interface EfferenceCopy {
  expectedValence:       number
  expectedReward:        number
  /** Optional predicted metric deltas the schema expects to cause. */
  predictedMetricDeltas?: Record<string, number>
}

/**
 * SchemaOutcome — reafference. The actual result of an enaction paired with what
 * was predicted, yielding the prediction error that drives all learning.
 */
export interface SchemaOutcome {
  schema:         string
  affordanceId:   string
  success:        boolean
  /** Actual outcome quality 0..1. */
  outcomeQuality: number
  predicted:      EfferenceCopy
  /** |predicted − actual| — the teaching signal. */
  surprise:       number
  tick:           number
}

/**
 * LearnedSkill — the persisted competence unit. This, not the transient
 * affordance field, is what travels in the PMA and makes a grown Will *act like
 * itself* after re-embodiment.
 */
export interface LearnedSkill {
  schema:            string
  /** Proceduralization 0..1 — rises with low-error success, decays with disuse. */
  habitStrength:     number
  /** Expected reward 0..1 (EMA over outcomes). */
  valueEstimate:     number
  /** Learned default parameters for this schema. */
  paramPriors:       Record<string, unknown>
  enactments:        number
  successes:         number
  /** Rolling mean |prediction error|. */
  avgPredictionError: number
  lastEnactedTick:   number
}

/** An affordance with its computed competition activation. */
export interface ScoredAffordance {
  affordance: Affordance
  activation: number
}

/**
 * SelectionResult — the outcome of the competition. `needsDeliberation` is set
 * when the field is ambiguous (high entropy) or the stakes are high, recruiting
 * the executive (LLM); otherwise the winner is enacted directly (System 1).
 */
export interface SelectionResult {
  winner:           ScoredAffordance | null
  field:            ScoredAffordance[]
  /** 0..1 ambiguity of the competition (1 = flat field, no clear winner). */
  entropy:          number
  needsDeliberation: boolean
}
