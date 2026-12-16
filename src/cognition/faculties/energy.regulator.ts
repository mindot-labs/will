// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/energy.regulator.ts
// ─────────────────────────────────────────────────────────────

/**
 * EnergyRegulator — the mind's energy, read from the body it has (felt.body.ts).
 *
 *   none       nothing declared: energy holds at full and never collapses.
 *   declared   energy is 100 × the lowest reserve the host declared. Rest
 *              restores none of it; the host does, through the stem's door.
 *   simulated  the countdown, chosen by the host: being awake drains it,
 *              rest and sleep refill it, and at 1 the body may collapse into
 *              forced rest, as the host's collapse policy allows (E3).
 *
 * Whatever the body, a rest or sleep the Will chose (E1) lasts the span it
 * named, counted here on the clock's delta, and ends here.
 *
 * Part of Shard 0 (Regulatory Layer) — runs every tick, synchronous.
 */

import { logger } from '#core/logger'
import type {
  Duration,
  Tick,
  SimulationContext,
  ReadonlySimulationState,
  StateCommands,
  SimulationEvent,
  DriveSignal,
  ModulationSignal,
} from '#core/types'
import type { SimulationEngine, EngineResult, CognitiveEngine } from '#cognition/types'
import type { CognitiveEventSchema } from '#cognition/schema.registry'
import type { CognitiveEvent, CognitiveBus } from '#cognition/bus'
import { GenerativeModel, type GenerativeModelSnapshot } from '#cognition/generative.model'

import { bodyKind, lowestReserve, REST_REMAINING, SINCE_COLLAPSE } from '#cognition/felt.body'

export interface EnergyRegulatorConfig {
  maxEnergy?: number
  baseDecayRate?: number
  restReplenishRate?: number
  lowEnergyThreshold?: number
  criticalEnergyThreshold?: number
  /** Energy level below which the system forces unconscious recovery */
  collapseThreshold?: number
  /** Energy level at which forced recovery ends and consciousness returns */
  recoveryThreshold?: number
  /** The countdown body, when no seeded `engine-config-energy` says which. Default false: no fatigue. */
  simulated?: boolean
  /** Whether a simulated body may collapse (E3). Default true. */
  collapse?: boolean
  /** Seconds a simulated body must go between collapses; 0 for no bound (E3). */
  collapseMinGapSeconds?: number
  bus?: CognitiveBus
}

// ── Cognitive metabolic cost ──────────────────────────────────────────────────
// Being awake costs energy; attending to more (cognitive load) and voluntarily
// engaging harder (effort) cost more. This is the continuous counterpart to the
// `focus` effector's one-shot energyCost — it makes sustained focus self-limiting
// against the energy pool, closing the attention→energy half of the homeostatic
// loop (energy already caps the AttentionAllocator's capacity ceiling). Both
// inputs are read from SimulationState metrics, so they need no engine snapshot.
const LOAD_DECAY_GAIN   = 0.5   // ×base decay per unit cognitive load (attention.usage, 0–1)
const EFFORT_DECAY_GAIN = 1.0   // ×base decay per unit effort above the homeostatic baseline
const EFFORT_BASELINE   = 0.7   // attention's homeostatic effort set-point — cost-neutral
                                // (mirrors EFFORT_BASELINE in attention.allocator.ts)

type Events = Array<Omit<SimulationEvent, 'id' | 'timestamp' | 'tick'>>

export class EnergyRegulator implements SimulationEngine, CognitiveEngine {
  readonly name     = 'energy-regulator'
  
  private _maxEnergy: number
  private _baseDecayRate: number
  private _restReplenishRate: number
  private _lowThreshold: number
  private _criticalThreshold: number
  private _collapseThreshold: number
  private _recoveryThreshold: number
  private _simulated: boolean
  private _collapse: boolean
  private _collapseMinGap: number

  private _bus: CognitiveBus | null = null

  private readonly _model    = new GenerativeModel()


  constructor( config: EnergyRegulatorConfig = {} ){
    this._bus = config.bus ?? null
    this._maxEnergy         = config.maxEnergy         ?? 100
    this._baseDecayRate     = config.baseDecayRate     ?? 0.02
    this._restReplenishRate = config.restReplenishRate ?? 0.15
    this._lowThreshold      = config.lowEnergyThreshold      ?? 30
    this._criticalThreshold = config.criticalEnergyThreshold ?? 10
    this._collapseThreshold = config.collapseThreshold ?? 1
    this._recoveryThreshold = config.recoveryThreshold ?? 15
    this._simulated         = config.simulated ?? false
    this._collapse          = config.collapse ?? true
    this._collapseMinGap    = config.collapseMinGapSeconds ?? 0
  }
  attachBus( bus: CognitiveBus ): void { this._bus = bus }


