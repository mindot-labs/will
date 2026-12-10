// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/semantic.engine/integrator.ts
// ─────────────────────────────────────────────────────────────

/**
 * SemanticIntegrator — satellite mode.
 * 
 * Integrates beliefs from the ExecutiveEngine and performs heuristic
 * pattern detection for simple statistical patterns.
 * No longer makes its own LLM calls.
 *
 * UPGRADE: Uses semanticQuery from EpisodicConsolidator for more
 * intelligent pattern detection when vector memory is available.
 */

import { logger } from '#core/logger'
import type {
  Duration, Tick, SimulationContext,
  ReadonlySimulationState, StateCommands,
} from '#core/types'
import type { SimulationEngine, EngineResult } from '#cognition/types'
import type { EpisodicConsolidator, EpisodicMemory } from '#faculties/episodic.consolidator'
import type { SessionLogger } from '#stem/tracts/session.logger'
import type { CognitiveEngine } from '#cognition/types'
import type { CognitiveEvent, CognitiveBus } from '#cognition/bus'
import type { CognitiveEventSchema } from '#cognition/schema.registry'
import { learnedBeliefs } from '#faculties/executive.engine/commands'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import { resolverOf, resolveSubjects, type Resolver } from '#cognition/social.identity'
import { GenerativeModel } from '#cognition/generative.model'
import { readEffectiveParams } from '#cognition/persona.prior'
import { DEFAULT_BELIEF_DECAY_PER_SECOND, readSubjects, type Belief, type BeliefHistoryEntry, type SemanticIntegratorConfig } from '#faculties/semantic.engine/types'
import { SemanticClustering } from '#faculties/semantic.engine/clustering'
import { episodeContentToText } from '#memory/vector.content'

// Re-export the belief types so consumers that import SemanticIntegrator from
// this module can also pull Belief/BeliefHistoryEntry from the same path.
export type { Belief, BeliefHistoryEntry } from './types'

export class SemanticIntegrator implements SimulationEngine, CognitiveEngine {
  readonly name     = 'semantic-integrator'
  
  private _minIntervalTicks: number
  private _minNewEpisodes: number
  private _beliefStalenessThreshold: number
  private _beliefDecayPerSecond: number
  private _semanticSimilarityThreshold: number
  private _semanticQueryLimit: number

  private _beliefs: Belief[] = []
  private _lastIntegrationTick: number = 0
  private _episodeCountAtLastIntegration: number = 0
  private _semanticClustering: SemanticClustering | null = null
  private _episodicConsolidator: EpisodicConsolidator | null = null
  private _sessionLogger: SessionLogger | null = null
  private _restored = false

  /**
   * Ids of beliefs that arrived and were already held. The executive writes its own
   * copy of each belief it forms, and that copy must commit with the cycle or not at
   * all (FN11), so by the time a belief is merged here its copy is in state. Left
   * there it was read as a belief by everything that reads state, and a restart
   * brought it back as a second one. Removed on the next react().
   */
  private _leftoverCopies: string[] = []

  /**
   * Monotonic suffix counter for belief ids. Replaces Math.random() AND the
   * former `Date.now()` component so the same seed+inputs reproduce the same
   * belief ids on replay (R2). Unique per engine instance only: a woken mind
   * starts again at 0, and _integrateBelief() keeps ids apart from restored ones.
   */
  private _idSeq = 0

  /**
   * Who a reference means, as of the last tick. A facet's facts arrive on the bus,
   * between ticks, with no state in hand; one that resolves to nobody yet is tried
   * again on the next react() (_followSubjects).
   */
  private _who: Resolver = () => undefined

  private _bus: CognitiveBus | null = null

  private readonly _model    = new GenerativeModel()


  constructor( config: SemanticIntegratorConfig = {} ){
    this._bus = config.bus ?? null
    this._minIntervalTicks        = config.minIntervalTicks        ?? 30
    this._minNewEpisodes          = config.minNewEpisodes          ?? 10
    this._beliefStalenessThreshold = config.beliefStalenessThreshold ?? 300
    this._beliefDecayPerSecond     = config.beliefDecayPerSecond     ?? DEFAULT_BELIEF_DECAY_PER_SECOND
    this._semanticSimilarityThreshold = config.semanticSimilarityThreshold ?? 0.65
    this._semanticQueryLimit          = config.semanticQueryLimit          ?? 20
  }

