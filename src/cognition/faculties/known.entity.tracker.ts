// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/known.entity.tracker.ts
// ─────────────────────────────────────────────────────────────

/**
 * KnownEntityTracker — the cross-modal binder, and owner of the known-entity dossier.
 *
 * This is the faculty `base.sense.engine.ts` anticipates: it subscribes to every
 * `senses.*.percept` and accretes a dossier for whoever it came from and for each thing it
 * was about (ONTOLOGY §4.4) — the node for anything the Will has come to know (someone or
 * something). What a host places in the world is met the same way. It maintains the *perceptual /
 * subconscious* layer of that knowledge:
 *
 *   - familiarity   — mere-exposure: rises with each encounter, decays in absence
 *   - encounterCount, lastSeen
 *   - name          — when the channel supplies one (e.g. TextMessage.speakerName)
 *   - minds         — someone (true), something (false), or not settled, and what says so
 *   - resolutionConfidence — how identified this referent is (drives curiosity, Phase 3)
 *   - vouched       — the ids a host gave it, and what it said it is, apart from what the mind finds
 *
 * A world is full of things named after what they are, so a name their host gave neither
 * makes two of them one nor keeps either for good. What keeps a thing is the mind having
 * something of its own about it.
 *
 * It keeps the KINDS the mind knows as well (`concept`, ONTOLOGY §4.2). That this is a
 * valve is a belief, and what is known of valves is beliefs about them: what is kept
 * here is the word, whether those of it are someone or something, and on each dossier
 * an index of the kinds its beliefs say it is of.
 *
 * The *conscious* layer (facts learned in reasoning, a felt valence) is written separately
 * via `knownEntityUpdates` (Phase 2.2). The executive joins both, plus the social triple,
 * in `extractKnownEntities`. Identity is provisional: the `keid` is the referent the
 * senses supply — a dossier can exist long before the Will knows the entity's name.
 *
 * Part of the Social/Perceptual layer — runs every tick, synchronous, deterministic (R2):
 * all accretion/decay is a pure function of percepts + sim-tick.
 */

import type {
  Duration,
  Tick,
  SimulationContext,
  ReadonlySimulationState,
  StateCommands,
} from '#core/types'
import type { SimulationEngine, EngineResult, CognitiveEngine } from '#cognition/types'
import type { CognitiveEventSchema } from '#cognition/schema.registry'
import type { CognitiveEvent, CognitiveBus } from '#cognition/bus'
import type { Percept } from '#senses/index'
import { aboutOf, type SignalReferent } from '#senses/about'
import { GenerativeModel } from '#cognition/generative.model'
import { kindHeldIn } from '#faculties/semantic.engine/types'
import type { KnownEntityUpdate } from '#faculties/executive.engine/types'
import { TERMINAL_STATUSES } from '#faculties/planning.engine/types'
import {
  isReferentId, mintReferentId, canonicalOf, referentResolver, withHandle, readHandles, readVouched, kindsOf, mindsOf, toldKinds,
  beingWord, conceptIdOf, oneLine, CONCEPT_TYPE, MINDS_EVIDENCE,
  type Concept, type Handle, type MindsBy, type Vouched,
} from '#cognition/social.identity'
import { readEffectiveParams } from '#cognition/persona.prior'
import type { DeclaredKind } from '#cognition/world.description'

export interface KnownEntityTrackerConfig {
  /** How fast familiarity rises per encounter (saturating toward 1). Channel A: openness. */
  familiarityGrowthRate?: number
  /** How fast familiarity fades per tick without an encounter. */
  familiarityDecayRate?: number
  /** Gain on the curiosity-to-resolve drive — how readily the pull-to-know fires. Channel A: openness. */
  curiosityGain?: number
  /** EMA weight per action outcome — how fast a reliability judgment is revised. Channel A: analytical. */
  reliabilityRate?: number
  bus?: CognitiveBus
}

export interface KnownEntity {
  keid:                 string
  /** Someone (true) or something (false). Absent: not settled, and nothing is offered on it. */
  minds?:               boolean
  /** What settled it — the weaker never unsettles the stronger. */
  mindsBy?:             MindsBy
  /** The kinds its beliefs say it is of, the surest first. Read from them, never written to them. */
  is?:                  Array<{ concept: string; confidence: number }>
  /**
   * The host's own ids for it, and the kind it says each is of. One in here is a thing a
   * signal was about, or one the host placed: an identity vouched for, never fused with
   * another by its name. Never written to by the mind.
   */
  vouched?:             Vouched[]
  name?:                string
  /** Whose word the name is, while it is only the host's. Absent: a speaker's own, or the mind's. */
  nameBy?:              'host'
  /** Mere-exposure familiarity 0–1 — rises per encounter, decays in absence. */
  familiarity:          number
  /** Felt affective tone toward the entity (−1..1). Set by the conscious layer (2.2). */
  valence:              number
  /**
   * Track-record reliability 0–1 — does it perform/behave as expected? An EMA of action
   * outcomes targeting this entity. General (a car/tool/place/person can have one), distinct
   * from the *social* reputation of someone. 0.5 = unknown.
   */
  reliability:          number
  encounterCount:       number
  lastSeenTick:         Tick
  /** 0–1: how identified/coherent this referent is (a name + repeated encounters raise it). */
  resolutionConfidence: number
  /**
   * The ways this referent has been reachable, with the circumstances.
   *
   * Distinct from an ALIAS, and the distinction is load-bearing: an alias is
   * another NAME for the same referent (a transport user id), a handle is a
   * PLACE it can be reached. One person has one identity and several places, and
   * conflating them is what made "where should I say this?" unaskable.
   */
  handles:              Handle[]
  /**
   * Referents this one MIGHT be the same someone as, unresolved.
   *
   * A blocked merge used to vanish. `_recognise` will only absorb a THIN handle
   * into an established relationship — rightly, because fusing two real people
   * who share a name is the dangerous direction — so once the same human was
   * well-established on two channels they stayed two people permanently, and
   * nothing anywhere recorded the near-miss.
   *
   * A person does not silently fail here. They NOTICE — "hang on, is this the
   * same Mara?" — and then resolve it by asking. So the doubt is kept, shown, and
   * left for the mind to settle. Deliberately not a merge: this is a question,
   * and the answer is the mind's to give.
   */
  suspectedSameAs?:     string[]
}

/** Percept domains a mind is met through: what speaks there is someone. */
const SPOKEN_DOMAINS = new Set<string>([ 'audition' ])

// Per-entity curiosity (3.b): a *familiar* (≥) yet *unresolved* (<) referent earns a
// specific "get to know them" pull; it subsides once resolution reaches RESOLVED.
const CURIOUS_FAMILIARITY = 0.5
const CURIOUS_RESOLUTION   = 0.4
/**
 * Resolved enough to stop wondering — the point the curiosity goal completes at.
 *
 * Exported because the AffordanceSynthesizer offers `inspect` against referents
 * BELOW it. Two readers, one constant, deliberately: if the act that satisfies
 * curiosity and the goal that measures it disagreed about when something is
 * known, a mind could keep being offered a look at what it had already placed —
 * or stop being offered one while the goal it holds is still open.
 */