  subscribes(): string[] { return ["executive.prediction.formed"] }
  publishes(): CognitiveEventSchema[] { return [] }

  onCognitiveEvent( e: CognitiveEvent ): StateCommands | void {
    this._model.observe( e.type, e.salience )
    if( e.type === 'executive.prediction.formed'){
      const p = e.payload as { predictedDomains: string[]; confidence: number }
      if( p.predictedDomains.includes('energy') )
        this._model.setPrecision('energy.level', 1.0 + p.confidence * 0.5 )
    }
  }

  snapshot(): Record<string, unknown> {
    // FN9: cognitive load + effort are now read from SimulationState metrics
    // (already captured by the event-sourced state), and the activity multiplier
    // is recomputed from them each tick — so the only durable engine-internal
    // state left to capture is the GenerativeModel prediction baseline.
    return { model: this._model.snapshot() }
  }

  restore( snap: Record<string, unknown> ): void {
    if( !snap ) return
    if( snap.model ) this._model.restore( snap.model as GenerativeModelSnapshot )
  }

  async react(
    delta: Duration,
    tick: Tick,
    state: ReadonlySimulationState,
    context: SimulationContext
  ): Promise<EngineResult> {
    void context
    this._readConfigFromState( state )

    const
    seconds        = delta / 1000,
    kind           = bodyKind( state, this._simulated ),
    currentEnergy  = state.metrics.get('energy.level') ?? this._maxEnergy,
    isForcedRest   = state.metrics.get('state.forced_rest') ?? 0,
    restLeft       = state.metrics.get( REST_REMAINING ) ?? 0,
    events:        Events = [],
    commands:      StateCommands = { metrics: [] }

    // ── A rest or sleep the Will chose ends with its span (E1) ──
    // Counted on the clock's delta, never the wall: fixed in tests, from the
    // tape in a replay.
    if( restLeft > 0 ){
      const left = Math.max( 0, restLeft - seconds )
      commands.metrics!.push([ REST_REMAINING, left ])
      // A forced rest outlasts it: the forced branch below sets resting again,
      // after this, and the last write wins.
      if( left === 0 )
        commands.metrics!.push([ 'state.sleeping', 0 ], [ 'state.resting', 0 ])
    }

    let newEnergy: number

    if( kind === 'simulated')
      newEnergy = this._simulate( seconds, tick, state, currentEnergy, isForcedRest, events, commands )

    else {
      // Read from the body, never counted down: the lowest declared reserve, or
      // full with none. Rest restores none of it; the host does (Direction 5).
      const lowest = lowestReserve( state )
      newEnergy = lowest ? this._maxEnergy * Math.max( 0, Math.min( 1, lowest.level ) ) : this._maxEnergy

      // Only a simulated body collapses. One left from before (a Will whose
      // host stopped simulating it) is let go.
      if( isForcedRest > 0 ){
        commands.metrics!.push([ 'state.forced_rest', 0 ])
        commands.metrics!.push([ 'state.resting', 0 ])
      }
    }

    // Critical depletion: said once, at the crossing (E5).
    const crossedIntoCritical = currentEnergy > this._criticalThreshold && newEnergy <= this._criticalThreshold
    if( crossedIntoCritical )
      events.push({
        type: 'energy.critical',
        source: this.name,
        payload: { level: newEnergy, threshold: this._criticalThreshold },
      })

    // Clamp and store
    newEnergy = Math.max( 0, Math.min( this._maxEnergy, newEnergy ) )
    commands.metrics!.push([ 'energy.level', newEnergy ])

    // ── Drive signal ──────────────────────────────────────
    const
    energyRatio = newEnergy / this._maxEnergy,
    intensity   = 1 - energyRatio,
    urgency     = newEnergy <= this._criticalThreshold
                    ? 1.0
                    : newEnergy <= this._lowThreshold
                      ? ( this._lowThreshold - newEnergy ) / ( this._lowThreshold - this._criticalThreshold )
                      : 0

    const driveIntensity = Math.min( 1, Math.max( 0, intensity ) )
    commands.metrics!.push([ 'drive.energy', driveIntensity ])

    events.push({
      type: 'drive.energy',
      source: this.name,
      payload: {
        name: 'energy',
        intensity: driveIntensity,
        urgency:   Math.min( 1, Math.max( 0, urgency ) ),
        source:    this.name,
      } satisfies DriveSignal,
    })

    // ── Modulation signals ────────────────────────────────
    // Don't modulate during forced rest — the system is unconscious
    if( isForcedRest === 0 && newEnergy <= this._lowThreshold ){
      const degradationFactor = Math.max(
        0.3,
        1 - ( ( this._lowThreshold - newEnergy ) / this._lowThreshold ) * 0.7
      )

      events.push({
        type: 'modulation.cognitive_degradation',
        source: this.name,
        payload: {
          target: '*',
          parameter: 'energy_degradation',
          factor: degradationFactor,
          source: this.name,
        } satisfies ModulationSignal,
      })
    }


    // Phase C: publish cognitive event
    const _bus = this._bus
    // A crossing into critical ignites once, by its salience (E5). Published on
    // every tick below 20 it charged the workspace without end, and the master
    // thought more often the weaker the body.
    if( _bus && crossedIntoCritical )
      _bus.publish({ type: 'energy.level.critical', version: 1, sourceEngine: this.name, salience: Math.max( 0.8, this._model.observe('energy.critical', 1 - newEnergy / 100 ).salience ), payload: { level: newEnergy } })
    // Phase D + F: rich state-change event — gated by prediction error
    if( _bus ){
      const zoneCode = newEnergy < this._criticalThreshold ? 0 : newEnergy < this._lowThreshold ? 1 : 2
      const predErr  = this._model.observe('energy.level', newEnergy )
      if( !predErr.gated )
        _bus.publish({ type: 'energy.state.changed', version: 1, sourceEngine: this.name, salience: predErr.salience, payload: { level: newEnergy, zoneCode, stressLoad: state.metrics.get('stress.load') ?? 0, interoceptionComfort: state.metrics.get('interoception.comfort') ?? 0.5 } })
    }
    return { events: events.length > 0 ? events : undefined, commands }
  }