  attachBus( bus: CognitiveBus ): void { this._bus = bus }
  attachConsolidator( consolidator: EpisodicConsolidator ): void { this._episodicConsolidator = consolidator }
  attachSemanticClustering( ct: SemanticClustering ): void { this._semanticClustering = ct }
  attachSessionLogger( logger: SessionLogger | null ): void { this._sessionLogger = logger }

  /**
   * Called by ExecutiveEngine when it produces new beliefs.
   * Confidence is capped by evidence count before integration — prevents the
   * executive from asserting high-certainty beliefs from thin episodic support.
   */
  integrateExecutiveBelief( belief: Belief, tick?: number, cause = 'executive'): void {
    const capped   = this._capConfidenceByEvidence( belief.confidence, belief.supportingEpisodes )
    const incoming = { ...belief, confidence: capped }
    const result   = this._integrateBelief( incoming, cause, belief.confidence )

    this._sessionLogger?.write({
      type:              'belief.integrate',
      tick,
      id:                result.id,
      statement:         result.statement,
      category:          result.category,
      rawConfidence:     belief.confidence,
      cappedConfidence:  capped,
      storedConfidence:  result.confidence,
      supportingEpisodes: belief.supportingEpisodes,
      tags:              belief.tags,
      about:             result.about,
      merged:            result !== incoming,
    })
  }

  /**
   * Rehydrate _beliefs from 'belief' entities in state.
   * Called once on the first tick after a snapshot restore so that beliefs
   * formed in previous sessions survive a server restart.
   *
   * A belief this store held comes back as it was. One it never took in carries no
   * `lastUpdatedAt`: it is the executive's own copy (see _leftoverCopies), with
   * whatever number the model typed — 85 has been seen — so it enters the way any
   * belief does, at what its evidence supports.
   */
  private _restoreFromState( state: ReadonlySimulationState ): void {
    for( const entity of state.entities.values() ){
      if( entity.type !== 'belief') continue
      if( this._beliefs.some( b => b.id === entity.id ) ) continue

      const m        = entity.metadata ?? {}
      const stated   = Math.max( 0, Math.min( 1, ( m['confidence'] as number ) ?? 0.5 ) )
      const episodes = ( m['supportingEpisodes'] as number ) ?? 0
      // Copy the arrays out of the (frozen) restored state — the integrator mutates them
      // in place later (_recordHistory), which would crash on the frozen originals.
      this._beliefs.push({
        id:                  entity.id,
        statement:           ( m['statement']          as string   ) ?? '',
        category:            ( m['category']           as Belief['category'] ) ?? 'world_fact',
        confidence:          m['lastUpdatedAt'] === undefined ? this._capConfidenceByEvidence( stated, episodes ) : stated,
        supportingEpisodes:  episodes,
        lastUpdatedAt:       ( m['lastUpdatedAt']      as number   ) ?? 0,
        ...readSubjects( m ),
        history:             [ ...( ( m['history'] as BeliefHistoryEntry[] ) ?? [] ) ],
      })
    }
  }

  /**
   * Evidence-based confidence ceiling.
   * Thin evidence cannot support high confidence regardless of how the executive reasons.
   * Mirrors how scientific confidence scales with replications, not just reasoning quality.
   */
  private _capConfidenceByEvidence( confidence: number, episodes: number ): number {
    if( episodes < 2  ) return Math.min( confidence, 0.60 )
    if( episodes < 5  ) return Math.min( confidence, 0.72 )
    if( episodes < 10 ) return Math.min( confidence, 0.82 )
    if( episodes < 20 ) return Math.min( confidence, 0.90 )
    return Math.min( confidence, 0.97 )
  }

  subscribes(): string[] {
    return [
      'executive.prediction.formed',
      'executive.facet.progress'
    ]
  }
  publishes(): CognitiveEventSchema[] { return [] }