export const CURIOUS_RESOLVED = 0.6

// Forgetting (Phase 4). (Reliability rate is now a Channel-A developable field — analytical.)
const FORGET_FLOOR     = 0.02    // below this familiarity, an unidentified blip is forgotten

/**
 * Familiarity decay for a referent the mind has NOT resolved — no name, barely
 * identified. Two orders of magnitude faster than for a known someone, because
 * one rate cannot serve both: a face glimpsed once in a crowd should fade in
 * minutes, and a colleague should not.
 *
 * The forgetting gate already drew exactly this line (`!d.name &&
 * resolutionConfidence < CURIOUS_RESOLUTION`); only the rate did not, so slowing
 * decay enough for relationships to exist would have left every blip resident
 * forever. Same value the single shared rate used to have.
 */
const BLIP_DECAY_RATE  = 0.005

// Recognition (Phase 5) — guards against conflating two *different* people who share a
// name. Only recognise a still-thin handle (≤) into a known person, and never when both
// were active at the same time (two people talking at once ⇒ distinct, not one on two
// handles). Better to keep two records of one person (harmless) than fuse two people.
const RECOGNITION_MERGE_MAX_ENCOUNTERS = 8
const RECOGNITION_CONCURRENCY_WINDOW   = 20

/**
 * Ticks a kind is kept with nothing known of it. Its first is on its way for two of them,
 * through the integrator and into state; one said and taken back in a breath never comes.
 */
const KIND_KEPT_UNSAID = 5

const weightOf = ( by: MindsBy | undefined ): number => by ? MINDS_EVIDENCE.indexOf( by ) : -1

/** Whether this is someone or something, unless what already says so is stronger. */
function judge( d: KnownEntity, minds: boolean, by: MindsBy ): void {
  if( weightOf( by ) < weightOf( d.mindsBy ) ) return
  d.minds   = minds
  d.mindsBy = by
}

/** Take the host's word for it: one entry for each id, and the kind it says now. */
function vouch( d: KnownEntity, v: Vouched ): void {
  const held = d.vouched?.find( h => h.id === v.id )
  if( !held ) d.vouched = [ ...( d.vouched ?? [] ), { ...v } ]
  else if( v.is ) held.is = v.is
}

export class KnownEntityTracker implements SimulationEngine, CognitiveEngine {
  readonly name = 'known-entity-tracker'

  private _growthRate:     number
  private _decayRate:      number
  private _curiosityGain:  number
  private _reliabilityRate: number

  private _dossiers = new Map<string, KnownEntity>()
  // Recognition (Phase 5): alias keid → the canonical keid it was fused into. Incoming
  // references are redirected so an aliased referent never re-forms its own dossier.
  private _aliases = new Map<string, string>()
  /** The kinds the mind knows, by id. */
  private _concepts = new Map<string, Concept>()
  /** Since when no belief has been about a kind. One nothing is about is let go. */
  private _unsaid = new Map<string, Tick>()
  /** The kinds its host says there are, as of this tick, under the kind each is held as. Read and never kept. */
  private _toldKinds: ReadonlyMap<string, DeclaredKind> = new Map()
  /** True after dossiers have been rehydrated from persisted state on first tick. */
  private _restored = false

  // Buffered from senses.*.percept events; drained each tick in react().
  private _pendingEncounters: Array<{
    /** Who or what it came from. Absent for what was simply there to be perceived. */
    keid?: string; domain?: string; name?: string
    /** What it was about. */
    about?: readonly SignalReferent[]
    /** The place this encounter happened in, and whether it was a private one. */
    thread?: string; direct?: boolean
    /** What that place is called, where the channel offered a label. */
    threadName?: string
  }> = []
  // Buffered from known.entity.learned (the conscious / reasoning write-path, Phase 2.2).
  private _pendingConscious: Array<Omit<KnownEntityUpdate, 'learned'>> = []
  /** How many facts the mind holds about each referent, as of this tick. */
  private _facts = new Map<string, number>()
  /** Whoever and whatever the mind is bound to, wants something of, or is acting toward, as of this tick. */
  private _heldTo = new Set<string>()
  // Buffered from action.outcome — the reliability track-record signal (Phase 4).
  private _pendingOutcomes: Array<{ keid: string; signal: number }> = []

  /**
   * Aliases minted this tick, awaiting persistence. `_getOrCreate` runs deep inside
   * the drain loops with no access to the command list, and an alias that lives
   * only in memory is one the mind forgets on restart — every transport address
   * would mint a SECOND anchor next boot and the person would fork in two.
   */
  private _mintedAliases: Array<{ alias: string; canonical: string }> = []

  private _bus: CognitiveBus | null = null
  private readonly _model = new GenerativeModel()

  constructor( config: KnownEntityTrackerConfig = {} ){
    this._growthRate      = config.familiarityGrowthRate ?? 0.15
    // 0.005/tick spends the entire scale in 200 ticks — under four minutes at the
    // 1s tick a hosted Will actually runs on. Familiarity could therefore never
    // accumulate for a mind whose encounters are minutes apart, and it did not:
    // measured 0.00 on a fresh mind after 5 encounters, and 0.00 on a mind that
    // had banked 71. A permanently-zero signal is worse than a missing one — it
    // feeds the curiosity-to-resolve drive (which therefore never fired) and the
    // pruning order, both of which read it as "a total stranger".
    //
    // Mere exposure fades over days, not minutes. At 0.00002 a full scale takes
    // ~50k ticks (~14h at 1s), so someone met this morning is still familiar
    // tonight and a stranger from last month has genuinely faded.
    //
    // The deeper flaw stays: this is per-TICK, so a psychological timescale is
    // pinned to a host's tick rate. `react()` already receives the real delta —
    // expressing decay in experienced time is the actual fix, and it belongs with
    // the other per-tick decays rather than in this one engine alone.
    this._decayRate       = config.familiarityDecayRate  ?? 0.00002
    this._curiosityGain   = config.curiosityGain         ?? 1.0
    this._reliabilityRate = config.reliabilityRate       ?? 0.2
    this._bus = config.bus ?? null
  }
  attachBus( bus: CognitiveBus ): void { this._bus = bus }

