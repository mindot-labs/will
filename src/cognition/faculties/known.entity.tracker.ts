// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/known.entity.tracker.ts
// ─────────────────────────────────────────────────────────────

/**
 * KnownEntityTracker — the cross-modal binder, and owner of the known-entity dossier.
 *
 * This is the faculty `base.sense.engine.ts` anticipates: it subscribes to every
 * `senses.*.percept` and, per `sourceEntityId`, accretes a dossier — the node for anything
 * the Will has come to know (someone or something). It maintains the *perceptual /
 * subconscious* layer of that knowledge:
 *
 *   - familiarity   — mere-exposure: rises with each encounter, decays in absence
 *   - encounterCount, lastSeen
 *   - name          — when the channel supplies one (e.g. TextMessage.speakerName)
 *   - minds         — someone (true), something (false), or not settled, and what says so
 *   - resolutionConfidence — how identified this referent is (drives curiosity, Phase 3)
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
import { GenerativeModel } from '#cognition/generative.model'
import { kindHeldIn } from '#faculties/semantic.engine/types'
import type { KnownEntityUpdate } from '#faculties/executive.engine/types'
import {
  isReferentId, mintReferentId, canonicalOf, referentResolver, withHandle, readHandles, mindsOf,
  beingWord, conceptIdOf, CONCEPT_TYPE, MINDS_EVIDENCE, type Concept, type Handle, type MindsBy,
} from '#cognition/social.identity'
import { readEffectiveParams } from '#cognition/persona.prior'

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
  name?:                string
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

const weightOf = ( by: MindsBy | undefined ): number => by ? MINDS_EVIDENCE.indexOf( by ) : -1

/** Whether this is someone or something, unless what already says so is stronger. */
function judge( d: KnownEntity, minds: boolean, by: MindsBy ): void {
  if( weightOf( by ) < weightOf( d.mindsBy ) ) return
  d.minds   = minds
  d.mindsBy = by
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
  /** Kinds some belief has been about, this session: one that no longer is, is let go. */
  private _spokenOf = new Set<string>()
  /** True once a belief has been seen in state. Before that the kinds held are the restored ones. */
  private _indexed = false
  /** True after dossiers have been rehydrated from persisted state on first tick. */
  private _restored = false

  // Buffered from senses.*.percept events; drained each tick in react().
  private _pendingEncounters: Array<{
    keid: string; domain: string; name?: string
    /** The place this encounter happened in, and whether it was a private one. */
    thread?: string; direct?: boolean
    /** What that place is called, where the channel offered a label. */
    threadName?: string
  }> = []
  // Buffered from known.entity.learned (the conscious / reasoning write-path, Phase 2.2).
  private _pendingConscious: Array<Omit<KnownEntityUpdate, 'learned'>> = []
  /** How many facts the mind holds about each referent, as of this tick. */
  private _facts = new Map<string, number>()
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
    const keid = p?.sourceEntityId
    if( !keid || keid === 'agent-self') return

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

    this._pendingEncounters.push({ keid, domain: p!.domain, name, thread, direct, threadName })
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
      this._restoreFromState( state )
      this._restored = true
    }

    // Familiarity fades a little each tick — absence dims the sense of an entity.
    for( const d of this._dossiers.values() )
      if( d.familiarity > 0 ){
        const unresolved = !d.name && d.resolutionConfidence < CURIOUS_RESOLUTION
        d.familiarity = Math.max( 0, d.familiarity - ( unresolved ? BLIP_DECAY_RATE : this._decayRate ) )
      }

    // Drain encounters — each percept is an exposure that re-warms familiarity.
    let touched = false
    for( const enc of this._pendingEncounters.splice( 0 ) ){
      const d     = this._getOrCreate( enc.keid, tick )
      const spoke = SPOKEN_DOMAINS.has( enc.domain )
      judge( d, spoke, spoke ? 'voice' : 'sense')
      d.encounterCount += 1
      d.familiarity     = Math.min( 1, d.familiarity + this._growthRate * ( 1 - d.familiarity ) )
      d.lastSeenTick    = tick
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
          place.encounterCount += 1
          place.familiarity     = Math.min( 1, place.familiarity + this._growthRate * ( 1 - place.familiarity ) )
          place.lastSeenTick    = tick
          // It learns its name the same way a person does — from what the channel
          // offers, and only while it has none. Re-taken every encounter it would
          // churn the cached prompt on a rename; more to the point, a name the mind
          // already holds is the mind's, not the platform's.
          if( enc.threadName && !place.name ) place.name = enc.threadName
          place.resolutionConfidence = this._resolution( place )
        }

        d.handles = withHandle( d.handles, {
          keid: enc.thread, lastSeenTick: tick,
          ...( enc.direct === undefined ? {} : { private: enc.direct } ),
          ...( place ? { place: place.keid } : {} ),
        } )
      }
      if( enc.name && !d.name ) d.name = enc.name   // learn a name the channel offers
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
        if( typeof u.minds === 'boolean'){ kind.minds = u.minds; kind.mindsBy = 'verdict' }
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

      if( u.name ) d.name = u.name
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
      this._indexed = true
      const about = e.metadata['about']
      if( !Array.isArray( about ) ) continue
      const meant = ( about as string[] ).map( id => canonicalOf( this._aliases, id ) )
      const held  = kindHeldIn({ about: meant, relation: e.metadata['relation'] })
      if( held ){
        const of = is.get( held.keid ) ?? new Map<string, number>()
        of.set( held.concept, Math.max( of.get( held.concept ) ?? 0, ( e.metadata['confidence'] as number ) ?? 0 ) )
        is.set( held.keid, of )
      }
      for( const id of meant )
        // A thing's kind is not one more fact beside itself (_resolution counts it).
        if( !held || id === held.concept ) facts.set( id, ( facts.get( id ) ?? 0 ) + 1 )
    }
    const placedBy = ( d: KnownEntity ): string => `${ this._facts.get( d.keid ) ?? 0 }|${ d.is?.length ?? 0 }|${ d.minds }`
    const before   = new Map( [ ...this._dossiers.values() ].map( d => [ d.keid, placedBy( d ) ] ) )
    this._facts    = facts

    if( this._indexed ){
      for( const d of this._dossiers.values() ){
        const of = [ ...( is.get( d.keid ) ?? [] ) ].filter( ( [ id ] ) => this._concepts.has( id ) )
        if( of.length === 0 ){ delete d.is; continue }
        d.is = of.map( ( [ concept, confidence ] ) => ( { concept, confidence } ) )
                 .sort( ( a, b ) => b.confidence - a.confidence || ( a.concept < b.concept ? -1 : 1 ) )
      }
      // A kind is let go with the last belief about it. One nobody has spoken of YET
      // is kept: its first belief is on its way to state.
      for( const id of [ ...this._concepts.keys() ] )
        if( facts.has( id ) ) this._spokenOf.add( id )
        else if( this._spokenOf.delete( id ) ){
          this._concepts.delete( id )
          commands.delete!.push( id )
        }
      this._settleMinds()
    }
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
    // and so is someone the mind still knows something about: their fact would be left with
    // nobody to belong to.
    for( const d of [ ...this._dossiers.values() ] )
      if( d.familiarity < FORGET_FLOOR && !d.name && d.resolutionConfidence < CURIOUS_RESOLUTION && !facts.get( d.keid ) && !d.is ){
        this._dossiers.delete( d.keid )
        commands.delete!.push(`ke-${d.keid}`)
      }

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
          name:                 d.name,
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
        metadata: { name: c.name, ...( c.mindsBy ? { minds: c.minds, mindsBy: c.mindsBy } : {} ) } })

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
      commands.metrics!.push([ `known_entity.${skeid}.resolution`, d.resolutionConfidence ])

      if( d.resolutionConfidence < CURIOUS_RESOLUTION )
        commands.set!.push({
          id:   `curiosity-${d.keid}`,
          type: 'attention.demand',
          metadata: {
            generatesGoal:           true,
            goalDescription:         `Get to know ${ d.name ?? `${ beingWord( d.minds ) } I keep encountering` }`,
            goalPriority:            0.45,
            goalTags:                [ 'curiosity', 'known-entity', `keid:${d.keid}` ],
            goalCompletionType:      'metric',
            goalCompletionCondition: `known_entity.${skeid}.resolution >= ${CURIOUS_RESOLVED}`,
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
    canon.name                ??= alias.name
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
   * Knowing what a THING is, is most of knowing it: nobody has to get to know a parcel.
   * Someone is more than their kind, and for them it is a fact like any other.
   */
  private _resolution( d: KnownEntity ): number {
    const kinds = d.is?.length ?? 0
    const placed = d.minds === false && kinds > 0
    const facts  = ( this._facts.get( d.keid ) ?? 0 ) + ( placed ? 0 : kinds )
    return Math.min( 1, ( d.name ? 0.4 : 0 ) + ( placed ? 0.6 : 0 ) + Math.min( 0.6, d.encounterCount * 0.05 + facts * 0.1 ) )
  }

  // ── Kinds ────────────────────────────────────────────────

  /** The kind a word names, when the mind holds one. */
  private _kindCalled( word: string ): Concept | undefined {
    return this._concepts.get( canonicalOf( this._aliases, conceptIdOf( word ) ) )
  }

  /** Begin a kind, the first time something is said to be of it. */
  private _conceive( word: string ): void {
    const id = canonicalOf( this._aliases, conceptIdOf( word ) )
    if( !this._concepts.has( id ) ) this._concepts.set( id, { id, name: word.trim().replace( /\s+/g, ' ') } )
    this._spokenOf.delete( id )   // its belief is on its way, even if the last one has just gone
  }

  /** Another word for a kind the mind holds, whether or not it held that word as a kind too. */
  private _fuseKinds( canon: Concept, word: string, commands: StateCommands ): void {
    const id = canonicalOf( this._aliases, conceptIdOf( word ) )
    if( !word.trim() || id === canon.id ) return
    const alias = this._concepts.get( id )
    if( alias ){
      if( alias.mindsBy === 'verdict' && canon.mindsBy !== 'verdict'){ canon.minds = alias.minds; canon.mindsBy = 'verdict' }
      this._concepts.delete( id )
      commands.delete!.push( id )
    }
    this._aliases.set( id, canon.id )
    this._mintedAliases.push({ alias: id, canonical: canon.id })
  }

  /**
   * Whether each kind, and then each referent nothing stronger has spoken for, is
   * someone or something.
   *
   * A kind is what the mind said it is, else what everything it has placed of that kind
   * agrees on — by a verdict or a voice only. What was itself placed by its kind has no
   * say in it, or a kind and its members would hold each other up.
   */
  private _settleMinds(): void {
    const placed = new Map<string, Set<boolean>>()
    for( const d of this._dossiers.values() )
      if( weightOf( d.mindsBy ) > weightOf('kind') )
        for( const { concept } of d.is ?? [] )
          placed.set( concept, ( placed.get( concept ) ?? new Set() ).add( d.minds! ) )

    for( const c of this._concepts.values() ){
      if( c.mindsBy === 'verdict') continue
      const says = placed.get( c.id )
      if( says?.size === 1 ){ c.minds = [ ...says ][ 0 ]; c.mindsBy = 'members' }
      else { delete c.minds; delete c.mindsBy }
    }

    for( const d of this._dossiers.values() ){
      if( weightOf( d.mindsBy ) > weightOf('kind') ) continue
      const says = d.is?.map( k => this._concepts.get( k.concept )?.minds ).find( m => m !== undefined )
      if( says !== undefined ){ d.minds = says; d.mindsBy = 'kind' }
      else if( d.mindsBy === 'kind'){
        // Its kinds no longer say. What it was before them: perceived, or only heard of.
        delete d.minds; delete d.mindsBy
        if( d.encounterCount > 0 ) judge( d, false, 'sense')
      }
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
   */
  private _recognise( commands: StateCommands ): boolean {
    const byName = new Map<string, KnownEntity[]>()
    for( const d of this._dossiers.values() )
      if( d.name ){
        const n = d.name.trim().toLowerCase()
        const g = byName.get( n ); g ? g.push( d ) : byName.set( n, [ d ] )
      }

    let merged = false
    for( const group of byName.values() ){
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
        // usually the way anyone would, by asking.
        if( alias.encounterCount >= RECOGNITION_MERGE_MAX_ENCOUNTERS ){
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

  private _restoreFromState( state: ReadonlySimulationState ): void {
    // Recognised aliases first, so incoming references redirect to the canonical referent.
    for( const entity of state.entities.values() )
      if( entity.type === 'known-entity-alias'){
        const a = entity.metadata?.['aliasKeid'] as string | undefined
        const c = entity.metadata?.['canonicalKeid'] as string | undefined
        if( a && c ) this._aliases.set( a, c )
      }

    for( const entity of state.entities.values() ){
      if( entity.type === CONCEPT_TYPE ){
        const { name, minds, mindsBy } = ( entity.metadata ?? {} ) as Partial<Concept>
        if( name ) this._concepts.set( entity.id, { id: entity.id, name, ...( mindsBy ? { minds, mindsBy } : {} ) })
        continue
      }
      if( entity.type !== 'known-entity') continue
      const m    = entity.metadata ?? {}
      const keid = m['keid'] as string | undefined
      if( !keid || this._dossiers.has( keid ) ) continue

      // Saved before what settled it was kept: it was decided by the sense alone.
      const minds = mindsOf( m )
      this._dossiers.set( keid, {
        keid,
        ...( minds === undefined ? {} : { minds, mindsBy: ( m['mindsBy'] as MindsBy | undefined ) ?? ( minds ? 'voice' : 'sense') } ),
        ...( Array.isArray( m['is'] ) ? { is: m['is'] as KnownEntity['is'] } : {} ),
        name:                 ( m['name']                 as string | undefined ),
        familiarity:          ( m['familiarity']          as number ) ?? 0,
        valence:              ( m['valence']              as number ) ?? 0,
        reliability:          ( m['reliability']          as number ) ?? 0.5,
        handles:              readHandles( m ),
        ...( Array.isArray( m['suspectedSameAs'] ) ? { suspectedSameAs: m['suspectedSameAs'] as string[] } : {} ),
        encounterCount:       ( m['encounterCount']       as number ) ?? 0,
        lastSeenTick:         ( m['lastSeenTick']         as Tick )   ?? ( 0 as unknown as Tick ),
        resolutionConfidence: ( m['resolutionConfidence'] as number ) ?? 0,
      })
    }
  }
}
