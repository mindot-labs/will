// ─────────────────────────────────────────────────────────────
// tests/unit/felt.budget.test.ts
// ─────────────────────────────────────────────────────────────
//
// The felt budget, piece by piece (model-gateway §7.5): the stem's meter and
// its bands (F1–F3), the third term of `readEffectiveParams` and the pace read
// through it (F4, F5), the gate of a spent Will (F6), and how it is felt (F7).
// The Will as a whole is in tests/integration/felt.budget.test.ts.

import { describe, it, expect } from 'vitest'
import { BudgetMeter, bandOf, DEFAULT_BUDGET_BANDS, resolveBudget } from '#stem/tracts/budget.meter'
import { BUDGET_BAND, BUDGET_DELIBERATE_RISE, BUDGET_INTERVAL_FACTOR, budgetEventType, type BudgetSignal } from '#cognition/felt.budget'
import { readEffectiveParams, readBaseParams, readPersonaPrior, PERSONA_PRIOR_ID } from '#cognition/persona.prior'
import { readRuntimeConfig } from '#faculties/executive.engine/config'
import { evaluateGating, type GatingState } from '#faculties/executive.engine/gating'
import { GenerativeModel } from '#cognition/generative.model'
import { InhibitionController } from '#cognition/faculties/inhibition.controller'
import { Interoception } from '#cognition/faculties/interoception'
import { PromptFactory } from '#faculties/executive.engine/prompt.factory'
import { FacetSupervisor, type FacetSpawnDeps } from '#faculties/executive.engine/facet.supervisor'
import type { ExecutiveFacet } from '#faculties/executive.engine/facet'
import type { ReadonlySimulationState } from '#core/types'

const at = ( iso: string ) => () => Date.parse( iso )

/** A meter on a clock the test moves, and what it said. */
function meter( budget: { usdPerDay: number, spentUsd?: number, bands?: object }, iso = '2026-12-16T12:00:00Z' ){
  const sent: BudgetSignal[] = []
  let now = Date.parse( iso )
  const m = new BudgetMeter( budget, s => { sent.push( s ) }, () => now )
  return { m, sent, bands: () => sent.map( s => s.band ), set: ( t: string ) => { now = Date.parse( t ) } }
}

/** A state holding the executive's base, a persona prior and, if given, a band. */
function state( metrics: Record<string, number> = {}, prior: Record<string, number> = { deliberateThreshold: -0.1 } ): ReadonlySimulationState {
  return {
    tick: 1,
    entities: new Map<string, unknown>( [
      [ 'engine-config-executive', { id: 'engine-config-executive', type: 'engine-config', metadata: { params: { executiveInterval: 60, cooldownTicks: 5, deliberateThreshold: 0.5, maxFacets: 10 } } } ],
      [ 'engine-config-attention', { id: 'engine-config-attention', type: 'engine-config', metadata: { params: { maxFoci: 3 } } } ],
      [ 'engine-config-namesake', { id: 'engine-config-namesake', type: 'engine-config', metadata: { params: { deliberateThreshold: 0.5, executiveInterval: 10 } } } ],
      [ PERSONA_PRIOR_ID, { id: PERSONA_PRIOR_ID, type: 'persona.prior', metadata: { priors: { 'engine-config-executive': prior }, version: 1, updatedAtTick: 0 } } ],
    ] ),
    metrics: new Map( Object.entries( metrics ) ),
  } as never
}

/** The metrics a band leaves in state, as the stem's door writes them. */
const felt = ( band: number ) => {
  const s = { band, ...( band >= 2 ? { r: 0.3, f: 2 } : band === 1 ? { r: 0.15, f: 1 } : { r: 0, f: 1 } ) }
  return { [ BUDGET_BAND ]: s.band, [ BUDGET_DELIBERATE_RISE ]: s.r, [ BUDGET_INTERVAL_FACTOR ]: s.f }
}

// ── The meter (F1–F3) ───────────────────────────────────────

