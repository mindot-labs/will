// ─────────────────────────────────────────────────────────────
// src/cognition/felt.budget.ts
// ─────────────────────────────────────────────────────────────
//
// The felt budget (model-gateway §7.5): how spent a Will is today, as the mind
// holds it. The stem meters the day's spend in dollars and sends the band it
// reached through its door (`budget` channel); cognition holds the band and
// what the band does to its pace, never a dollar (W8c, R2).
//
//   band 0  under 80% spent      as it was
//   band 1  from 80%             "running low"   deliberate threshold rises
//   band 2  from 90%             "nearly spent"  rises further, interval stretches
//   band 3  100%                 "spent"         no master's or facet's call
//
// With no budget, nothing here is ever written, and every reader below
// returns what changes nothing.
// ─────────────────────────────────────────────────────────────

import type { ReadonlySimulationState } from '#core/types'

// ── Metrics ──────────────────────────────────────────────────

/** The band reached today, 0 to 3. */
export const BUDGET_BAND             = 'budget.band'
/** How much the band raises the executive's `deliberateThreshold`. */
export const BUDGET_DELIBERATE_RISE  = 'budget.deliberate_rise'
/** By how much the band multiplies the executive's `executiveInterval`. */
export const BUDGET_INTERVAL_FACTOR  = 'budget.interval_factor'

/**
 * A metric of the felt budget. Only the stem's `budget` channel writes one: a
 * host's ack that names one is refused, or it could undo a spent day (F6).
 */
export function isBudgetMetric( key: string ): boolean { return key.startsWith('budget.') }

export type BudgetBand = 0 | 1 | 2 | 3

export const SPENT: BudgetBand = 3

/** What the stem sends through its door when the band changes. */
export interface BudgetSignal {
  band:           BudgetBand
  deliberateRise: number
  intervalFactor: number
}

// ── Readers ──────────────────────────────────────────────────

export function readBudgetBand( state: ReadonlySimulationState ): BudgetBand {
  return ( state.metrics?.get( BUDGET_BAND ) ?? 0 ) as BudgetBand
}

/** Spent for the day: no call is made until the day turns or the budget grows. */
export function isSpent( state: ReadonlySimulationState ): boolean {
  return readBudgetBand( state ) >= SPENT
}

/** The band in words, as the mind feels it. No number. */
export function budgetWords( band: number ): string | null {
  return band >= 3 ? 'spent'
       : band >= 2 ? 'nearly spent'
       : band >= 1 ? 'running low'
       : null
}

/**
 * The third term of `readEffectiveParams` (F4): base ⊕ prior, then the band's
 * pace. Applied to the executive's params only, and only to those the caller
 * already has. Writes nothing: a tired evening is not a change of character.
 */
export function applyBudgetTerm(
  state:          ReadonlySimulationState,
  engineConfigId: string,
  params:         Record<string, number>
): void {
  if( engineConfigId !== 'engine-config-executive') return

  const
  rise   = state.metrics?.get( BUDGET_DELIBERATE_RISE ) ?? 0,
  factor = state.metrics?.get( BUDGET_INTERVAL_FACTOR ) ?? 1

  if( typeof params.deliberateThreshold === 'number') params.deliberateThreshold += rise
  if( typeof params.executiveInterval   === 'number') params.executiveInterval   *= factor
}

/** The event the bus carries when the band moves from `from` to `to` (F8), or none. */
export function budgetEventType( from: number, to: number ): 'budget.low' | 'budget.spent' | 'budget.restored' | null {
  if( to === from ) return null
  if( to < from )   return 'budget.restored'
  return to >= SPENT ? 'budget.spent' : 'budget.low'
}