  onCognitiveEvent( e: CognitiveEvent ): StateCommands | void {
    this._model.observe( e.type, e.salience )

    switch( e.type ){
      case 'executive.prediction.formed': {
        const p = e.payload as { predictedDomains: string[]; confidence: number }
        if( p.predictedDomains.includes('memory') )
          this._model.setPrecision('belief.count', 1.0 + p.confidence * 0.5 )

        break
      }
      case 'executive.facet.progress': {
        const payload = e.payload as {
          facetId?: string
          planId?: string
          goalProgress?: number
          newGoals?: Array<{
            description: string; priority: number; tags: string[]
            completionType: string; completionCondition?: string
          }>
          goalsToAbandon?: Array<{ goalId: string; reason: string }>
          newBeliefs?: ExecutiveOutputFull['newBeliefs']
          knownEntityUpdates?: ExecutiveOutputFull['knownEntityUpdates']
          tick?: Tick
        }

        // When the facet reasoned, in sim ticks (R2), never wall-clock. This was the
        // last integration pass: 0 in a woken mind until its first, so what someone
        // had just told it counted as the oldest thing it knew.
        const learnedAt = payload.tick ?? this._lastIntegrationTick

        // Through the same function as the executive's own cycle (learnedBeliefs).
        for( const belief of learnedBeliefs( payload, learnedAt, this._who,
          kind => `belief-${ kind === 'fact' ? 'ke-facet' : 'facet' }-${ ( this._idSeq++ ).toString( 36 ) }`) )
          this.integrateExecutiveBelief( belief, undefined, 'facet')

        break
      }
    }
  }

  snapshot(): Record<string, unknown> { return {} }

  /**
   * Effective config = base engine-config-semantic ⊕ persona-prior (single-source).
   * No-op at boot: mirror params equal the constructor defaults (reconciled in #83).
   */
  private _readConfigFromState( state: ReadonlySimulationState ): void {
    const p = readEffectiveParams( state, 'engine-config-semantic')
    if( p.minIntervalTicks         != null ) this._minIntervalTicks         = p.minIntervalTicks
    if( p.minNewEpisodes           != null ) this._minNewEpisodes           = p.minNewEpisodes
    if( p.beliefStalenessThreshold != null ) this._beliefStalenessThreshold = p.beliefStalenessThreshold
    // `beliefDecayPerSecond`, not the old per-TICK `beliefDecayRate` — a woken mind
    // carries 0.001 under that name, and read in the new unit it would forget in 13
    // minutes: the persisted-default trap the forgetting curve fell into.
    if( p.beliefDecayPerSecond     != null ) this._beliefDecayPerSecond     = p.beliefDecayPerSecond
  }