describe('the stem\'s meter', () => {
  it('crosses each band once, and says each in words of the band and its pace, no dollar', () => {
    const { m, sent, bands } = meter( { usdPerDay: 10 } )
    m.start()
    expect( sent ).toEqual( [] )                       // under 80%: nothing to say
    for( let i = 0; i < 7; i++ ) m.spend( 1 )          // 70%
    expect( bands() ).toEqual( [] )
    m.spend( 1 )                                       // 80%
    m.spend( 0.5 )                                     // 85%: still band 1, not said again
    expect( bands() ).toEqual( [ 1 ] )
    m.spend( 0.5 )                                     // 90%
    m.spend( 0.5 )
    expect( bands() ).toEqual( [ 1, 2 ] )
    m.spend( 0.5 )                                     // 100%
    m.spend( 5 )                                       // and over: still spent, said once
    expect( bands() ).toEqual( [ 1, 2, 3 ] )
    expect( sent ).toEqual( [
      { band: 1, deliberateRise: 0.15, intervalFactor: 1 },
      { band: 2, deliberateRise: 0.3,  intervalFactor: 2 },
      { band: 3, deliberateRise: 0.3,  intervalFactor: 2 },
    ] )
    expect( m.band ).toBe( 3 )
  })

  it('a day already spent in part at launch is said at once; a jump across bands is said once', () => {
    const part = meter( { usdPerDay: 2, spentUsd: 1.7 } )
    part.m.start()
    expect( part.bands() ).toEqual( [ 1 ] )

    const jump = meter( { usdPerDay: 2 } )
    jump.m.start()
    jump.m.spend( 3 )
    expect( jump.bands() ).toEqual( [ 3 ] )
  })

  it('turns at 00:00 UTC: the day\'s spend starts again, and the band it falls to is said', () => {
    const { m, bands, set } = meter( { usdPerDay: 1 }, '2026-12-16T23:59:59.000Z' )
    m.start()
    m.spend( 1 )
    m.turn()
    expect( bands() ).toEqual( [ 3 ] )                 // the same day: still spent
    set('2026-12-16T23:59:59.999Z')
    m.turn()
    expect( bands() ).toEqual( [ 3 ] )
    set('2026-12-17T00:00:00.000Z')
    m.turn()
    expect( bands() ).toEqual( [ 3, 0 ] )              // a new day
    m.turn()
    expect( bands() ).toEqual( [ 3, 0 ] )              // said once
    m.spend( 0.85 )                                    // counted to the new day only
    expect( bands() ).toEqual( [ 3, 0, 1 ] )
  })

  it('a call that lands after midnight is counted to the new day, and the old day\'s spend is dropped first', () => {
    const { m, bands, set } = meter( { usdPerDay: 1 }, '2026-12-16T23:00:00Z' )
    m.start()
    m.spend( 0.85 )
    expect( bands() ).toEqual( [ 1 ] )
    set('2026-12-17T00:00:05Z')
    m.spend( 0.1 )                                     // no tick between: the call turns the day itself
    expect( bands() ).toEqual( [ 1, 0 ] )
    expect( m.band ).toBe( 0 )
  })

  it('reads the clock it is given, which is UTC\'s day, not the host\'s', () => {
    const local = new BudgetMeter( { usdPerDay: 1, spentUsd: 1 }, () => {}, at('2026-12-16T23:30:00-05:00') )   // 04:30 UTC the next day
    local.start()
    expect( local.band ).toBe( 3 )
  })

  it('takes its bands as options, with the design\'s defaults', () => {
    expect( DEFAULT_BUDGET_BANDS ).toEqual( { lowAt: 0.8, lowRise: 0.15, nearAt: 0.9, nearRise: 0.3, nearIntervalFactor: 2 } )
    const { m, sent } = meter( { usdPerDay: 10, bands: { lowAt: 0.5, nearAt: 0.6, nearIntervalFactor: 3, lowRise: 0.05 } } )
    m.start()
    m.spend( 5 )
    m.spend( 1 )
    expect( sent ).toEqual( [ { band: 1, deliberateRise: 0.05, intervalFactor: 1 }, { band: 2, deliberateRise: 0.3, intervalFactor: 3 } ] )
    expect( bandOf( 0.79, DEFAULT_BUDGET_BANDS ) ).toBe( 0 )
    expect( bandOf( 1, DEFAULT_BUDGET_BANDS ) ).toBe( 3 )
  })

  it('counts nothing for an unpriced or nonsense cost', () => {
    const { m, bands } = meter( { usdPerDay: 1, spentUsd: 0.85 } )
    m.start()
    m.spend( NaN ); m.spend( -5 ); m.spend( Infinity ); m.spend( 0 )
    expect( bands() ).toEqual( [ 1 ] )                 // neither lowered nor made nonsense
    m.spend( 0.06 )
    expect( bands() ).toEqual( [ 1, 2 ] )              // and the day still counts
  })

  it('refuses a budget it could only feel wrongly', () => {
    expect( () => resolveBudget( { usdPerDay: 0 } ) ).toThrow( /usdPerDay/ )
    expect( () => resolveBudget( { usdPerDay: -1 } ) ).toThrow( /usdPerDay/ )
    expect( () => resolveBudget( { usdPerDay: NaN } ) ).toThrow( /usdPerDay/ )
    expect( () => resolveBudget( { usdPerDay: 1, spentUsd: -0.1 } ) ).toThrow( /spentUsd/ )
    expect( () => resolveBudget( { usdPerDay: 1, bands: { lowAt: 0.9, nearAt: 0.8 } } ) ).toThrow( /in order/ )
    expect( () => resolveBudget( { usdPerDay: 1, bands: { nearAt: 1 } } ) ).toThrow( /in order/ )
    expect( () => resolveBudget( { usdPerDay: 1, bands: { nearIntervalFactor: 0.5 } } ) ).toThrow( /only slow/ )
    expect( () => resolveBudget( { usdPerDay: 1, bands: { lowRise: -0.1 } } ) ).toThrow( /only slow/ )
    expect( resolveBudget( { usdPerDay: 1 } ).spentUsd ).toBe( 0 )
  })
})

