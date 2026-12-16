// ─────────────────────────────────────────────────────────────
// src/cognition/idle.rest.ts  —  resting when nothing is owed
// ─────────────────────────────────────────────────────────────
//
// A host's option, off by default (energy note, S3). A Will keeps thinking
// when uncalled; a host that wants a quiet one says after how long with
// nothing owed it stands down. The rest it enters is the rest a Will chooses
// (E1): `state.resting` for a span, which the master's gate already honours
// and an obligation already breaks (E2). This only says when to enter it, and
// when to leave it for a reason a chosen rest does not have: a goal.
//
// Idle seconds are a metric, not a field, so a restart or a replay counts on
// from where it was.

import type { ReadonlySimulationState, StateCommands } from '#core/types'
import { REST_REMAINING, MAX_REST_SECONDS, bodyKind, hasSleepGoal } from '#cognition/felt.body'
import { readEffectiveParams } from '#cognition/persona.prior'

// ── Configuration ────────────────────────────────────────────

/** `WillConfig.idleRest`: after how many seconds with nothing owed the master rests, and for how long at most. */
export interface WillIdleRest {
  afterSeconds: number
  /** The longest idle rest, in seconds; capped at a night (8 h), as any rest. Default: the cap. */
  maxSeconds?: number
}

export const IDLE_REST_CONFIG = 'engine-config-idle-rest'

/** Refused before a mind is assembled. */
export function resolveIdleRest( idle: WillIdleRest ): void {
  if( !( Number.isFinite( idle.afterSeconds ) && idle.afterSeconds > 0 ) )
    throw new Error(`idleRest.afterSeconds must be a positive number of seconds, not ${idle.afterSeconds}`)
  if( idle.maxSeconds !== undefined && !( Number.isFinite( idle.maxSeconds ) && idle.maxSeconds > 0 ) )
    throw new Error(`idleRest.maxSeconds must be a positive number of seconds, not ${idle.maxSeconds}`)
}

/** What `engine-config-idle-rest` is seeded with. `afterSeconds` 0 is off. */
export function idleRestParams( idle: WillIdleRest | undefined ): { afterSeconds: number, maxSeconds: number } {
  return {
    afterSeconds: idle?.afterSeconds ?? 0,
    maxSeconds:   Math.min( MAX_REST_SECONDS, idle?.maxSeconds ?? MAX_REST_SECONDS ),
  }
}

export function readIdleRest( state: ReadonlySimulationState ): { afterSeconds: number, maxSeconds: number } {
  const p = readEffectiveParams( state, IDLE_REST_CONFIG )
  return { afterSeconds: p.afterSeconds ?? 0, maxSeconds: Math.min( MAX_REST_SECONDS, p.maxSeconds ?? MAX_REST_SECONDS ) }
}

// ── State ────────────────────────────────────────────────────

/** Seconds with nothing owed, counted while awake. */
export const IDLE_SECONDS = 'state.idle_seconds'
/** The rest under way is an idle one: the idle rest's own to end. */
export const IDLE_RESTING = 'state.rest_idle'
/** What the first cycle after an idle rest is told: how long, and what woke it. */
export const IDLE_WOKE    = 'idle-rest-woke'

/** Tagged on a drive's goal at birth. It is the mind's own murmur, not something owed. */
export const DRIVE_GOAL_TAG = 'drive'

/** An active goal of the Will's own or its host's: not a drive's. */
export function goalOwed( state: ReadonlySimulationState ): boolean {
  for( const e of state.entities.values() )
    if( e.type === 'goal' && e.metadata?.['status'] === 'active'
        && !( Array.isArray( e.metadata?.['tags'] ) && ( e.metadata['tags'] as unknown[] ).includes( DRIVE_GOAL_TAG ) ) )
      return true

  return false
}

/** What ended an idle rest, in the words the next cycle reads. */
export type IdleWake = 'an obligation' | 'a goal' | 'a conversation' | 'its span ending'

/**
 * One tick of idle rest. `owed` says what is owed now, if anything (an
 * obligation, a goal, an open conversation). Returns the metrics and entities
 * to write; nothing when the option is off.
 */
export function idleRestStep(
  state:   ReadonlySimulationState,
  seconds: number,
  owed:    Exclude<IdleWake, 'its span ending'> | undefined,
): StateCommands | undefined {
  const { afterSeconds, maxSeconds } = readIdleRest( state )
  if( afterSeconds <= 0 ) return undefined

  const
  m          = state.metrics,
  idle       = m.get( IDLE_SECONDS ) ?? 0,
  idleRest   = ( m.get( IDLE_RESTING ) ?? 0 ) > 0,
  resting    = ( m.get('state.resting') ?? 0 ) > 0 || ( m.get('state.sleeping') ?? 0 ) > 0 || ( m.get('state.forced_rest') ?? 0 ) > 0,
  woke       = ( by: IdleWake ): StateCommands => ( {
    metrics: [ [ IDLE_RESTING, 0 ], [ IDLE_SECONDS, 0 ],
      ...( by === 'its span ending' ? [] : [ [ 'state.resting', 0 ], [ 'state.sleeping', 0 ], [ REST_REMAINING, 0 ] ] as Array<[ string, number ]> ) ],
    set: [ { id: IDLE_WOKE, type: 'idle.rest.woke', metadata: { by, seconds: Math.round( maxSeconds - ( m.get( REST_REMAINING ) ?? 0 ) ), tick: state.tick } } ],
  } )

  if( idleRest ){
    if( !resting ) return woke('its span ending')
    return owed ? woke( owed ) : undefined
  }

  // A rest it chose, or its body's, counts no idle time; anything owed resets it.
  if( resting || owed ) return idle > 0 ? { metrics: [ [ IDLE_SECONDS, 0 ] ] } : undefined

  const now = idle + seconds
  if( now < afterSeconds ) return { metrics: [ [ IDLE_SECONDS, now ] ] }

  // A simulated body that needs sleep sleeps (S3): its sleep drive's goal is active.
  const sleeps = bodyKind( state ) === 'simulated' && hasSleepGoal( state )
  return { metrics: [ [ IDLE_SECONDS, 0 ], [ IDLE_RESTING, 1 ], [ sleeps ? 'state.sleeping' : 'state.resting', 1 ], [ REST_REMAINING, maxSeconds ] ] }
}
