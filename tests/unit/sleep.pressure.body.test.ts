// ─────────────────────────────────────────────────────────────
// tests/unit/sleep.pressure.body.test.ts
// ─────────────────────────────────────────────────────────────
// Energy note S1 and S2 (devspace `__ENERGY_FOR_ENTERPRISE.md`, "Sleep pressure
// and idle rest"). Sleep pressure built on wall time whatever the body, so a
// declared body, which never sleeps, saturated at 100 and `sleep_pressure_critical`
// woke the master at every cooldown, for good. Now pressure is the simulated
// body's alone (S1), and a crossing into critical is said once, by its salience,
// with no bypass of the interval (S2), as low energy is (E5).

import { describe, it, expect } from 'vitest'
import { SleepPressureRegulator, SLEEP_CRITICAL_PRESSURE } from '#faculties/sleep.pressure.regulator'
import { evaluateGating, type GatingState } from '#faculties/executive.engine/gating'
import type { GenerativeModel } from '#cognition/generative.model'
import type { ReadonlySimulationState, SimulationContext, Tick } from '#core/types'

type Entities = Array<[ string, { id: string, type: string, metadata: Record<string, unknown> } ]>

const SIMULATED = { simulated: 1, collapse: 1, collapseMinGapSeconds: 0 }
const CTX = {} as unknown as SimulationContext

function state( metrics: Record<string, number>, params?: Record<string, number>, entities: Entities = [] ): ReadonlySimulationState {
  const config: Entities = params ? [ [ 'engine-config-energy', { id: 'engine-config-energy', type: 'engine.config', metadata: { params } } ] ] : []
  return { tick: 1, time: 0, metrics: new Map( Object.entries( metrics ) ), entities: new Map( [ ...config, ...entities ] ) } as unknown as ReadonlySimulationState
}

/** Run the regulator awake for `seconds`, one second a tick, feeding back its pressure. */
async function awake( reg: SleepPressureRegulator, seconds: number, metrics: Record<string, number>, params?: Record<string, number> ){
  let pressure = 0, peak = 0
  for( let t = 0; t < seconds; t++ ){
    const r = await reg.react( 1000 as never, t as never, state( { ...metrics, 'sleep.pressure': pressure }, params ), CTX )
    pressure = ( r.commands?.metrics ?? [] ).find( m => m[0] === 'sleep.pressure')?.[1] ?? pressure
    peak = Math.max( peak, pressure )
  }
  return { pressure, peak }
}

const EIGHT_HOURS = 8 * 3600

describe('sleep pressure is the simulated body\'s (S1)', () => {
  it('a declared body holds it at 0 through eight hours awake', async () => {
    expect( ( await awake( new SleepPressureRegulator(), EIGHT_HOURS, { 'body.battery': 0.8 } ) ).peak ).toBe( 0 )
  })

  it('no body holds it at 0 too', async () => {
    expect( ( await awake( new SleepPressureRegulator(), EIGHT_HOURS, {} ) ).peak ).toBe( 0 )
  })

  it('a simulated body builds it past critical, as before', async () => {
    const seeded = await awake( new SleepPressureRegulator(), 2 * 3600, {}, SIMULATED )
    expect( seeded.pressure ).toBeGreaterThan( SLEEP_CRITICAL_PRESSURE )
    // An engine run on its own, told it is the countdown body.
    const alone = await awake( new SleepPressureRegulator({ simulated: true }), 2 * 3600, {} )
    expect( alone.pressure ).toBeCloseTo( seeded.pressure, 9 )
  })
})

describe('critical sleep pressure is said once and bypasses nothing (S2)', () => {
  it('the crossing publishes sleep.pressure.critical once, above the workspace threshold', async () => {
    const reg = new SleepPressureRegulator()
    const critical: Array<{ salience: number }> = []
    reg.attachBus( { publish: ( e: { type: string, salience: number } ) => { if( e.type === 'sleep.pressure.critical') critical.push( e ) }, subscribe: () => () => {} } as never )
    const { pressure } = await awake( reg, 3 * 3600, {}, SIMULATED )
    expect( pressure ).toBeGreaterThan( SLEEP_CRITICAL_PRESSURE )
    expect( critical ).toHaveLength( 1 )
    expect( critical[0]!.salience ).toBeGreaterThanOrEqual( 0.7 )
  })

  const model = { observe: () => ( { gated: true } ) } as unknown as GenerativeModel
  const gs = (): GatingState => ( {
    executiveInterval: 15, cooldownTicks: 5, lastExecutiveTick: 0, salienceBuffer: [], goallessTickCount: 0, lowValenceTickCount: 0,
  } )
  const goal: Entities = [ [ 'g', { id: 'g', type: 'goal', metadata: { status: 'active' } } ] ]
  const gate = ( metrics: Record<string, number> ) =>
    evaluateGating( state( metrics, SIMULATED, goal ), 8 as Tick, { generativeModel: model, hasPendingWork: false }, gs() )

  it('a body at pressure 90 decides as one at 20', () => {
    expect( gate( { 'sleep.pressure': 90 } ) ).toEqual( gate( { 'sleep.pressure': 20 } ) )
    expect( gate( { 'sleep.pressure': 90 } ).shouldActivate ).toBe( false )
  })
})