describe('the events a band\'s move makes (F8)', () => {
  it('low on the way down to spent, spent at the floor, restored on the way back', () => {
    expect( budgetEventType( 0, 1 ) ).toBe('budget.low')
    expect( budgetEventType( 1, 2 ) ).toBe('budget.low')
    expect( budgetEventType( 2, 3 ) ).toBe('budget.spent')
    expect( budgetEventType( 0, 3 ) ).toBe('budget.spent')
    expect( budgetEventType( 3, 0 ) ).toBe('budget.restored')
    expect( budgetEventType( 2, 1 ) ).toBe('budget.restored')
    expect( budgetEventType( 2, 2 ) ).toBeNull()
  })
})

// ── The pace, read through readEffectiveParams (F4, F5) ─────

describe('each band\'s threshold and interval, read through readEffectiveParams', () => {
  it('band 0, or no budget at all, is base ⊕ prior and nothing more', () => {
    const none = readEffectiveParams( state(), 'engine-config-executive')
    expect( none ).toEqual( { executiveInterval: 60, cooldownTicks: 5, deliberateThreshold: 0.4, maxFacets: 10 } )
    expect( readEffectiveParams( state( felt( 0 ) ), 'engine-config-executive') ).toEqual( none )
  })

  it('band 1 raises the deliberate threshold by 0.15; band 2 by 0.3, and doubles the interval', () => {
    const one = readEffectiveParams( state( felt( 1 ) ), 'engine-config-executive')
    expect( one.deliberateThreshold ).toBeCloseTo( 0.55 )
    expect( one.executiveInterval ).toBe( 60 )
    const two = readEffectiveParams( state( felt( 2 ) ), 'engine-config-executive')
    expect( two.deliberateThreshold ).toBeCloseTo( 0.7 )
    expect( two.executiveInterval ).toBe( 120 )
    expect( two.cooldownTicks ).toBe( 5 )
    expect( two.maxFacets ).toBe( 10 )
  })

  it('touches no other engine\'s params', () => {
    expect( readEffectiveParams( state( felt( 2 ) ), 'engine-config-attention') ).toEqual( { maxFoci: 3 } )
    // An engine with params of the same names is still not the executive.
    expect( readEffectiveParams( state( felt( 2 ) ), 'engine-config-namesake') ).toEqual( { deliberateThreshold: 0.5, executiveInterval: 10 } )
  })

  it('writes neither the base nor the prior', () => {
    const s = state( felt( 2 ) )
    const base  = structuredClone( readBaseParams( s, 'engine-config-executive') )
    const prior = structuredClone( readPersonaPrior( s, 'engine-config-executive') )
    readEffectiveParams( s, 'engine-config-executive')
    readEffectiveParams( s, 'engine-config-executive')
    expect( readBaseParams( s, 'engine-config-executive') ).toEqual( base )
    expect( readPersonaPrior( s, 'engine-config-executive') ).toEqual( prior )
    expect( base ).toEqual( { executiveInterval: 60, cooldownTicks: 5, deliberateThreshold: 0.5, maxFacets: 10 } )
    expect( prior ).toEqual( { deliberateThreshold: -0.1 } )
  })

  it('the executive\'s runtime pace is the effective one, so a band stretches it', () => {
    expect( readRuntimeConfig( state(), {} ) ).toEqual( { executiveInterval: 60, cooldownTicks: 5 } )
    expect( readRuntimeConfig( state( felt( 2 ) ), {} ) ).toEqual( { executiveInterval: 120, cooldownTicks: 5 } )
    expect( readRuntimeConfig( { entities: new Map(), metrics: new Map() } as never, { executiveInterval: 7 } ) ).toEqual( { executiveInterval: 7, cooldownTicks: 5 } )
  })

  it('inhibition reads the executive\'s effective interval: a longer gap relaxes it', () => {
    const strength = ( s: ReadonlySimulationState ) => {
      const c = new InhibitionController() as never as { _readConfigFromState( s: ReadonlySimulationState ): void; _inhibitionStrength: number }
      c._readConfigFromState( s )
      return c._inhibitionStrength
    }
    expect( strength( state() ) ).toBeCloseTo( 0.6 * 30 / 60 )
    expect( strength( state( felt( 2 ) ) ) ).toBeCloseTo( 0.6 * 30 / 120 )
  })
})