  async react(
    _delta: Duration,
    tick: Tick,
    state: ReadonlySimulationState,
    context: SimulationContext
  ): Promise<EngineResult> {
    // Effective config = base engine-config-semantic ⊕ persona-prior (single-source).
    this._readConfigFromState( state )

    // On the very first tick (including after snapshot restore), rehydrate
    // the in-memory _beliefs array from persisted 'belief' state entities.
    // Without this, every restart begins with zero beliefs regardless of snapshot.
    if( !this._restored ){
      this._restoreFromState( state )
      this._restored = true
    }

    this._who = resolverOf( state.entities as never )
    this._followSubjects( tick )

    const commands: StateCommands = { set: [], delete: [], metrics: [] }

    // Executive beliefs are integrated in real-time via integrateExecutiveBelief()
    // called by the ExecutiveEngine's onReasoningComplete().
    // Here we just handle heuristic pattern detection and persistence.

    // Heuristic pattern detection — upgraded to use semantic query
    if( this._episodicConsolidator && this._shouldRunHeuristic( tick ) ){
      const newBeliefs = await this._heuristicPatternDetection( tick, state )
      for( const belief of newBeliefs )
        this._integrateBelief( belief, 'heuristic')
      
      this._lastIntegrationTick = tick
      if( this._episodicConsolidator )
        this._episodeCountAtLastIntegration = this._episodicConsolidator.getAllEpisodes().length
    }

    // Staleness decay — beliefs not reinforced for a long time lose confidence gradually.
    // This prevents early high-confidence beliefs from dominating forever and forces
    // the executive to re-affirm important beliefs to keep them strong.
    //
    // Guard: only decay a belief once at least one consolidation cycle has run
    // *after* the belief was created or last updated. This ensures every belief
    // gets at least one reinforcement opportunity before erosion begins. Beliefs
    // from a restored session are protected until the first heuristic cycle fires
    // this session (i.e. _lastIntegrationTick advances past their lastUpdatedAt).
    for( const belief of this._beliefs ){
      const staleness = tick - belief.lastUpdatedAt

      const hadOpportunity  = this._lastIntegrationTick > belief.lastUpdatedAt
      if( staleness > this._beliefStalenessThreshold && hadOpportunity ){
        const prev = belief.confidence
        belief.confidence = Math.max( 0.10, belief.confidence - this._beliefDecayPerSecond * ( _delta / 1000 ) )
        if( belief.confidence !== prev )
          SemanticIntegrator._recordHistory( belief, tick, prev, 'decayed')
      }
    }

    // Prune beliefs that have decayed to near-zero — and from state too. The
    // entity was left behind, so the bias detector, the self-model and the PMA
    // (all of which read `belief` entities) went on reading a belief the mind had
    // let go, and a restart restored it: forgetting did not survive a restart.
    for( const b of this._beliefs )
      if( b.confidence <= 0.12 ) commands.delete!.push( b.id )
    this._beliefs = this._beliefs.filter( b => b.confidence > 0.12 )

    // …and the copies of what was already held (see _leftoverCopies).
    for( const id of this._leftoverCopies.splice( 0 ) )
      if( state.entities.has( id ) && !this._beliefs.some( b => b.id === id ) ) commands.delete!.push( id )

    // Persist all beliefs
    for( const belief of this._beliefs )
      commands.set!.push({
        id: belief.id,
        type: 'belief',
        metadata: {
          statement:          belief.statement,
          category:           belief.category,
          confidence:         belief.confidence,
          supportingEpisodes: belief.supportingEpisodes,
          lastUpdatedAt:      belief.lastUpdatedAt,
          // Copy the arrays into state. Applied state is deep-frozen, so handing over the
          // live reference would freeze the integrator's own working array and crash the
          // next in-place mutation (_recordHistory push/shift on a reinforced belief).
          tags:               [ ...belief.tags ],
          ...( belief.about ? { about: [ ...belief.about ] } : {} ),
          history:            [ ...( belief.history ?? [] ) ],
        },
      })

    if( !commands.metrics ) commands.metrics = []
    commands.metrics.push([ 'memory.beliefs_total', this._beliefs.length ])

    // Phase C + F: publish cognitive event — gated by prediction error
    const _bus = this._bus
    if( _bus && this._beliefs.length > 0 ){
      const predErr = this._model.observe('belief.count', this._beliefs.length )
      if( !predErr.gated )
        _bus.publish({
          type: 'belief.updated',
          version: 1,
          sourceEngine: this.name,
          salience: Math.max( 0.2, predErr.salience ),
          payload: { total: this._beliefs.length }
        })
    }

    return { commands }
  }

  // ── Heuristic pattern detection (upgraded) ─────────────────

  private _shouldRunHeuristic( tick: Tick ): boolean {
    if( !this._episodicConsolidator ) return false

    const ticksSince = tick - this._lastIntegrationTick
    const totalEpisodes = this._episodicConsolidator.getAllEpisodes().length
    const newEpisodes = totalEpisodes - this._episodeCountAtLastIntegration

    return ticksSince >= this._minIntervalTicks && newEpisodes >= this._minNewEpisodes
  }