  // ── The simulated body ──────────────────────────────────

  /**
   * The countdown a host chose (`body: 'simulated'`): being awake drains,
   * rest and sleep refill, and at the collapse threshold the body forces a
   * rest, as the collapse policy allows (E3). Returns the new energy; pushes
   * what it changes onto `events` and `commands`.
   */
  private _simulate(
    seconds:       number,
    tick:          Tick,
    state:         ReadonlySimulationState,
    currentEnergy: number,
    isForcedRest:  number,
    events:        Events,
    commands:      StateCommands,
  ): number {
    const
    isResting      = state.metrics.get('state.resting') ?? 0,
    isSleeping     = state.metrics.get('state.sleeping') ?? 0,
    sinceCollapse  = state.metrics.get( SINCE_COLLAPSE ),
    mayCollapse    = this._mayCollapse( sinceCollapse ),
    // Cognitive load (how much is being attended) and voluntary effort (how hard
    // the mind is engaging its capacity ceiling) are read straight from the
    // attention metrics. effort's homeostatic baseline is cost-neutral; focusing
    // above it burns the energy pool faster, standing down (rest) slower.
    cognitiveLoad  = state.metrics.get('attention.usage')  ?? 0,
    effort         = state.metrics.get('attention.effort') ?? EFFORT_BASELINE

    if( sinceCollapse !== undefined ) commands.metrics!.push([ SINCE_COLLAPSE, sinceCollapse + seconds ])

    // Metabolic cost of cognition: cognitive load and sustained effort both raise
    // the rate at which being awake drains energy. Clamped ≥ 0.5 so a calm, idle
    // mind still ticks down at roughly half the base rate.
    const activityMultiplier = Math.max(
      0.5,
      1.0 + cognitiveLoad * LOAD_DECAY_GAIN + ( effort - EFFORT_BASELINE ) * EFFORT_DECAY_GAIN
    )

    let newEnergy: number

    // ── Forced rest (system collapse) — guaranteed recovery ──
    if( isForcedRest > 0 || ( mayCollapse && currentEnergy < this._collapseThreshold ) ){
      // Body is forcing recovery. Energy always increases during forced rest.
      // This is stronger than normal rest — the system is unconscious.
      newEnergy = Math.min(
        this._maxEnergy,
        currentEnergy + this._restReplenishRate * 1.5 * seconds
      )

      // Ensure forced_rest stays set
      commands.metrics!.push([ 'state.forced_rest', 1 ])
      commands.metrics!.push([ 'state.resting', 1 ])

      // Clear forced rest when recovered past the recovery threshold
      if( newEnergy >= this._recoveryThreshold ){
        commands.metrics!.push([ 'state.forced_rest', 0 ])
        commands.metrics!.push([ 'state.resting', 0 ])

        events.push({
          type: 'energy.consciousness_regained',
          source: this.name,
          payload: { energy: newEnergy, recoveryThreshold: this._recoveryThreshold },
        })
      }

      // Periodic log during forced rest
      if( tick % 100 === 0 ){
        logger.info(`[energy] forced rest (energy=${newEnergy.toFixed(0)}, until ${this._recoveryThreshold})`)
      }
    }
    // ── Voluntary rest or sleep ─────────────────────────────
    else if( isSleeping > 0 || isResting > 0 ){
      // Sleep refills twice as fast as rest.
      newEnergy = Math.min(
        this._maxEnergy,
        currentEnergy + this._restReplenishRate * ( isSleeping > 0 ? 2 : 1 ) * seconds
      )

      if( currentEnergy < this._maxEnergy * 0.5 && newEnergy >= this._maxEnergy * 0.8 )
        events.push({
          type: 'energy.replenished',
          source: this.name,
          payload: { previous: currentEnergy, current: newEnergy },
        })
    }
    else {
      // Awake — accumulate pressure
      const decay = this._baseDecayRate * activityMultiplier * seconds
      const passiveRecovery = currentEnergy <= this._criticalThreshold
        ? this._baseDecayRate * 0.5 * seconds
        : 0
      newEnergy = Math.max( 0, currentEnergy - decay + passiveRecovery )

      // A collapse the policy does not allow now: energy floors at critical.
      if( !mayCollapse )
        newEnergy = Math.max( newEnergy, Math.min( currentEnergy, this._criticalThreshold ) )

      // ── System collapse event ───────────────────────────
      else if( currentEnergy > this._collapseThreshold && newEnergy <= this._collapseThreshold ){
        events.push({
          type: 'energy.system_collapse',
          source: this.name,
          payload: {
            energy: newEnergy,
            reason: 'Energy depleted below critical threshold. Body forcing recovery.',
            collapseThreshold: this._collapseThreshold,
          },
        })

        // Immediately enter forced rest
        commands.metrics!.push([ 'state.forced_rest', 1 ])
        commands.metrics!.push([ 'state.resting', 1 ])
        commands.metrics!.push([ SINCE_COLLAPSE, 0 ])
      }
    }

    return newEnergy
  }