  /**
   * Effective config = base engine-config-known-entity ⊕ persona-prior (Channel A). Read
   * each tick so the tracker's dispositions *develop*: openness raises familiarity growth +
   * the curiosity pull; analytical sharpens how fast reliability judgments are revised.
   */
  private _readConfigFromState( state: ReadonlySimulationState ): void {
    const p = readEffectiveParams( state, 'engine-config-known-entity')
    if( p.familiarityGrowthRate != null ) this._growthRate      = p.familiarityGrowthRate
    if( p.curiosityGain         != null ) this._curiosityGain   = p.curiosityGain
    if( p.reliabilityRate       != null ) this._reliabilityRate = p.reliabilityRate
  }

  // ── Engine interface ─────────────────────────────────────

  subscribes(): string[] { return [ 'senses.*', 'known.entity.learned', 'action.outcome' ] }
  publishes(): CognitiveEventSchema[] { return [] }

  onCognitiveEvent( e: CognitiveEvent ): StateCommands | void {
    this._model.observe( e.type, e.salience )

    // Conscious learning (the reasoning write-path), whole.
    if( e.type === 'known.entity.learned'){
      const u = e.payload as Omit<KnownEntityUpdate, 'learned'> | undefined
      if( u?.keid && u.keid !== 'agent-self') this._pendingConscious.push( u )
      return
    }

    // Acting on/with an entity and seeing how it went — the reliability track-record.
    if( e.type === 'action.outcome'){
      const o = e.payload as { targetEntityId?: string; success?: boolean; outcomeQuality?: number }
      if( o?.targetEntityId && o.targetEntityId !== 'agent-self')
        this._pendingOutcomes.push({ keid: o.targetEntityId, signal: o.success ? 1 : 0 })
      return
    }

    // Otherwise a senses.<domain>.percept — bind the perceived entity (sourceEntityId).
    const p = e.payload as Percept | undefined
    const keid  = p?.sourceEntityId
    const about = aboutOf( { about: p?.about } )
    // A reafferent percept is what her own act sensed: its source is herself acting
    // (`system:<schema>`), not something met. What it found is its `about`.
    if( !keid || keid === 'agent-self' || p!.provenance === 'reafferent'){
      if( about ) this._pendingEncounters.push({ about })
      return
    }

    // A channel-supplied display name rides on the raw input (e.g. TextMessage.speakerName).
    // A channel supplies the display name AND the place, both on the raw input.
    // `direct` is the one bit the Discord edge computed (`isDM`) and threw away
    // before the mind could see it — the single fact that decides whether this is
    // the right place for a given utterance.
    const raw  = p?.raw as { speakerName?: unknown; threadId?: unknown; direct?: unknown; threadName?: unknown } | undefined
    const name = typeof raw?.speakerName === 'string' ? raw.speakerName : undefined
    const thread = typeof raw?.threadId === 'string' ? raw.threadId : undefined
    const direct = typeof raw?.direct === 'boolean' ? raw.direct : undefined
    // What the place is CALLED. It has had a dossier since 0.9.0 and no way to be
    // named, so every place the mind knew rendered as "something".
    const threadName = typeof raw?.threadName === 'string' ? raw.threadName : undefined

    this._pendingEncounters.push({ keid, domain: p!.domain, name, thread, direct, threadName, ...( about ? { about } : {} ) })
  }

  snapshot(): Record<string, unknown> {
    return { trackedEntities: this._dossiers.size }
  }