  private async _heuristicPatternDetection(
    tick: Tick,
    state: ReadonlySimulationState
  ): Promise<Belief[]> {
    if( !this._episodicConsolidator ) return []

    const beliefs: Belief[] = []
    
    // ── Try semantic pattern detection first ─────────
    const semanticBeliefs = await this._semanticPatternDetection( tick, state )
    if( semanticBeliefs.length > 0 ){
      logger.info(`[semantic] detected ${semanticBeliefs.length} semantic patterns`)
      return semanticBeliefs
    }

    // ── FALLBACK: Traditional heuristic detection ────────────
    const episodes = this._episodicConsolidator.getAllEpisodes()
    const newEpisodes = episodes.slice( this._episodeCountAtLastIntegration )
    
    // Skip if no new episodes
    if( newEpisodes.length === 0 ) return beliefs

    // Frequency-based patterns
    if( newEpisodes.length >= 5 ){
      const sourceTypes = new Map<string, number>()
      for( const ep of newEpisodes )
        sourceTypes.set( ep.sourceType, ( sourceTypes.get( ep.sourceType ) ?? 0 ) + 1 )

      for( const [ sourceType, count ] of sourceTypes ){
        if( count >= 3 )
          beliefs.push({
            id: `belief-heuristic-${( this._idSeq++ ).toString( 36 )}`,
            statement: `I frequently encounter situations of type: ${sourceType}`,
            category: 'pattern',
            confidence: Math.min( 0.6, count / 10 ),
            supportingEpisodes: count,
            lastUpdatedAt: tick,
            tags: [ sourceType, 'frequency', 'pattern' ],
          })
      }
    }

    // Emotional pattern detection
    if( newEpisodes.length >= 8 ){
      let positiveCount = 0
      let negativeCount = 0

      for( const ep of newEpisodes ){
        const valence = ep.affectiveContext?.valence ?? 0

        if( valence > 0.2 ) positiveCount++
        if( valence < -0.2 ) negativeCount++
      }

      if( positiveCount > negativeCount * 2 )
        beliefs.push({
          id: `belief-heuristic-${( this._idSeq++ ).toString( 36 )}`,
          statement: 'Recent experiences have been predominantly positive',
          category: 'pattern',
          confidence: Math.min( 0.5, positiveCount / newEpisodes.length ),
          supportingEpisodes: positiveCount,
          lastUpdatedAt: tick,
          tags: [ 'emotional', 'positive', 'pattern' ],
        })
      
      else if( negativeCount > positiveCount * 2 )
        beliefs.push({
          id: `belief-heuristic-${( this._idSeq++ ).toString( 36 )}`,
          statement: 'Recent experiences have been predominantly negative',
          category: 'pattern',
          confidence: Math.min( 0.5, negativeCount / newEpisodes.length ),
          supportingEpisodes: negativeCount,
          lastUpdatedAt: tick,
          tags: [ 'emotional', 'negative', 'pattern' ],
        })
    }

    // Semantic clustering
    if( this._semanticClustering ){
      const
      newEpisodes = this._episodicConsolidator.getAllEpisodes().slice( -30 ),
      clusterBeliefs = await this._semanticClustering.discoverClusters( tick, newEpisodes )

      beliefs.push( ...clusterBeliefs )
    }
  
    return beliefs
  }

  /**
   * UPGRADE: Semantic pattern detection using vector memory.
   * 
   * Identifies clusters of semantically similar episodes that share
   * emotional or thematic patterns not captured by simple tag/type matching.
   * 
   * Falls back to traditional heuristics if vector memory not available
   * or if no meaningful clusters are found.
   */
  private async _semanticPatternDetection(
    tick: Tick,
    state: ReadonlySimulationState
  ): Promise<Belief[]> {
    if( !this._episodicConsolidator ) return []

    // Check if vector memory is available by attempting semanticQuery
    // (will return empty or throw if not configured)
    const allEpisodes = this._episodicConsolidator.getAllEpisodes()
    if( allEpisodes.length < 10 ) return []

    // Query for semantically similar episodes — use a neutral query that
    // captures the "essence" of recent experiences
    const recentEpisodes = allEpisodes.slice( -this._semanticQueryLimit )
    if( recentEpisodes.length < 5 ) return []

    // Build a query from recent episode content
    const queryText = this._buildSemanticQueryForPatterns( recentEpisodes )
    
    let semanticResults: EpisodicMemory[] = []
    try {
      semanticResults = await this._episodicConsolidator.semanticQuery(
        queryText,
        {
          limit: this._semanticQueryLimit,
          minSimilarity: this._semanticSimilarityThreshold
        }
      )
    }
    catch( err ){
      // Vector memory not available — fall back to traditional heuristics
      return []
    }

    if( semanticResults.length < 3 ) return []

    const beliefs: Belief[] = []

    // 1. Detect emotional pattern from semantically similar episodes
    const valenceSum = semanticResults.reduce(
      ( s, ep ) => s + ( ep.affectiveContext?.valence ?? 0 ), 0
    )
    const meanValence = valenceSum / semanticResults.length
    
    if( Math.abs( meanValence ) > 0.3 ){
      beliefs.push({
        id: `belief-semantic-${( this._idSeq++ ).toString( 36 )}`,
        statement: meanValence > 0
          ? 'Recent meaningful experiences have been emotionally positive'
          : 'Recent meaningful experiences have been emotionally challenging',
        category: 'pattern',
        confidence: Math.min( 0.65, Math.abs( meanValence ) * 0.8 ),
        supportingEpisodes: semanticResults.length,
        lastUpdatedAt: tick,
        tags: [ 'semantic', 'emotional_pattern', meanValence > 0 ? 'positive' : 'negative' ],
      })
    }

    // 2. Detect thematic pattern from tags across similar episodes
    const tagFrequency = new Map<string, number>()
    for( const ep of semanticResults ){
      for( const tag of ep.tags ){
        tagFrequency.set( tag, ( tagFrequency.get( tag ) ?? 0 ) + 1 )
      }
    }

    const dominantTag = Array.from( tagFrequency.entries() )
      .sort( ( a, b ) => b[1] - a[1] )
      .find( ( [ , count ] ) => count > semanticResults.length * 0.6 )
    
    if( dominantTag ){
      beliefs.push({
        id: `belief-semantic-tag-${( this._idSeq++ ).toString( 36 )}`,
        statement: `A recurring theme in my experiences is: ${dominantTag[0]}`,
        category: 'pattern',
        confidence: Math.min( 0.55, dominantTag[1] / semanticResults.length ),
        supportingEpisodes: dominantTag[1],
        lastUpdatedAt: tick,
        tags: [ 'semantic', 'thematic_pattern', dominantTag[0] ],
      })
    }

    // 3. Detect sourceType pattern
    const sourceTypes = new Map<string, number>()
    for( const ep of semanticResults ){
      sourceTypes.set( ep.sourceType, ( sourceTypes.get( ep.sourceType ) ?? 0 ) + 1 )
    }
    
    const dominantSource = Array.from( sourceTypes.entries() )
      .sort( ( a, b ) => b[1] - a[1] )
      .find( ( [ , count ] ) => count > semanticResults.length * 0.5 )
    
    if( dominantSource && dominantSource[0] !== 'unknown'){
      beliefs.push({
        id: `belief-semantic-source-${( this._idSeq++ ).toString( 36 )}`,
        statement: `My semantically similar experiences tend to come from: ${dominantSource[0]}`,
        category: 'pattern',
        confidence: Math.min( 0.5, dominantSource[1] / semanticResults.length ),
        supportingEpisodes: dominantSource[1],
        lastUpdatedAt: tick,
        tags: [ 'semantic', 'source_pattern', dominantSource[0] ],
      })
    }

    return beliefs
  }

