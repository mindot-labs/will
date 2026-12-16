// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/executive.engine/gating.ts
// ─────────────────────────────────────────────────────────────

import type { Tick, ReadonlySimulationState } from '#core/types'
import type { GenerativeModel } from '#cognition/generative.model'
import {
  BUFFER_SALIENCE_TRIGGER,
  BUFFER_MAX_AGE_TICKS,
  EARLY_IGNITION_SALIENCE,
} from '#faculties/executive.engine/config'
import type { CognitiveEvent } from '#cognition/bus'
import { isSpent } from '#cognition/felt.budget'
import { IDLE_RESTING } from '#cognition/idle.rest'

/**
 * Something in the world is loud enough to wake a resting mind.
 *
 * Percept salience is the whole test now. Two other wake sources used to sit here
 * and neither could ever fire: an unprocessed `communication` entity (a type
 * nothing has ever written) and a non-empty pending-message queue (never pushed
 * to, and the current design forbids it — inbound reaches a facet, and the master
 * learns of it through `executive.facet.handoff` → a high-salience percept, which
 * this catches). Both removed with the queue itself (#114).
 */
function hasPendingInstructions( state: ReadonlySimulationState ): boolean {
  for( const entity of state.entities.values() )
    if( entity.type === 'percept' || entity.type === 'percept.social'){
      const salience = (entity.metadata?.salience as number) ?? 0
      if( salience > 0.7 ) return true
    }

  return false
}

/** Someone spoke to the Will itself: a social percept directed at it. */
function hasMessageForSelf( state: ReadonlySimulationState ): boolean {
  for( const entity of state.entities.values() )
    if( entity.type === 'percept.social' && entity.metadata?.directedAtSelf === true ) return true

  return false
}

/**
 * An obligation waits (energy note, E2): a pending instruction, a message
 * addressed to the Will, or one a facet handed up to the seat. Any of them
 * wakes a resting mind, a forced rest included: a company does not accept
 * "it ignored my instruction because it was unconscious".
 */
export function obligationWaits( state: ReadonlySimulationState, deps: GatingDependencies ): boolean {
  return deps.hasPendingEscalation === true || hasPendingInstructions( state ) || hasMessageForSelf( state )
}

export interface GatingDependencies {
  generativeModel: GenerativeModel
  hasPendingWork: boolean
  /** A facet's handoff waits for the seat, to be read at its next cycle. */
  hasPendingEscalation?: boolean
  /** Something is owed beyond an obligation (a goal, an open conversation): it ends an idle rest (S3). */
  idleOwed?: boolean
}

export interface SalienceBufferEntry {
  event: CognitiveEvent
  tick: number
}

export interface GatingState {
  executiveInterval: number
  cooldownTicks: number
  lastExecutiveTick: number
  salienceBuffer: SalienceBufferEntry[]
  goallessTickCount: number
  lowValenceTickCount: number
}

export interface GatingResult {
  shouldActivate: boolean
  reason: string
  /** Cleaned buffer with stale entries removed — caller must update GatingState. */
  cleanedBuffer: SalienceBufferEntry[]
}

/**
 * Full gating logic — pure function.
 * Receives all state, returns decision + reason + cleaned buffer.
 * The caller is responsible for updating GatingState with the result.
 */