  async react(
    _delta: Duration,
    tick: Tick,
    state: ReadonlySimulationState,
    _ctx: SimulationContext,
  ): Promise<EngineResult> {
    const commands: StateCommands = { set: [], metrics: [], delete: [] }

    // Channel A: effective dispositions = base ⊕ persona-prior (developed from traits).
    this._readConfigFromState( state )

    // Rehydrate from persisted known-entity dossiers on the first tick after a
    // snapshot/PMA restore — parity with attachment/reputation/theory-of-mind.
    if( !this._restored ){
      this._restoreFromState( state, commands )
      this._restored = true
    }

    this._heldTo    = this._readHeldTo( state )
    this._toldKinds = toldKinds( state.entities, this._aliases )

    // Familiarity fades a little each tick — absence dims the sense of an entity.
    for( const d of this._dossiers.values() )
      if( d.familiarity > 0 )
        d.familiarity = Math.max( 0, d.familiarity - ( this._fleeting( d, state ) ? BLIP_DECAY_RATE : this._decayRate ) )

    // What the host placed in the world, or changed there, is met too. Its percept is the
    // event, and state is where that is: on the bus it would be weighed twice, once there
    // and once as the entity every faculty already reads. It stands for two ticks, and is
    // met on the first of them, so a mind woken between the two does not meet it again.
    // Only exteroception says a thing `appeared` or was `modified`; what a sense laid down
    // has been heard on the bus.
    for( const e of state.entities.values() ){
      if( e.type !== 'percept' || ( e.metadata?.['tick'] as number ) !== tick - 1 ) continue
      if( e.metadata?.['changeType'] !== 'appeared' && e.metadata?.['changeType'] !== 'modified') continue
      const about = aboutOf( { about: e.metadata['about'] } )
      if( about ) this._pendingEncounters.push({ about })
    }

    // Drain encounters — each percept is an exposure that re-warms familiarity.
    let touched = false
    for( const enc of this._pendingEncounters.splice( 0 ) ){
      // Each is met once in one signal, whatever parts it plays there.
      const met = new Set<string>()
      for( const a of enc.about ?? [] ){
        const d = this._vouchedFor( a, tick )
        if( !d || met.has( d.keid ) ) continue
        met.add( d.keid )
        if( enc.keid !== undefined && canonicalOf( this._aliases, enc.keid ) === d.keid ) continue   // it is who this came from
        this._meet( d, tick )
        touched = true
      }
      if( enc.keid === undefined ) continue

      const d     = this._getOrCreate( enc.keid, tick )
      const spoke = SPOKEN_DOMAINS.has( enc.domain! )
      judge( d, spoke, spoke ? 'voice' : 'sense')
      if( spoke ) delete d.nameBy   // what somebody is called when they speak is their name, whoever said it first
      this._meet( d, tick )
      // Where this happened is part of what happened. Merged, not appended:
      // meeting someone again in a place already known is news about that place,
      // not a new way to reach them.
      if( enc.thread ){
        // A PLACE others can hear is a referent too, with a dossier of its own.
        //
        // It earns exactly the same things a person does: familiarity with it, a
        // felt valence toward it, and a reliability that means something real —
        // whether the mind gets answered there. A place nobody replies in is a
        // fact about the PLACE as much as about the people in it.
        //
        // A private thread is deliberately excluded: it is not a place, it is the
        // person. Giving it a dossier would double every someone.
        const place = enc.direct === false ? this._getOrCreate( enc.thread, tick ) : undefined
        if( place ){
          judge( place, false, 'sense')
          if( !met.has( place.keid ) ) this._meet( place, tick )
          // It learns its name the same way a person does — from what the channel
          // offers, and only while it has none. Re-taken every encounter it would
          // churn the cached prompt on a rename; more to the point, a name the mind
          // already holds is the mind's, not the platform's.
          if( enc.threadName && !place.name ) place.name = oneLine( enc.threadName )
          place.resolutionConfidence = this._resolution( place )
        }

        d.handles = withHandle( d.handles, {
          keid: enc.thread, lastSeenTick: tick,
          ...( enc.direct === undefined ? {} : { private: enc.direct } ),
          ...( place ? { place: place.keid } : {} ),
        } )
      }
      if( enc.name && !d.name ) d.name = oneLine( enc.name )   // learn a name the channel offers
      d.resolutionConfidence = this._resolution( d )
      touched = true
    }

    // Drain conscious updates — a name learned in reasoning, a felt valence (eased
    // toward, not slammed), what something is. A known someone can exist here with no
    // perceptual encounter.
    const told = this._pendingConscious.splice( 0 )
    // The kinds first, all of them: "a seedling is something" may be said before "this
    // is a seedling" in the one breath, and would be taken for somebody of that name.
    for( const u of told )
      for( const word of ( Array.isArray( u.is ) ? u.is : [ u.is ] ) as unknown[] )
        if( typeof word === 'string' && word.trim() ) this._conceive( word )

    for( const u of told ){
      // About a kind, and not about anything of it. Somebody who goes by the word comes first.
      const kind = this._known( u.keid ) ? undefined : this._kindCalled( u.keid )
      if( kind ){
        if( typeof u.minds === 'boolean') kind.minds = u.minds
        if( typeof u.sameAs === 'string' && !this._known( u.sameAs ) ) this._fuseKinds( kind, u.sameAs, commands )
        continue
      }

      const d = this._meant( u.keid, u.name, tick )
      if( !d ) continue

      // "These two are the same person." The mind settling a doubt the heuristic
      // was not entitled to settle — it has reasons a name-match does not, usually
      // because somebody just told it. Allowed to fuse two ESTABLISHED referents,
      // which is exactly what `_recognise` refuses to do on its own.
      if( u.sameAs ){
        const other = this._known( u.sameAs )
        if( other && other.keid !== d.keid ) this._fuse( d, other, commands )
      }

      // Saying the name its host gave it is calling it that, and not naming it.
      if( u.name && !( d.nameBy === 'host' && u.name.trim().toLowerCase() === d.name?.toLowerCase() ) ){
        d.name = u.name
        delete d.nameBy
      }
      if( typeof u.minds === 'boolean') judge( d, u.minds, 'verdict')
      if( u.feeling != null )
        d.valence = Math.max( -1, Math.min( 1, d.valence + 0.5 * ( u.feeling - d.valence ) ) )
      d.resolutionConfidence = this._resolution( d )
      touched = true
    }

    // Drain action outcomes — reliability is a track record, earned by how the entity
    // performs when acted on (general: a tool, a place, or a person). Only updates an
    // already-known referent (acting on something you've never perceived doesn't conjure it).
    for( const o of this._pendingOutcomes.splice( 0 ) ){
      // Through the alias table: an `action.outcome` names its target the way the
      // ACTOR did — a transport address, or whatever the host called it — and the
      // dossier lives under the anchor. Reading `_dossiers` raw here silently
      // dropped every outcome once addresses became aliases, so a referent could
      // never earn or lose reliability again.
      const d = this._dossiers.get( canonicalOf( this._aliases, o.keid ) )
      if( !d ) continue
      d.reliability = Math.max( 0, Math.min( 1, d.reliability + this._reliabilityRate * ( o.signal - d.reliability ) ) )
      touched = true
    }

    // What the mind has learned about each referent, from the beliefs it holds. Read
    // here and not counted as facts arrive: a fact can fade, be let go, or turn out to
    // be about somebody else, and then it no longer tells anyone apart. A belief with no
    // `lastUpdatedAt` is a copy on its way to being one (semantic.engine/integrator).
    // What it IS is among them, and is indexed apart (`is`).
    const facts = new Map<string, number>()
    const is    = new Map<string, Map<string, number>>()
    for( const e of state.entities.values() ){
      if( e.type !== 'belief' || e.metadata?.['lastUpdatedAt'] === undefined ) continue
      const about = e.metadata['about']
      if( !Array.isArray( about ) ) continue
      const meant = ( about as string[] ).map( id => canonicalOf( this._aliases, id ) )
      const held  = kindHeldIn({ about: meant, relation: e.metadata['relation'] })
      if( held ){
        const of = is.get( held.keid ) ?? new Map<string, number>()
        of.set( held.concept, ( e.metadata['confidence'] as number ) ?? 0 )
        is.set( held.keid, of )
      }
      for( const id of meant ) this._takeUp( id )
      for( const id of meant )
        // A thing's kind is not one more fact beside itself (_resolution counts it).
        if( !held || id === held.concept ) facts.set( id, ( facts.get( id ) ?? 0 ) + 1 )
    }
    const placedBy = ( d: KnownEntity ): string => `${ this._facts.get( d.keid ) ?? 0 }|${ kindsOf( d, this._aliases ).length }|${ d.minds }`
    const before   = new Map( [ ...this._dossiers.values() ].map( d => [ d.keid, placedBy( d ) ] ) )
    this._facts    = facts

    for( const d of this._dossiers.values() ){
      const of = is.get( d.keid )
      if( !of ){ delete d.is; continue }
      d.is = [ ...of ].map( ( [ concept, confidence ] ) => ( { concept, confidence } ) )
               .sort( ( a, b ) => b.confidence - a.confidence || ( a.concept < b.concept ? -1 : 1 ) )
    }
    // A kind goes with the last thing known of it: a belief about it, something it is the
    // host's word for, or that those of it are someone or something. The last is the
    // mind's own finding. Let go with the last delivery that passed, it had to be found
    // again for the next.
    const vouchedKinds = new Set<string>()
    for( const d of this._dossiers.values() )
      for( const v of d.vouched ?? [] )
        if( v.is ) vouchedKinds.add( v.is = canonicalOf( this._aliases, v.is ) )
    for( const [ id, kind ] of [ ...this._concepts ] ){
      const since = this._unsaid.get( id )
      if( facts.has( id ) || vouchedKinds.has( id ) || kind.minds !== undefined ) this._unsaid.delete( id )
      else if( since === undefined ) this._unsaid.set( id, tick )
      else if( tick - since >= KIND_KEPT_UNSAID ){
        this._concepts.delete( id )
        this._unsaid.delete( id )
        commands.delete!.push( id )
      }
    }
    this._settleMinds()
    for( const d of this._dossiers.values() )
      if( before.get( d.keid ) !== placedBy( d ) ) d.resolutionConfidence = this._resolution( d )

    // Recognition (Phase 5): two referents the Will has resolved to the *same name* are very
    // likely the same someone — fuse them. Human-mind-like: provisional (two people *can*
    // share a name — it may be wrong) and reversible (the alias entity can be removed);
    // deterministic (normalised-name match; the more-familiar referent is canonical, ties by
    // keid order). The alias record lets reads of the triple/beliefs under the old keid
    // resolve to the canonical, without destructive re-keying.
    if( this._recognise( commands ) ) touched = true

    // No count cap. Past 50 the least-held referents were dropped from memory — and
    // NOT from state, so they were forgotten in-session and restored on the next
    // boot, taking their reputation, theory-of-mind model and attachment bond with
    // them meanwhile. A team server passes 50 people and rooms in a week. What a
    // mind lets go of is the forgetting below (LOSSLESS P3).

    // Forgetting (Phase 4): an unidentified blip that has faded out of familiarity is let
    // go — dropped from memory and the persisted entity deleted. A named/resolved entity is
    // identity-constitutive and kept (it rides the attachment×salience PMA, not forgotten),
    // and so is whatever the mind has something of its own about (`_fleeting`).
    const gone = [ ...this._dossiers.values() ].filter( d => d.familiarity < FORGET_FLOOR && this._fleeting( d, state ) )
    this._forget( gone, state, commands )

    // Persist anchors minted this tick BEFORE the dossiers that depend on them.
    for( const { alias, canonical } of this._mintedAliases.splice( 0 ) )
      commands.set!.push({ id: `kea-${ alias }`, type: 'known-entity-alias',
        metadata: { aliasKeid: alias, canonicalKeid: canonical } })

    // Persist dossiers (the perceptual layer of the known-entity node).
    for( const d of this._dossiers.values() ){
      if( d.encounterCount === 0 && !d.name ) continue   // keep a named-but-unseen someone
      commands.set!.push({
        id:   `ke-${d.keid}`,
        type: 'known-entity',
        metadata: {
          keid:                 d.keid,
          ...( d.mindsBy ? { minds: d.minds, mindsBy: d.mindsBy } : {} ),
          ...( d.is      ? { is: d.is } : {} ),
          ...( d.vouched ? { vouched: d.vouched.map( v => ( { ...v } ) ) } : {} ),
          ...( this._unremarked( d ) ? { unremarked: true } : {} ),
          name:                 d.name,
          ...( d.nameBy  ? { nameBy: d.nameBy } : {} ),
          familiarity:          d.familiarity,
          valence:              d.valence,
          reliability:          d.reliability,
          encounterCount:       d.encounterCount,
          lastSeenTick:         d.lastSeenTick,
          resolutionConfidence: d.resolutionConfidence,
          handles:              d.handles,
          ...( d.suspectedSameAs?.length ? { suspectedSameAs: d.suspectedSameAs } : {} ),
        },
      })
    }

    for( const c of this._concepts.values() )
      commands.set!.push({ id: c.id, type: CONCEPT_TYPE,
        metadata: { name: c.name, ...( c.minds === undefined ? {} : { minds: c.minds } ) } })

    commands.metrics!.push([ 'known_entity.tracked', this._dossiers.size ])

    // Curiosity-to-resolve (Phase 3.a): a felt pull to learn more about the entities the
    // Will keeps meeting but barely knows. Peaks for a *familiar yet unresolved* referent
    // (high familiarity × low resolution); near-zero for strangers (unfamiliar) and for the
    // well-known (resolved). The aggregate is the strongest such case — GoalManager turns a
    // sustained drive into an epistemic "get to know them" goal that resolves as the Will
    // learns: what it is told about them raises resolution, which lowers the drive.
    let curiosity = 0
    for( const d of this._dossiers.values() )
      curiosity = Math.max( curiosity, d.familiarity * ( 1 - d.resolutionConfidence ) )
    // Channel A (openness): a more open/curious Will feels the pull-to-know more readily.
    commands.metrics!.push([ 'drive.curiosity_resolve', Math.min( 1, curiosity * this._curiosityGain ) ])

    // Per-entity curiosity (Phase 3.b): the vivid "who *was* that?". For a familiar-yet-
    // unresolved referent, raise a specific pull — an attention.demand that GoalManager turns
    // into a per-keid goal "get to know <name|someone>", completing on *that* referent's
    // resolution. Cleared once resolved. (keid is sanitised for the metric-condition parser,
    // which only accepts [\w.] names — keids may contain ':' e.g. web:42.)
    for( const d of this._dossiers.values() ){
      if( d.familiarity < CURIOUS_FAMILIARITY ) continue          // only ones that matter
      const skeid = d.keid.replace( /[^\w.]/g, '_')
      // For the goal that waits on it. A metric is never taken back, so one is begun only
      // for somebody there is still something to find out about.
      const metric = `known_entity.${skeid}.resolution`
      if( d.resolutionConfidence < CURIOUS_RESOLVED || state.metrics.has( metric ) )
        commands.metrics!.push([ metric, d.resolutionConfidence ])

      if( d.resolutionConfidence < CURIOUS_RESOLUTION )
        commands.set!.push({
          id:   `curiosity-${d.keid}`,
          type: 'attention.demand',
          metadata: {
            generatesGoal:           true,
            goalDescription:         `Get to know ${ d.name ?? `${ beingWord( d.minds ) } I keep encountering` }${ d.vouched ? ` (${ d.vouched[ 0 ]!.id })` : '' }`,
            goalPriority:            0.45,
            goalTags:                [ 'curiosity', 'known-entity', `keid:${d.keid}` ],
            goalCompletionType:      'metric',
            goalCompletionCondition: `${ metric } >= ${CURIOUS_RESOLVED}`,
          },
        })
      else if( state.entities.has(`curiosity-${d.keid}`) )
        commands.delete!.push(`curiosity-${d.keid}`)            // resolved → the pull subsides
    }

    if( touched && this._bus ){
      const predErr = this._model.observe('known_entity.count', this._dossiers.size )
      if( !predErr.gated )
        this._bus.publish({ type: 'known.entity.updated', version: 1, sourceEngine: this.name,
          salience: Math.max( 0.2, predErr.salience ), payload: { tracked: this._dossiers.size } })
    }

    return { commands }
  }