  /**
   * Build a semantic query string from recent episodes for pattern detection.
   * Combines content snippets and tags to create a representative query.
   */
  private _buildSemanticQueryForPatterns( episodes: EpisodicMemory[] ): string {
    const parts: string[] = []
    
    // Add dominant tags from recent episodes
    const tagFrequency = new Map<string, number>()
    for( const ep of episodes ){
      for( const tag of ep.tags ){
        tagFrequency.set( tag, ( tagFrequency.get( tag ) ?? 0 ) + 1 )
      }
    }
    
    const topTags = Array.from( tagFrequency.entries() )
      .sort( ( a, b ) => b[1] - a[1] )
      .slice( 0, 3 )
      .map( ( [ tag ] ) => tag )
    
    if( topTags.length > 0 ){
      parts.push(`Themes: ${topTags.join(', ')}`)
    }
    
    // What the three most recent episodes were about. This is a search probe, not
    // a record — nothing is lost by keeping it short enough to embed. What was
    // wrong was what it held: the first 150 characters of each episode's JSON,
    // which for anything consolidated from working memory is
    // `{"wmType":…,"activation":…,"attendedCount":…` — a probe for boilerplate.
    const contentSamples = episodes
      .slice( 0, 3 )
      .map( ep => episodeContentToText( ep.content ).slice( 0, 150 ) )
    
    if( contentSamples.length > 0 ){
      parts.push(`Recent experiences: ${contentSamples.join('; ')}`)
    }
    
    // Add affective context if consistent
    const valenceSum = episodes.reduce( ( s, ep ) => s + ( ep.affectiveContext?.valence ?? 0 ), 0 )
    const meanValence = valenceSum / episodes.length
    if( Math.abs( meanValence ) > 0.2 ){
      parts.push(`Emotional tone: ${meanValence > 0 ? 'positive' : 'negative'}`)
    }
    
    return parts.length > 0 ? parts.join('. ') : 'What patterns emerge from my recent experiences?'
  }

  // ── Belief management ────────────────────────────────────

