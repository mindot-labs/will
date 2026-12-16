// ─────────────────────────────────────────────────────────────
// src/stem/tracts/budget.meter.ts
// ─────────────────────────────────────────────────────────────
//
// The stem's side of the felt budget (model-gateway §7.5, F1–F3). It adds each
// priced call to the day's spend, and when the spend crosses a band, or the UTC
// day turns, it says the band, never the dollars, through the stem's door. The
// mind is told how spent it is, never how much (W8c).
//
// The day is UTC's because the gateway's limit is a UTC day's. The stem may read
// the wall clock; cognition may not. A replay never reads this meter: it hands
// back the recorded `budget` inputs, so a price table edited later changes
// nothing in it.
// ─────────────────────────────────────────────────────────────

import type { BudgetBand, BudgetSignal } from '#cognition/felt.budget'

const DAY_MS = 86_400_000

// ── Options ──────────────────────────────────────────────────

/** Where each band begins and what it does to the pace (F3). Spent is always 100%. */
export interface BudgetBands {
  /** Share of the day spent at which band 1 begins. Default 0.8. */
  lowAt?:              number
  /** Band 1's rise of the deliberate threshold. Default 0.15. */
  lowRise?:            number
  /** Share of the day spent at which band 2 begins. Default 0.9. */
  nearAt?:             number
  /** Band 2's rise of the deliberate threshold. Default 0.3. */
  nearRise?:           number
  /** Band 2's multiple of the executive interval. Default 2. */
  nearIntervalFactor?: number
}

/** `WillConfig.budget` (F1): a day's budget in dollars, the day UTC's. */
export interface WillBudget {
  /** Dollars this Will may spend in a UTC day. */
  usdPerDay: number
  /** Dollars already spent since 00:00 UTC, so a restart does not refill the day. */
  spentUsd?: number
  bands?:    BudgetBands
}

export const DEFAULT_BUDGET_BANDS: Required<BudgetBands> = {
  lowAt:              0.8,
  lowRise:            0.15,
  nearAt:             0.9,
  nearRise:           0.3,
  nearIntervalFactor: 2,
}

/** A budget as given, checked; refused here rather than felt wrongly all day. */
export function resolveBudget( budget: WillBudget ): { usdPerDay: number, spentUsd: number, bands: Required<BudgetBands> } {
  const bands = { ...DEFAULT_BUDGET_BANDS, ...budget.bands }
  const spentUsd = budget.spentUsd ?? 0

  if( !Number.isFinite( budget.usdPerDay ) || budget.usdPerDay <= 0 )
    throw new Error(`budget.usdPerDay must be a positive number of dollars, not ${budget.usdPerDay}`)
  if( !Number.isFinite( spentUsd ) || spentUsd < 0 )
    throw new Error(`budget.spentUsd must be zero or more dollars, not ${spentUsd}`)
  if( !( 0 < bands.lowAt && bands.lowAt < bands.nearAt && bands.nearAt < 1 ) )
    throw new Error(`budget.bands must begin in order between 0 and 1 (lowAt ${bands.lowAt}, nearAt ${bands.nearAt})`)
  if( !( bands.lowRise >= 0 && bands.nearRise >= 0 && bands.nearIntervalFactor >= 1 ) )
    throw new Error('budget.bands may only slow a Will: rises of 0 or more, an interval factor of 1 or more')

  return { usdPerDay: budget.usdPerDay, spentUsd, bands }
}

/** The band a share of the day's budget falls in. */
export function bandOf( share: number, bands: Required<BudgetBands> ): BudgetBand {
  return share >= 1            ? 3
       : share >= bands.nearAt ? 2
       : share >= bands.lowAt  ? 1
       : 0
}

/** The band as the mind is told it: the band and its pace, no dollar. */
export function signalOf( band: BudgetBand, bands: Required<BudgetBands> ): BudgetSignal {
  return {
    band,
    deliberateRise: band >= 2 ? bands.nearRise : band === 1 ? bands.lowRise : 0,
    intervalFactor: band >= 2 ? bands.nearIntervalFactor : 1,
  }
}

// ── Meter ────────────────────────────────────────────────────

export class BudgetMeter {
  private readonly _usdPerDay: number
  private readonly _bands:     Required<BudgetBands>
  private _spent:  number
  private _day:    number
  private _band:   BudgetBand = 0   // a mind starts at band 0: metrics are not restored

  constructor(
    budget:                 WillBudget,
    private readonly _send: ( signal: BudgetSignal ) => void,
    private readonly _now:  () => number = () => Date.now(),   // determinism-ok: the stem's wall clock, never cognition's
  ){
    const resolved = resolveBudget( budget )
    this._usdPerDay = resolved.usdPerDay
    this._bands     = resolved.bands
    this._spent     = resolved.spentUsd
    this._day       = this._today()
  }

  /** The band now. */
  get band(): BudgetBand { return this._band }

  /** At launch: a day already spent in part is felt from the first tick. */
  start(): void { this._update() }

  /** A priced call, from `tokenTracker.onRecord`. Counted to the day it lands in. */
  spend( costUsd: number ): void {
    this.turn()
    if( Number.isFinite( costUsd ) && costUsd > 0 ) this._spent += costUsd
    this._update()
  }

  /** At each tick: at 00:00 UTC the day's spend starts again. */
  turn(): void {
    const today = this._today()
    if( today === this._day ) return
    this._day   = today
    this._spent = 0
    this._update()
  }

  private _today(): number { return Math.floor( this._now() / DAY_MS ) }

  private _update(): void {
    const band = bandOf( this._spent / this._usdPerDay, this._bands )
    if( band === this._band ) return
    this._band = band
    this._send( signalOf( band, this._bands ) )
  }
}