  // ── Public API ───────────────────────────────────────────

  /** The dossier for a referent, if the Will has one. */
  /**
   * The dossier for anything that names this referent — its anchor, or any address
   * it has been met at.
   *
   * Alias-aware because a caller has no business knowing the anchor. This read
   * `_dossiers.get(keid)` raw, so the moment addresses became aliases of a minted
   * anchor, every caller holding a transport id got `undefined` — the mind would
   * have looked up someone it knows perfectly well and found a stranger. The
   * existing Phase-4 tests caught it, which is exactly what they are for.
   */
  getDossier( keid: string ): KnownEntity | undefined {
    return this._dossiers.get( canonicalOf( this._aliases, keid ) )
  }

  // ── Internal ─────────────────────────────────────────────

  /**
   * Absorb `alias` into `canon` — one someone where there were two.
   *
   * Shared by the recognition heuristic and by the mind's own `sameAs` verdict,
   * because "these are the same person" must mean the same thing whichever
   * concluded it. The only difference is who is ENTITLED to conclude it: the
   * heuristic will not absorb an established relationship, the mind may, because
   * it has reasons a name-match does not — usually that somebody just told it.
   *
   * Routes MOVE. This used to delete the absorbed dossier and keep only a
   * redirect, so the mind concluded "same person" and in the same breath threw
   * away the second way to reach them.
   */
  private _fuse( canon: KnownEntity, alias: KnownEntity, commands: StateCommands ): void {
    canon.encounterCount       += alias.encounterCount
    canon.familiarity           = Math.max( canon.familiarity, alias.familiarity )
    canon.resolutionConfidence  = Math.max( canon.resolutionConfidence, alias.resolutionConfidence )
    canon.lastSeenTick          = Math.max( canon.lastSeenTick as unknown as number, alias.lastSeenTick as unknown as number ) as unknown as Tick
    canon.valence               = ( canon.valence + alias.valence ) / 2
    canon.reliability           = ( canon.reliability + alias.reliability ) / 2
    if( alias.name && ( !canon.name || ( canon.nameBy && !alias.nameBy ) ) ){
      canon.name = alias.name
      if( alias.nameBy ) canon.nameBy = alias.nameBy
      else delete canon.nameBy
    }
    for( const v of alias.vouched ?? [] ) vouch( canon, v )
    if( alias.mindsBy && weightOf( alias.mindsBy ) > weightOf( canon.mindsBy ) ) judge( canon, alias.minds!, alias.mindsBy )
    for( const h of alias.handles ) canon.handles = withHandle( canon.handles, h )

    // The doubt is answered — on both sides, and about each other only. A
    // suspicion left standing after the fusion would have the mind keep wondering
    // about a question it has already settled.
    const settled = ( held: string[] | undefined ): string[] | undefined => {
      const out = ( held ?? [] ).filter( k => k !== alias.keid && k !== canon.keid )
      return out.length > 0 ? out : undefined
    }
    canon.suspectedSameAs = settled([ ...( canon.suspectedSameAs ?? [] ), ...( alias.suspectedSameAs ?? [] ) ])

    // Every address that pointed at the absorbed referent must now point here, or
    // the next message from one of them mints the person all over again.
    for( const [ a, c ] of this._aliases )
      if( c === alias.keid ) this._aliases.set( a, canon.keid )

    this._dossiers.delete( alias.keid )
    this._aliases.set( alias.keid, canon.keid )
    commands.delete!.push(`ke-${ alias.keid }`)
    commands.set!.push({ id: `kea-${ alias.keid }`, type: 'known-entity-alias',
      metadata: { aliasKeid: alias.keid, canonicalKeid: canon.keid } })
  }

