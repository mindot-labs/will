// ─────────────────────────────────────────────────────────────
// src/cognition/felt.body.ts
// ─────────────────────────────────────────────────────────────
//
// Energy is what the body has (the energy note in devspace, its
// "Direction"). A host declares the reserves that limit its Will, each a level
// from 0 to 1, and energy is the lowest of them, times 100. The mind holds them
// as `body.<name>` metrics, written only by what came through the stem's door:
// the `body` channel, or an effector's ack naming a declared reserve (E8).
//
//   none       nothing declared     energy holds at full, never collapses
//   declared   reserves             energy = 100 × the lowest; rest restores none
//   simulated  the countdown        today's physiology: drains, rests, may collapse
//
// Money is never a reserve: the felt budget is its own channel (felt.budget.ts).
// ─────────────────────────────────────────────────────────────

import type { ReadonlySimulationState } from '#core/types'

// ── Metrics ──────────────────────────────────────────────────

/** Where a declared reserve is held: `body.battery`. */
export const RESERVE_PREFIX  = 'body.'
/** Seconds left of a rest or a sleep the Will chose (E1); 0 when it is not resting by choice. */
export const REST_REMAINING  = 'state.rest_remaining'
/** Seconds since the last collapse of a simulated body, once there was one (E3). */
export const SINCE_COLLAPSE  = 'energy.since_collapse'

/** How long a rest lasts when the act names no span and the body is at its critical level, in seconds. */
export const DEFAULT_REST_SECONDS  = 600
/** How long a sleep lasts when the act names no span: long enough to clear a sleep drive's pressure. */
export const DEFAULT_SLEEP_SECONDS = 900
/** The longest span a rest or sleep may name: a night. */
export const MAX_REST_SECONDS = 8 * 3600

/** The sleep drive's goal is active: a rest carries it out as sleep, for a simulated body (E1). */
export function hasSleepGoal( state: ReadonlySimulationState ): boolean {
  for( const e of state.entities.values() )
    if( e.type === 'goal' && e.metadata?.['status'] === 'active' && Array.isArray( e.metadata?.['tags'] )
        && ( e.metadata['tags'] as unknown[] ).includes('sleep') ) return true

  return false
}

export const reserveMetric = ( name: string ): string => `${RESERVE_PREFIX}${name}`

export type BodyKind = 'none' | 'declared' | 'simulated'

/** What the stem sends through its door: the reserves it read, each 0 to 1. */
export interface BodySignal {
  reserves: Record<string, number>
}

// ── Readers ──────────────────────────────────────────────────

/** The declared reserves the mind holds, by name, in a stable order. */
export function readReserves( state: ReadonlySimulationState ): Array<[ string, number ]> {
  const out: Array<[ string, number ]> = []
  for( const [ key, value ] of state.metrics ?? [] )
    if( key.startsWith( RESERVE_PREFIX ) ) out.push( [ key.slice( RESERVE_PREFIX.length ), value ] )

  return out.sort( ( a, b ) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0 )
}

/** The reserve that sets energy: the lowest, the first by name on a tie. Null with none declared. */
export function lowestReserve( state: ReadonlySimulationState ): { name: string, level: number } | null {
  let lowest: { name: string, level: number } | null = null
  for( const [ name, level ] of readReserves( state ) )
    if( !lowest || level < lowest.level ) lowest = { name, level }

  return lowest
}

/**
 * How much the body asks for rest, 0 to 1: none above its low level (30), all
 * of it at its critical level (10), the regulator's thresholds as seeded. A rest
 * nobody named lasts this share of `DEFAULT_REST_SECONDS`, so a reflex reaching
 * for rest at a battery of 80% stands nothing down (E1).
 */
export function restNeed( state: ReadonlySimulationState ): number {
  const
  params   = state.entities?.get('engine-config-energy')?.metadata?.params as Record<string, number> | undefined,
  low      = params?.lowEnergyThreshold      ?? 30,
  critical = params?.criticalEnergyThreshold ?? 10,
  energy   = state.metrics?.get('energy.level') ?? 100

  return Math.max( 0, Math.min( 1, ( low - energy ) / ( low - critical ) ) )
}

/**
 * Which body the mind has. Declared once a reading has come through the door;
 * simulated when the host chose the countdown (`engine-config-energy`'s
 * `simulated`, seeded from `WillConfig.energy`); none otherwise. A state with
 * no seed (an engine run on its own) takes `simulatedUnseeded`.
 */
export function bodyKind( state: ReadonlySimulationState, simulatedUnseeded = false ): BodyKind {
  if( readReserves( state ).length > 0 ) return 'declared'

  const simulated = ( state.entities?.get('engine-config-energy')?.metadata?.params as Record<string, unknown> | undefined )?.simulated
  return ( simulated === undefined ? simulatedUnseeded : simulated === 1 ) ? 'simulated' : 'none'
}