export function evaluateGating(
  state: ReadonlySimulationState,
  tick: Tick,
  deps: GatingDependencies,
  gs: GatingState,
): GatingResult {
  // ── In-flight work check ──────────────────────────────────
  if( deps.hasPendingWork )
    return {
      shouldActivate: false,
      reason: 'hasPendingWork',
      cleanedBuffer: gs.salienceBuffer
    }

  // ── Spent for the day (model-gateway §7.5, F6) ────────────
  // No call until the UTC day turns. Nothing wakes it, not a crisis, not a
  // voice: what is said is perceived and kept, and the host answers for it.
  // A call already made finishes (above) and is counted.
  if( isSpent( state ) )
    return {
      shouldActivate: false,
      reason: 'spent',
      cleanedBuffer: gs.salienceBuffer
    }

  // ── Cooldown — always enforced ────────────────────────────
  if( tick - gs.lastExecutiveTick < gs.cooldownTicks )
    return {
      shouldActivate: false,
      reason: 'cooldown',
      cleanedBuffer: gs.salienceBuffer
    }

  // ── Read metrics ──────────────────────────────────────────
  const energy        = state.metrics.get('energy.level')       ?? 100
  const isResting     = state.metrics.get('state.resting')      ?? 0
  const isSleeping    = state.metrics.get('state.sleeping')     ?? 0
  const isForcedRest  = state.metrics.get('state.forced_rest')  ?? 0
  const novelty       = state.metrics.get('perception.novelty') ?? 0
  const stressLoad    = state.metrics.get('stress.load')        ?? 0
  const valence       = state.metrics.get('affect.valence')     ?? 0

  // ── Drop stale buffer entries ─────────────────────────────
  const cleanedBuffer = gs.salienceBuffer.filter( e => tick - e.tick < BUFFER_MAX_AGE_TICKS )

  // ── Accumulated workspace salience (GWT ignition pressure) ─
  // Computed up-front so it both overrides prediction-gating at the interval
  // boundary and drives the pre-interval early trigger further below.
  const totalSalience   = cleanedBuffer.reduce( ( s, e ) => s + ( e.event.salience ?? 0 ), 0 )
  const salienceCharged = totalSalience >= BUFFER_SALIENCE_TRIGGER

  // ── Forced rest (a simulated body's collapse) ─────────────
  // Yields to an obligation, as a chosen rest does (E2). The collapse is still
  // recorded: the body's forced rest goes on, the master answers.
  if( isForcedRest > 0 )
    return obligationWaits( state, deps )
      ? { shouldActivate: true,  reason: 'awakened_from_forced_rest', cleanedBuffer }
      : { shouldActivate: false, reason: 'forced_rest',               cleanedBuffer }

  // ── Voluntary rest/sleep — wake on high novelty or an obligation ─
  if( isResting > 0 || isSleeping > 0 ){
    const
    significantEvent = novelty > 0.8,
    hasPending = obligationWaits( state, deps ),
    // An idle rest also ends for a goal or a conversation (S3): it rested because nothing was owed.
    idleEnds = ( state.metrics.get( IDLE_RESTING ) ?? 0 ) > 0 && deps.idleOwed === true

    if( significantEvent || hasPending || idleEnds )
      return {
        shouldActivate: true,
        reason: `awakened_from_${isSleeping > 0 ? 'sleep' : 'rest'}`,
        cleanedBuffer
      }
    
    return {
      shouldActivate: false,
      reason: 'resting',
      cleanedBuffer
    }
  }

  // ── Count active goals ────────────────────────────────────
  let activeGoalCount = 0
  for( const entity of state.entities.values() )
    if( entity.type === 'goal' && entity.metadata?.status === 'active')
      activeGoalCount++

  // ── Physiological crises — bypass executiveInterval ───────
  if( stressLoad > 75 )
    return { shouldActivate: true, reason: 'stress_overload', cleanedBuffer }

  // Low energy and sleep pressure bypass nothing (E5, S2): a body crossing into
  // critical says so once, by its salience, which the workspace above already
  // weighs. A bypass here thought more often the weaker or sleepier the body.

  // ── Normal interval scheduling ────────────────────────────
  if( tick - gs.lastExecutiveTick >= gs.executiveInterval ){
    // Prediction-error gating — uses GenerativeModel.observe() which returns { gated }
    const energyErr  = deps.generativeModel.observe('energy.level', energy)
    const stressErr  = deps.generativeModel.observe('stress.load', stressLoad)
    const noveltyErr = deps.generativeModel.observe('perception.novelty', novelty)
    const valenceErr = deps.generativeModel.observe('affect.valence', valence)

    const allGated = energyErr.gated && stressErr.gated && noveltyErr.gated && valenceErr.gated
    const overdue  = tick - gs.lastExecutiveTick >= gs.executiveInterval * 1.5

    // A salience-charged workspace ignites even when every signal is well-predicted:
    // accumulated salient coalitions are exactly what GWT ignition is meant to catch,
    // so prediction-gating must not suppress them at the interval boundary.
    if( allGated && !overdue && !salienceCharged )
      return { shouldActivate: false, reason: 'prediction_gated', cleanedBuffer }

    return {
      shouldActivate: true,
      reason: salienceCharged ? 'salience_charged' : 'interval_elapsed',
      cleanedBuffer
    }
  }

  // ── Early ignition (pre-interval): a real surprise ────────
  // Not the charge alone (GWT gate 6f): the mind's own echoes each clear the
  // workspace threshold a little and, summed, woke the master at every cooldown,
  // so the interval paced nothing. They still charge the buffer, read above at
  // the interval. A facet's handoff (0.9) and a confident report ignite here.
  if( cleanedBuffer.some( e => ( e.event.salience ?? 0 ) >= EARLY_IGNITION_SALIENCE ) )
    return { shouldActivate: true, reason: 'surprise', cleanedBuffer }

  // ── Cognitive crises — early trigger ──────────────────────
  // Counter values are computed here (the caller will persist them via updateGatingState)
  const goallessTicks  = activeGoalCount === 0 ? gs.goallessTickCount + 1 : 0
  const lowValenceTicks = valence < -0.4 ? gs.lowValenceTickCount + 1 : 0

  if( goallessTicks > 20 )
    return { shouldActivate: true, reason: 'goalless_crisis', cleanedBuffer }
  
  if( lowValenceTicks > 30 )
    return { shouldActivate: true, reason: 'low_valence_crisis', cleanedBuffer }

  // ── High novelty — early trigger ──────────────────────────
  if( novelty > 0.7 )
    return { shouldActivate: true, reason: 'high_novelty', cleanedBuffer }

  return { shouldActivate: false, reason: 'no_trigger', cleanedBuffer }
}

/**
 * Update the persistent gating state after a tick.
 * Called every tick regardless of whether the executive activated.
 */
export function updateGatingState(
  gs: GatingState,
  state: ReadonlySimulationState,
  _tick: Tick,
  didActivate: boolean,
  cleanedBuffer: SalienceBufferEntry[],
): void {
  // Apply cleaned buffer
  gs.salienceBuffer = cleanedBuffer

  // Update crisis counters
  let activeGoalCount = 0
  for( const entity of state.entities.values() )
    if( entity.type === 'goal' && entity.metadata?.status === 'active')
      activeGoalCount++
  
  const valence = state.metrics.get('affect.valence') ?? 0

  gs.goallessTickCount  = activeGoalCount === 0 ? gs.goallessTickCount + 1 : 0
  gs.lowValenceTickCount = valence < -0.4 ? gs.lowValenceTickCount + 1 : 0

  if( didActivate )
    gs.lastExecutiveTick = _tick
}