  /**
   * Resolution confidence: a learned name identifies a referent, and so does meeting them
   * again and knowing something about them. A fact says as much as two meetings.
   *
   * Knowing what a THING is, is most of knowing it: nobody has to get to know a parcel,
   * and that holds from the moment its host says it is one. Someone is more than their
   * kind, and for them it is a fact like any other.
   */
  private _resolution( d: KnownEntity ): number {
    const kinds  = kindsOf( d, this._aliases ).length
    const placed = kinds > 0 && ( d.minds === false || ( d.minds === undefined && !!d.vouched?.some( v => v.is ) ) )
    const facts  = ( this._facts.get( d.keid ) ?? 0 ) + ( placed ? 0 : kinds )
    return Math.min( 1, ( d.name ? 0.4 : 0 ) + ( placed ? 0.6 : 0 ) + Math.min( 0.6, d.encounterCount * 0.05 + facts * 0.1 ) )
  }

  // ── Kinds ────────────────────────────────────────────────

  /** The kind a word names, when the mind holds one, or was told of one and now says something of it itself. */
  private _kindCalled( word: string ): Concept | undefined {
    const id = canonicalOf( this._aliases, conceptIdOf( word ) )
    this._takeUp( id )
    return this._concepts.get( id )
  }

  /**
   * Hold a kind the mind was only told of, now that it knows something of it itself: what
   * it found is its own, and outlasts the place that told it. Only the word is taken. What
   * was SAID of the kind stays the host's (ONTOLOGY §4.5).
   */
  private _takeUp( id: string ): void {
    const told = this._toldKinds.get( id )
    if( told && !this._concepts.has( id ) ) this._conceive( told.name )
  }

  /** Begin a kind, the first time something is said to be of it. */
  private _conceive( word: string ): void {
    const id = canonicalOf( this._aliases, conceptIdOf( word ) )
    if( !this._concepts.has( id ) ) this._concepts.set( id, { id, name: oneLine( word ) } )
    this._unsaid.delete( id )   // its belief is on its way, even if the last one has just gone
  }

  /** Another word for a kind the mind holds, whether or not it held that word as a kind too. */
  private _fuseKinds( canon: Concept, word: string, commands: StateCommands ): void {
    const id = canonicalOf( this._aliases, conceptIdOf( word ) )
    if( !word.trim() || id === canon.id ) return
    const alias = this._concepts.get( id )
    if( alias ){
      canon.minds ??= alias.minds
      this._concepts.delete( id )
      commands.delete!.push( id )
    }
    this._aliases.set( id, canon.id )
    this._mintedAliases.push({ alias: id, canonical: canon.id })
  }

  /**
   * Whether each referent nothing stronger has spoken for is someone or something, as the
   * surest of its kinds that says. What it found this to be comes before what the host
   * calls it, and what it found of a kind before what it was told of one.
   *
   * Only from the kind to the thing. That the one helper it has met is someone does not
   * make helpers so: the next may be a trolley, and drawing that conclusion is for the mind.
   */
  private _settleMinds(): void {
    for( const d of this._dossiers.values() ){
      if( weightOf( d.mindsBy ) > weightOf('kind') ) continue
      const says = kindsOf( d, this._aliases ).map( id => this._concepts.get( id )?.minds ?? this._toldKinds.get( id )?.minds ).find( m => m !== undefined )
      if( says !== undefined ){ d.minds = says; d.mindsBy = 'kind' }
      else if( d.mindsBy === 'kind'){
        // Its kinds no longer say. What it was before them: perceived, or only heard of,
        // which is all that being named in a signal comes to (§4.4).
        delete d.minds; delete d.mindsBy
        if( d.encounterCount > 0 && !d.vouched ) judge( d, false, 'sense')
      }
    }
  }

  // ── Meeting, keeping and letting go ──────────────────────

  /** One more time with it. */
  private _meet( d: KnownEntity, tick: Tick ): void {
    d.encounterCount      += 1
    d.familiarity          = Math.min( 1, d.familiarity + this._growthRate * ( 1 - d.familiarity ) )
    d.lastSeenTick         = tick
    d.resolutionConfidence = this._resolution( d )
  }