  /**
   * Append a history entry to a belief. Whole — it kept the last 20.
   *
   * A run of decay steps is kept as ONE entry (`since`, `steps`, total `delta`).
   * Decay is a fixed step every integration pass once a belief is stale, so a
   * belief fading from 0.8 to its prune wrote ~680 entries, ~2,900 a day — which
   * is why a cap looked necessary. The run says everything the steps did.
   */
  private static _recordHistory(
    belief: Belief,
    tick: Tick,
    prevConfidence: number,
    cause: string
  ): void {
    const delta = belief.confidence - prevConfidence
    const last  = belief.history?.at( -1 )
    const run   = cause === 'decayed' && last?.cause === 'decayed'
    const entry: BeliefHistoryEntry = run
      ? { tick, confidence: belief.confidence, delta: last!.delta + delta, cause,
          since: last!.since ?? last!.tick, steps: ( last!.steps ?? 1 ) + 1 }
      : { tick, confidence: belief.confidence, delta, cause }
    // Build a fresh array rather than mutating in place: a belief loaded from a
    // PMA (or a frozen snapshot) carries a readonly `history`, and .push() on it
    // throws "Attempted to assign to readonly property".
    const kept = belief.history ?? []
    belief.history = [ ...( run ? kept.slice( 0, -1 ) : kept ), entry ]
  }

  /**
   * @param stated — the confidence the belief was stated with, before its own
   * evidence capped it. A repeat moves a belief halfway to what the mind now says of
   * it: up only as far as ALL the evidence supports, down only when it is said with
   * less confidence than it is held. Judged by its own one sighting, a fact told
   * twenty times never moved, and a firm belief fell (0.82 → 0.71) each time it was
   * seen again and the mind was surer.
   */
  private _integrateBelief( newBelief: Belief, cause = 'created', stated = newBelief.confidence ): Belief {
    const about = resolveSubjects( newBelief.about, this._who )
    if( about ) newBelief.about = about
    else delete newBelief.about

    const says     = SemanticIntegrator._identity( newBelief )
    const existing = this._beliefs.find( b => b.category === newBelief.category && SemanticIntegrator._identity( b ) === says )

    if( existing ){
      const prev = existing.confidence
      existing.supportingEpisodes += newBelief.supportingEpisodes
      const supported = Math.max( prev, this._capConfidenceByEvidence( stated, existing.supportingEpisodes ) )
      existing.confidence      = ( prev + Math.min( stated, supported ) ) / 2
      existing.lastUpdatedAt   = Math.max( existing.lastUpdatedAt, newBelief.lastUpdatedAt )
      existing.tags            = [ ...new Set( [ ...existing.tags, ...newBelief.tags ] ) ]
      SemanticIntegrator._recordHistory( existing, newBelief.lastUpdatedAt, prev, 'reinforced')
      if( newBelief.id !== existing.id ) this._leftoverCopies.push( newBelief.id )
      return existing
    }

    // One id, one belief. An id can already be taken: `_idSeq` starts again at 0 in
    // a woken mind, and a tick number comes round again in one woken from its
    // artifact. Two beliefs under one id persist as one entity, the later over the
    // earlier, so each day's facts erased the last one's at the next restart.
    const id = newBelief.id
    for( let n = 2; this._beliefs.some( b => b.id === newBelief.id ); n++ ) newBelief.id = `${ id }~${ n }`

    // Seed or preserve history.
    // If the belief arrives with an existing history (e.g. from a PMM load or
    // snapshot restore), preserve it and append the load event so the lineage
    // is traceable without losing the full trajectory.
    // For brand-new beliefs (no prior history) seed a single creation entry.
    if( newBelief.history && newBelief.history.length > 0 ){
      SemanticIntegrator._recordHistory( newBelief, newBelief.lastUpdatedAt, newBelief.confidence, cause )
    } else {
      newBelief.history = [{
        tick:       newBelief.lastUpdatedAt,
        confidence: newBelief.confidence,
        delta:      newBelief.confidence,
        cause,
      }]
    }
    // No count cap. Past 500 this deleted EVERY belief under 0.3 — not the fewest
    // needed to get back to 500, all of them, the one just formed included. What
    // bounds the store is decay: an unreinforced belief fades and is let go at
    // 0.12 (LOSSLESS P3).
    this._beliefs.push( newBelief )

    return newBelief
  }