// ── The gate of a spent Will (F6) ───────────────────────────

describe('a spent Will\'s master', () => {
  const gs = (): GatingState => ( { executiveInterval: 5, cooldownTicks: 0, lastExecutiveTick: -100, salienceBuffer: [], goallessTickCount: 0, lowValenceTickCount: 0 } )
  const deps = ( hasPendingWork = false ) => ( { generativeModel: new GenerativeModel(), hasPendingWork } )
  const crisis = { 'energy.level': 5, 'sleep.pressure': 90, 'stress.load': 90, 'perception.novelty': 1 }

  it('is gated shut, a crisis notwithstanding', () => {
    expect( evaluateGating( state( { ...crisis, ...felt( 3 ) } ), 10 as never, deps(), gs() ) )
      .toMatchObject( { shouldActivate: false, reason: 'spent' } )
  })

  it('a call already made is still pending, and finishes', () => {
    expect( evaluateGating( state( felt( 3 ) ), 10 as never, deps( true ), gs() ).reason ).toBe('hasPendingWork')
  })

  it('one nearly spent still thinks', () => {
    expect( evaluateGating( state( { ...crisis, ...felt( 2 ) } ), 10 as never, deps(), gs() ).shouldActivate ).toBe( true )
  })
})

// ── It feels it (F7) ────────────────────────────────────────

describe('it feels it, in words and no number', () => {
  const signals = async ( metrics: Record<string, number> ) => {
    const result = await new Interoception().react( 1 as never, 7 as never, state( { 'energy.level': 60, ...metrics } ), {} as never )
    const percept = result.commands!.set!.find( e => e.type === 'interoception')!
    return ( percept.metadata as { signals: Array<{ metric: string, interpretation: string }> } ).signals
  }

  it('interoception: running low, nearly spent, spent; and nothing under the first band', async () => {
    expect( ( await signals( felt( 1 ) ) ).find( s => s.metric === BUDGET_BAND )?.interpretation ).toBe('running low')
    expect( ( await signals( felt( 2 ) ) ).find( s => s.metric === BUDGET_BAND )?.interpretation ).toBe('nearly spent')
    expect( ( await signals( felt( 3 ) ) ).find( s => s.metric === BUDGET_BAND )?.interpretation ).toBe('spent')
    expect( ( await signals( felt( 0 ) ) ).map( s => s.metric ) ).toEqual( [ 'energy.level' ] )
    expect( ( await signals( {} ) ).map( s => s.metric ) ).toEqual( [ 'energy.level' ] )
  })

  it('the executive\'s prompt gains a line beside its energy from the first band, with no number', () => {
    const line = ( band: number ) => ( PromptFactory as never as { _buildDayReserve( s: ReadonlySimulationState ): string } )._buildDayReserve( state( felt( band ) ) )
    expect( line( 0 ) ).toBe('')
    expect( line( 1 ) ).toContain('I am running low for today')
    expect( line( 2 ) ).toContain('I am nearly spent for today')
    for( const band of [ 1, 2, 3 ] ) expect( line( band ) ).not.toMatch( /\d|\$|usd|dollar|cost|price/i )
  })
})

// ── A spent Will's facets (F6) ──────────────────────────────

describe('a spent Will\'s facets', () => {
  /** A facet that only records, as in the supervisor's own tests: the registry is under test. */
  const supervisor = () => new FacetSupervisor( { createFacet: id => ( {
    facetId: id, busy: false, lastActiveTick: 0, reasoningHistory: [],
    markActive(){}, restoreReasoningHistory(){}, setStateRef(){}, setFocus(){}, report(){},
    subscribe: () => () => {}, setChunkHandler(){}, pump(){}, attachSessionLogger(){}, destroy(){},
  } ) as unknown as ExecutiveFacet } )
  const deps = ( band: number ): FacetSpawnDeps => ( {
    bus: {} as never, llmDirector: {} as never, contextDeps: {} as never, promptDeps: {} as never,
    willId: 'w', key: 'conversation:ada', stateRef: { tick: 1, entities: new Map(), metrics: new Map( [ [ BUDGET_BAND, band ] ] ) } as never,
  } )

  it('opens no thread of attention, an open one included', () => {
    const sup = supervisor()
    expect( sup.spawn( deps( 3 ) ) ).toEqual( { attention: 'spent' } )
    expect( sup.size ).toBe( 0 )

    const open = sup.spawn( deps( 2 ) )                // nearly spent: a thread still opens
    expect( open.attention ).toBe('available')
    expect( sup.spawn( deps( 3 ) ) ).toEqual( { attention: 'spent' } )   // not handed back once spent
  })
})