  /**
   * A thing a signal is about, by the id its host gave it. Whether it is someone or
   * something is not settled by that: a customer is named in the same place as a parcel,
   * and nobody asked the host which is which.
   *
   * An anchor is the mind's id and not the host's, so one handed back means who it means,
   * and nobody when it is no longer held.
   */
  private _vouchedFor( a: SignalReferent, tick: Tick ): KnownEntity | undefined {
    if( isReferentId( a.id ) ) return this._dossiers.get( canonicalOf( this._aliases, a.id ) )

    const d = this._getOrCreate( a.id, tick )
    if( a.is ) this._conceive( a.is )
    vouch( d, { id: a.id, ...( a.is ? { is: canonicalOf( this._aliases, conceptIdOf( a.is ) ) } : {} ) } )
    if( a.name && ( !d.name || d.nameBy === 'host') ){ d.name = a.name; d.nameBy = 'host' }
    return d
  }

  /** Whoever and whatever has a claim on the mind that is not a belief: a bond, a goal or a plan still open, an act on its way. */
  private _readHeldTo( state: ReadonlySimulationState ): Set<string> {
    const refs = new Set<string>()
    const hold = ( ref: unknown ): void => { if( typeof ref === 'string' && ref ) refs.add( ref ) }

    for( const e of state.entities.values() ){
      const m = ( e.metadata ?? {} ) as Record<string, unknown>
      switch( e.type ){
        case 'attachment.bond':
          hold( m['keid'] )
          break
        case 'goal':
        {
          const tags = Array.isArray( m['tags'] ) ? m['tags'] as unknown[] : []
          // Wondering who or what it is, is raised from here and is no claim: the two
          // would keep each other for good, long after the thing itself had passed.
          if( m['status'] === 'completed' || m['status'] === 'abandoned' || tags.includes('curiosity') ) break
          hold( m['targetEntityId'] ); hold( m['requestingEntityId'] )
          for( const t of tags )
            if( typeof t === 'string' && t.startsWith('keid:') ) hold( t.slice( 'keid:'.length ) )
          break
        }
        case 'plan':
          if( !TERMINAL_STATUSES.includes( m['status'] as string ) )
            for( const s of Array.isArray( m['steps'] ) ? m['steps'] as Array<{ targetEntityId?: unknown }> : [] ) hold( s?.targetEntityId )
          break
        case 'agency.intent': case 'ideomotor.intent': case 'plan.prior':
          hold( m['targetEntityId'] )
      }
    }

    if( refs.size === 0 ) return refs
    const who = referentResolver( this._aliases, this._dossiers.values() )
    return new Set( [ ...refs ].flatMap( ref => who( ref ) ?? [] ) )
  }

  /**
   * Whether the mind has anything of its own about it: a fact, a kind, a feeling or a
   * verdict it gave, a name that is not only the host's, or a claim on it (`_readHeldTo`).
   */
  private _remarked( d: KnownEntity ): boolean {
    return !!this._facts.get( d.keid ) || !!d.is || d.valence !== 0 || d.mindsBy === 'verdict'
      || ( !!d.name && d.nameBy !== 'host' ) || this._heldTo.has( d.keid )
  }

  /** A thing it knows only because signals were about it, and has nothing of its own about. Not one that has spoken. */
  private _unremarked( d: KnownEntity ): boolean {
    return !!d.vouched && d.mindsBy !== 'voice' && !this._remarked( d )
  }

  /**
   * Whether it fades as any blip does, and is let go of when it has. Not while the host
   * still has it standing there: that it did not change is no reason to forget it.
   */
  private _fleeting( d: KnownEntity, state: ReadonlySimulationState ): boolean {
    if( d.vouched?.some( v => state.entities.has( v.id ) ) ) return false
    if( d.vouched && d.mindsBy !== 'voice') return this._unremarked( d )
    return !d.name && d.resolutionConfidence < CURIOUS_RESOLUTION && !this._facts.get( d.keid ) && !d.is
  }

  /**
   * Let go of these, and of all that was kept only for them: their curiosity, and each
   * address that would mint the same anchor if it came again. One that would not was
   * joined to them by the mind, and is kept, or it would have to find that out twice.
   */
  private _forget( gone: readonly KnownEntity[], state: ReadonlySimulationState, commands: StateCommands ): void {
    if( gone.length === 0 ) return
    const ids = new Set( gone.map( d => d.keid ) )
    for( const keid of ids ){
      this._dossiers.delete( keid )
      commands.delete!.push(`ke-${ keid }`)
      if( state.entities.has(`curiosity-${ keid }`) ) commands.delete!.push(`curiosity-${ keid }`)
    }
    for( const [ alias, keid ] of [ ...this._aliases ] )
      if( ids.has( keid ) && mintReferentId( alias ) === keid ){
        this._aliases.delete( alias )
        commands.delete!.push(`kea-${ alias }`)
      }
  }

  /** Whoever a reference means, by the one rule for that (social.identity), over what is held now. */
  private _known( ref: string ): KnownEntity | undefined {
    const keid = referentResolver( this._aliases, this._dossiers.values() )( ref )
    return keid ? this._dossiers.get( keid ) : undefined
  }

  /**
   * Who or what the mind means by `ref` when it records what it learned of them — or a
   * new record, when it has never met what it means. Whether that is someone is not
   * settled by its having heard of them.
   *
   * Every address the mind is shown belongs to someone already held here, so a lone
   * reference that finds nobody is a name it has heard, and that is what they are called.
   * It was taken for an address: an anchor was minted for the word itself, with no name,
   * so a person known as two was never noticed, and what was felt toward them was let go
   * on the next tick. An address nobody was met at, with no name, says nothing to hold.
   */
  private _meant( ref: string, name: string | undefined, tick: Tick ): KnownEntity | undefined {
    const held = this._known( ref )
    if( held ) return held
    if( name && name.trim().toLowerCase() !== ref.trim().toLowerCase() ) return this._getOrCreate( ref, tick )
    if( ref.includes(':') ) return undefined

    const d = this._getOrCreate( mintReferentId( ref.trim().toLowerCase() ), tick )
    d.name ??= ref.trim()
    return d
  }