  /** Whether the collapse policy lets the body collapse now (E3). */
  private _mayCollapse( sinceCollapse: number | undefined ): boolean {
    if( !this._collapse ) return false
    return this._collapseMinGap <= 0 || sinceCollapse === undefined || sinceCollapse >= this._collapseMinGap
  }

  // ── Config hot-reload ────────────────────────────────────

  private _readConfigFromState( state: ReadonlySimulationState ): void {
    const cfg = state.entities.get('engine-config-energy')
    if( !cfg ) return

    const p = cfg.metadata?.params as Record<string, number> | undefined
    if( !p ) return
    
    if( p.baseDecayRate         != null ) this._baseDecayRate     = p.baseDecayRate
    if( p.restReplenishRate     != null ) this._restReplenishRate = p.restReplenishRate
    if( p.lowEnergyThreshold    != null ) this._lowThreshold      = p.lowEnergyThreshold
    if( p.criticalEnergyThreshold != null ) this._criticalThreshold = p.criticalEnergyThreshold
    if( p.collapseThreshold     != null ) this._collapseThreshold = p.collapseThreshold
    if( p.recoveryThreshold     != null ) this._recoveryThreshold = p.recoveryThreshold
    if( p.collapse              != null ) this._collapse          = p.collapse === 1
    if( p.collapseMinGapSeconds != null ) this._collapseMinGap    = p.collapseMinGapSeconds
  }
}