  /**
   * Keep each belief about whom it is about, as the mind now knows them.
   *
   * A name written before its owner was met, an address from before there were
   * anchors, a referent since found to be someone already known: each resolves
   * here, on the tick it can. Two beliefs may then turn out to be one — the same
   * thing, learned about the same someone under two names — and become it, with
   * the evidence and the history of both.
   */
  private _followSubjects( tick: Tick ): void {
    const moved = new Set<Belief>()
    for( const b of this._beliefs ){
      if( !b.about ) continue
      const now = resolveSubjects( b.about, this._who ) ?? b.about
      if( now.length === b.about.length && now.every( ( id, i ) => id === b.about![ i ] ) ) continue
      b.about = now
      moved.add( b )
    }
    if( moved.size === 0 ) return

    const held    = new Map<string, Belief>()
    const doubled = new Set<Belief>()
    for( const b of this._beliefs ){
      const key   = SemanticIntegrator._identity( b )
      const first = held.get( key )
      if( !first ){ held.set( key, b ); continue }
      if( !moved.has( b ) && !moved.has( first ) ) continue

      const prev = first.confidence
      first.supportingEpisodes += b.supportingEpisodes
      first.confidence          = Math.max( prev, b.confidence )
      first.lastUpdatedAt       = Math.max( first.lastUpdatedAt, b.lastUpdatedAt )
      first.tags                = [ ...new Set( [ ...first.tags, ...b.tags ] ) ]
      first.history             = [ ...( first.history ?? [] ), ...( b.history ?? [] ) ].sort( ( x, y ) => x.tick - y.tick )
      SemanticIntegrator._recordHistory( first, tick, prev, 'reinforced')
      doubled.add( b )
      this._leftoverCopies.push( b.id )
    }
    if( doubled.size > 0 ) this._beliefs = this._beliefs.filter( b => !doubled.has( b ) )
  }

  /**
   * What makes two beliefs one: the same kind of belief, about the same someone or
   * something, saying the same thing.
   *
   * Merging DROPS the incoming statement, so it is allowed only when that loses
   * nothing. Holding two ways of saying one thing costs a line the prompt's own
   * de-duplication hides; merging two different facts costs one of them for good.
   *
   * It used to go by shared tags, and four facts about two people were one. How
   * alike the words are does not settle it either: overlap reads "is allergic to
   * nuts" and "is not allergic to nuts" as the same sentence, and "Ines manages
   * Mara" as its own reverse. (ONTOLOGY P0)
   */
  private static _identity( b: Belief ): string {
    return [ b.category, ...[ ...( b.about ?? [] ) ].sort(), SemanticIntegrator._wording( b ) ].join('\n')
  }

  /**
   * A statement without what never changes its meaning: capitals, spacing, and the
   * marks that end a word. A mark INSIDE or before one can carry the meaning (2.5,
   * -5, D-9, < 40) and stays.
   */
  private static _wording( b: Belief ): string {
    return b.statement.toLowerCase().replace( /[.,;:!…]+(?=\s|$)/g, '').replace( /\s+/g, ' ').trim()
  }

  /**
   * Restore beliefs verbatim from a PMA / snapshot — NOT through the live
   * executive-integration path. A stored belief is a known prior state: its id
   * and final confidence must be preserved exactly. integrateExecutiveBelief()
   * would corrupt a faithful reconstruction two ways: (a) it merges stored beliefs
   * that say the same thing into one another, dropping ids and averaging
   * confidence, and (b) it re-caps confidence by evidence count. The
   * live merge/decay dynamics resume once the Will ticks.
   */
  restoreBeliefs( beliefs: Belief[] ): void {
    for( const b of beliefs )
      this._beliefs.push({
        ...b,
        ...readSubjects( b ),
        confidence: Math.max( 0, Math.min( 1, b.confidence ) ),
        history: ( b.history && b.history.length > 0 )
          ? [ ...b.history ]
          : [ { tick: b.lastUpdatedAt, confidence: b.confidence, delta: b.confidence, cause: 'restored' } ],
      })
  }

  getBeliefs(): ReadonlyArray<Belief> {
    return this._beliefs
  }

  queryBeliefs( filters: {
    category?: string
    tags?: string[]
    minConfidence?: number
  }): Belief[] {
    let results = [ ...this._beliefs ]

    if( filters.category )
      results = results.filter( b => b.category === filters.category )
    if( filters.tags?.length )
      results = results.filter( b => filters.tags!.some( t => b.tags.includes( t ) ) )
    if( filters.minConfidence !== undefined )
      results = results.filter( b => b.confidence >= filters.minConfidence! )

    results.sort( ( a, b ) => b.confidence - a.confidence )
    return results
  }
}