  /**
   * Fuse dossiers that have resolved to the same name into one canonical referent. Returns
   * true if any merge happened. Pure + deterministic.
   *
   * Two things vouched for are never one by their name, and a name that two of them bear
   * says nothing about who else bears it (ONTOLOGY §4.4).
   */
  private _recognise( commands: StateCommands ): boolean {
    const byName = new Map<string, KnownEntity[]>()
    for( const d of this._dossiers.values() )
      if( d.name ){
        const n = d.name.trim().toLowerCase()
        const g = byName.get( n ); g ? g.push( d ) : byName.set( n, [ d ] )
      }

    let merged = false
    for( const bearers of byName.values() ){
      const group = bearers.filter( d => d.vouched ).length > 1 ? bearers.filter( d => !d.vouched ) : bearers
      if( group.length < 2 ) continue
      // canonical = most familiar; ties broken lexicographically for replay stability.
      group.sort( ( a, b ) => b.familiarity - a.familiarity || ( a.keid < b.keid ? -1 : 1 ) )
      const canon = group[0]!
      for( const alias of group.slice( 1 ) ){
        // Conservative: don't fuse two people who merely share a name. Skip if the absorbed
        // handle is already an established relationship, or if both were active concurrently
        // (two interlocutors at once ⇒ distinct). A same-name match alone is too weak.
        const gap = Math.abs( ( canon.lastSeenTick as unknown as number ) - ( alias.lastSeenTick as unknown as number ) )

        // Concurrency is evidence AGAINST: two people talking at once are two
        // people, and there is nothing to wonder about. Say nothing.
        if( gap < RECOGNITION_CONCURRENCY_WINDOW ) continue

        // Establishment is merely insufficient evidence FOR. The two may well be
        // one someone; the heuristic is just not entitled to decide it, because
        // absorbing an established relationship would take a real person's
        // history with them. So the mind is told, and gets to settle it itself —
        // usually the way anyone would, by asking. So it is when a host vouches for one of
        // two it has met: a supplier called Delta and a caller called Delta may be two.
        // Only somebody it has merely heard of is whoever then turned up.
        const vouchedApart = !!( canon.vouched || alias.vouched ) && canon.encounterCount > 0 && alias.encounterCount > 0
        if( alias.encounterCount >= RECOGNITION_MERGE_MAX_ENCOUNTERS || vouchedApart ){
          for( const [ a, b ] of [ [ canon, alias ], [ alias, canon ] ] as const ){
            const held = a.suspectedSameAs ?? []
            if( !held.includes( b.keid ) ) a.suspectedSameAs = [ ...held, b.keid ].sort()
          }
          merged = true   // the doubt is a change worth persisting
          continue
        }

        this._fuse( canon, alias, commands )
        merged = true
      }
    }
    return merged
  }

  /**
   * The dossier for a referent, minting its anchor the first time it is met.
   *
   * A transport address arriving here (`discord:1019…`) is not an identity, it is
   * a way the world happened to name someone. So it becomes an ALIAS of a fresh
   * `ke:` anchor, and the dossier lives under the anchor. Everything downstream —
   * reputation, theory-of-mind, attachment, goals, the PMA — keeps working
   * untouched: it still sees one opaque string per referent, which is simply no
   * longer a route. The same human met later on another channel resolves to this
   * same anchor instead of becoming a second person nobody could connect.
   */
  private _getOrCreate( keid: string, tick: Tick ): KnownEntity {
    keid = canonicalOf( this._aliases, keid )   // an alias lands on the canonical dossier
    const existing = this._dossiers.get( keid )
    if( existing ) return existing

    // Mint the anchor for a transport address seen for the first time. Deterministic
    // from that address, so a replay of a recorded run mints the same id (R2).
    let anchor = keid
    if( !isReferentId( keid ) ){
      anchor = mintReferentId( keid )
      // Thirty-two bits: of ten thousand ids, one mind in a hundred has two that mint the
      // same anchor, and they would be one thing from then on. Minted again from both
      // until it is free. One held with no address that minted it is this one, from an
      // artifact saved before they were carried.
      const taken = ( a: string ): boolean => this._dossiers.has( a )
        && [ ...this._aliases ].some( ( [ alias, to ] ) => to === a && mintReferentId( alias ) === a )
      while( taken( anchor ) ) anchor = mintReferentId(`${ anchor } ${ keid }`)
      this._aliases.set( keid, anchor )
      this._mintedAliases.push({ alias: keid, canonical: anchor })
      const already = this._dossiers.get( anchor )
      if( already ) return already
    }

    const d: KnownEntity = {
      keid:                 anchor,
      familiarity:          0,
      valence:              0,
      reliability:          0.5,   // unknown until acted on
      encounterCount:       0,
      lastSeenTick:         tick,
      resolutionConfidence: 0,
      handles:              [],
    }
    this._dossiers.set( anchor, d )
    return d
  }

  private _restoreFromState( state: ReadonlySimulationState, commands: StateCommands ): void {
    // Recognised aliases first, so incoming references redirect to the canonical referent.
    for( const entity of state.entities.values() )
      if( entity.type === 'known-entity-alias'){
        const a = entity.metadata?.['aliasKeid'] as string | undefined
        const c = entity.metadata?.['canonicalKeid'] as string | undefined
        if( a && c ) this._aliases.set( a, c )
      }

    for( const entity of state.entities.values() ){
      if( entity.type === CONCEPT_TYPE ){
        const { name, minds } = ( entity.metadata ?? {} ) as Partial<Concept>
        if( name ) this._concepts.set( entity.id, { id: entity.id, name, ...( minds === undefined ? {} : { minds } ) })
        continue
      }
      if( entity.type !== 'known-entity') continue
      const m    = entity.metadata ?? {}
      const keid = m['keid'] as string | undefined
      if( !keid || this._dossiers.has( keid ) ) continue
      // Its id is an alias: it was fused into another, which already holds what it was.
      // A state saved with both (an artifact seeded beside the fusion) is repaired here.
      if( canonicalOf( this._aliases, keid ) !== keid ){ commands.delete!.push( entity.id ); continue }

      // Saved before what settled it was kept: it was decided by the sense alone.
      const minds = mindsOf( m )
      this._dossiers.set( keid, {
        keid,
        ...( minds === undefined ? {} : { minds, mindsBy: ( m['mindsBy'] as MindsBy | undefined ) ?? ( minds ? 'voice' : 'sense') } ),
        name:                 ( m['name']                 as string | undefined ),
        familiarity:          ( m['familiarity']          as number ) ?? 0,
        valence:              ( m['valence']              as number ) ?? 0,
        reliability:          ( m['reliability']          as number ) ?? 0.5,
        handles:              readHandles( m ),
        ...( Array.isArray( m['suspectedSameAs'] ) ? { suspectedSameAs: m['suspectedSameAs'] as string[] } : {} ),
        ...( readVouched( m ).length > 0 ? { vouched: readVouched( m ).map( v => ( { ...v } ) ) } : {} ),
        ...( m['nameBy'] === 'host' ? { nameBy: 'host' as const } : {} ),
        encounterCount:       ( m['encounterCount']       as number ) ?? 0,
        lastSeenTick:         ( m['lastSeenTick']         as Tick )   ?? ( 0 as unknown as Tick ),
        resolutionConfidence: ( m['resolutionConfidence'] as number ) ?? 0,
      })
    }
  }
}
