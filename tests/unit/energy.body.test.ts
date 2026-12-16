// ─────────────────────────────────────────────────────────────
// tests/unit/energy.body.test.ts
// ─────────────────────────────────────────────────────────────
//
// Energy is what the body has (devspace `strategy/will/__ENERGY_FOR_ENTERPRISE.md`,
// "Proposals, as decided"), part by part: the regulator per body (E7, E1, E3,
// E5), the gate (E2, E5), the rest act (E1), the prompt (E4) and the door's
// checks (E7). The whole-Will checks are in tests/integration/energy.body.test.ts.
// ─────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest'
import { EnergyRegulator } from '#faculties/energy.regulator'
import { evaluateGating, type GatingState } from '#faculties/executive.engine/gating'
import { PromptFactory } from '#faculties/executive.engine/prompt.factory'
import { enact } from '#agency/execution.primitives'
import { INNATE_SCHEMAS } from '#agency/schemas/innate'
import { bodyKind, lowestReserve, restNeed } from '#cognition/felt.body'
import { resolveEnergy, refuseReading, energyParams } from '#stem/tracts/body.door'
import type { GenerativeModel } from '#cognition/generative.model'
import type { CognitiveBus, CognitiveEvent } from '#cognition/bus'
import type { ReadonlySimulationState, SimulationContext, StateCommands, Tick } from '#core/types'

// ── Helpers ──────────────────────────────────────────────────

type Params = Record<string, number>
type Entities = Array<[ string, { id: string, type: string, metadata: Record<string, unknown> } ]>

const SIMULATED: Params = { simulated: 1, collapse: 1, collapseMinGapSeconds: 0 }

function state( metrics: Record<string, number>, params?: Params, entities: Entities = [] ): ReadonlySimulationState {
  const config: Entities = params ? [ [ 'engine-config-energy', { id: 'engine-config-energy', type: 'engine.config', metadata: { params } } ] ] : []
  return { tick: 1, time: 0, metrics: new Map( Object.entries( metrics ) ), entities: new Map( [ ...config, ...entities ] ) } as unknown as ReadonlySimulationState
}

/** One tick of a second; what it set, the last write winning, as state applies them. */
async function tick( reg: EnergyRegulator, s: ReadonlySimulationState, ms = 1000 ){
  const r = await reg.react( ms as never, 1 as Tick, s, {} as SimulationContext )
  return { set: new Map( ( r.commands as StateCommands ).metrics ), events: ( r.events ?? [] ).map( e => e.type ) }
}

/** Runs `seconds` ticks, carrying what each set into the next; returns the energies seen and every event. */
async function run( reg: EnergyRegulator, metrics: Record<string, number>, params: Params | undefined, seconds: number ){
  const m = { ...metrics }
  const energies: number[] = []
  const events: string[] = []
  for( let i = 0; i < seconds; i++ ){
    const r = await tick( reg, state( m, params ) )
    for( const [ k, v ] of r.set ) m[ k ] = v
    energies.push( m['energy.level']! )
    events.push( ...r.events )
  }
  return { energies, events, metrics: m }
}

// ── The regulator, per body (E7) ─────────────────────────────

describe('energy is what the body has', () => {
  it('with nothing declared it holds at full, never drains and never collapses', async () => {
    const r = await run( new EnergyRegulator(), { 'energy.level': 40, 'attention.usage': 1, 'attention.effort': 1 }, { simulated: 0, collapse: 1, collapseMinGapSeconds: 0 }, 24 * 3600 )
    expect( Math.min( ...r.energies ) ).toBe( 100 )
    expect( r.events ).not.toContain('energy.system_collapse')
    expect( r.metrics['state.forced_rest'] ?? 0 ).toBe( 0 )
  })

  it('an engine run on its own has no body unless told', async () => {
    expect( ( await tick( new EnergyRegulator(), state( { 'energy.level': 50 } ) ) ).set.get('energy.level') ).toBe( 100 )
    expect( ( await tick( new EnergyRegulator( { simulated: true } ), state( { 'energy.level': 50 } ) ) ).set.get('energy.level') ).toBeLessThan( 50 )
  })

  it('a declared body\'s energy is 100 × its lowest reserve', async () => {
    const s = state( { 'energy.level': 100, 'body.battery': 0.42, 'body.headroom': 0.9 }, SIMULATED )
    expect( bodyKind( s ) ).toBe('declared')
    expect( lowestReserve( s ) ).toEqual( { name: 'battery', level: 0.42 } )
    expect( ( await tick( new EnergyRegulator(), s ) ).set.get('energy.level') ).toBeCloseTo( 42, 10 )
  })

  it('a declared body holds its level through a rest, and never collapses', async () => {
    const r = await run( new EnergyRegulator(), { 'body.battery': 0.005, 'state.resting': 1, 'state.rest_remaining': 600 }, { simulated: 0, collapse: 1, collapseMinGapSeconds: 0 }, 900 )
    expect( new Set( r.energies.map( e => e.toFixed( 6 ) ) ) ).toEqual( new Set( [ ( 0.5 ).toFixed( 6 ) ] ) )
    expect( r.events ).not.toContain('energy.system_collapse')
  })

  it('a forced rest left from a simulated body is let go when the body is not simulated', async () => {
    const r = await tick( new EnergyRegulator(), state( { 'energy.level': 5, 'state.forced_rest': 1, 'state.resting': 1 } ) )
    expect( r.set.get('state.forced_rest') ).toBe( 0 )
    expect( r.set.get('state.resting') ).toBe( 0 )
  })
})

// ── Rest is real (E1) ─────────────────────────────────────────

describe('a rest the Will chose', () => {
  it('refills a simulated body, sleep twice as fast as rest', async () => {
    const reg = new EnergyRegulator()
    const awake    = ( await tick( reg, state( { 'energy.level': 50 }, SIMULATED ), 10_000 ) ).set.get('energy.level')!
    const resting  = ( await tick( reg, state( { 'energy.level': 50, 'state.resting': 1 }, SIMULATED ), 10_000 ) ).set.get('energy.level')!
    const sleeping = ( await tick( reg, state( { 'energy.level': 50, 'state.sleeping': 1 }, SIMULATED ), 10_000 ) ).set.get('energy.level')!
    expect( awake ).toBeLessThan( 50 )
    expect( resting ).toBeCloseTo( 51.5, 10 )
    expect( sleeping ).toBeCloseTo( 53, 10 )
  })

  it('ends with its span, counted on the clock\'s delta', async () => {
    const r = await run( new EnergyRegulator(), { 'state.sleeping': 1, 'state.resting': 0, 'state.rest_remaining': 2.5 }, undefined, 2 )
    expect( r.metrics['state.rest_remaining'] ).toBeCloseTo( 0.5, 10 )
    expect( r.metrics['state.sleeping'] ).toBe( 1 )
    const end = await run( new EnergyRegulator(), r.metrics, undefined, 1 )
    expect( end.metrics['state.rest_remaining'] ).toBe( 0 )
    expect( end.metrics['state.sleeping'] ).toBe( 0 )
  })

  it('ending does not end a forced rest, which is the body\'s', async () => {
    const r = await tick( new EnergyRegulator(), state( { 'energy.level': 5, 'state.forced_rest': 1, 'state.resting': 1, 'state.rest_remaining': 1 }, SIMULATED ) )
    expect( r.set.get('state.rest_remaining') ).toBe( 0 )
    expect( r.set.get('state.resting') ).toBe( 1 )
  })
})

describe('the rest act', () => {
  const rest = INNATE_SCHEMAS.find( s => s.id === 'rest')!
  const act  = ( over: Partial<Parameters<typeof enact>[0]> = {} ) =>
    enact( { schema: rest, parameters: {}, energy: 10, stress: 0, ...over } )

  it('rests for as long as the body asks, the whole default at critical', () => {
    expect( act( { restNeed: 1 } ).metricDeltas ).toEqual( [ [ 'state.resting', 1 ], [ 'state.rest_remaining', 600 ] ] )
    expect( act( { restNeed: 0.5 } ).metricDeltas ).toEqual( [ [ 'state.resting', 1 ], [ 'state.rest_remaining', 300 ] ] )
  })

  it('a reflex with no need stands nothing down', () => {
    expect( act( { restNeed: 0 } ).metricDeltas ).toBeUndefined()
    expect( act().metricDeltas ).toBeUndefined()
  })

  it('carries out the sleep drive\'s goal as sleep', () => {
    expect( act( { sleepGoal: true, restNeed: 0 } ).metricDeltas ).toEqual( [ [ 'state.sleeping', 1 ], [ 'state.rest_remaining', 900 ] ] )
  })

  it('takes the span it names, up to a night', () => {
    expect( act( { parameters: { seconds: 120 }, restNeed: 0 } ).metricDeltas ).toEqual( [ [ 'state.resting', 1 ], [ 'state.rest_remaining', 120 ] ] )
    expect( act( { parameters: { seconds: 1e9 } } ).metricDeltas![1] ).toEqual( [ 'state.rest_remaining', 8 * 3600 ] )
  })

  it('the need runs from the low level to the critical, as seeded', () => {
    expect( restNeed( state( { 'energy.level': 30 } ) ) ).toBe( 0 )
    expect( restNeed( state( { 'energy.level': 20 } ) ) ).toBe( 0.5 )
    expect( restNeed( state( { 'energy.level': 5 } ) ) ).toBe( 1 )
    expect( restNeed( state( { 'energy.level': 40 }, { lowEnergyThreshold: 50, criticalEnergyThreshold: 30 } ) ) ).toBe( 0.5 )
  })
})

// ── The host bounds collapse (E3) ────────────────────────────

describe('collapse, a simulated body\'s policy', () => {
  const exhausting = { 'energy.level': 12, 'attention.usage': 1, 'attention.effort': 1 }

  it('by default collapses at 1 into forced rest', async () => {
    const r = await run( new EnergyRegulator(), exhausting, SIMULATED, 2000 )
    expect( r.events ).toContain('energy.system_collapse')
  })

  it('off: energy floors at critical, and forced rest is never set', async () => {
    const r = await run( new EnergyRegulator(), exhausting, { ...SIMULATED, collapse: 0 }, 4000 )
    expect( Math.min( ...r.energies ) ).toBeCloseTo( 10, 10 )
    expect( r.events ).not.toContain('energy.system_collapse')
    expect( r.metrics['state.forced_rest'] ?? 0 ).toBe( 0 )
  })

  it('bounded: a second collapse inside the gap is not entered, and one after it is', async () => {
    const bounded = { ...SIMULATED, collapseMinGapSeconds: 3600 }
    const reg = new EnergyRegulator()
    const first = await run( reg, exhausting, bounded, 1000 )
    expect( first.events.filter( e => e === 'energy.system_collapse') ).toHaveLength( 1 )
    expect( first.metrics['energy.since_collapse'] ).toBeGreaterThan( 0 )

    // Woken at 15 and spent again, all inside the hour.
    const inside = await run( reg, { ...first.metrics, ...exhausting }, bounded, 2000 )
    expect( inside.events ).not.toContain('energy.system_collapse')
    expect( Math.min( ...inside.energies ) ).toBeCloseTo( 10, 10 )

    const after = await run( reg, { ...inside.metrics, 'energy.since_collapse': 3600 }, bounded, 2000 )
    expect( after.events ).toContain('energy.system_collapse')
  })
})

// ── Crossing into critical ignites once (E5) ─────────────────

describe('critical, said once', () => {
  it('a crossing publishes once, by salience; staying low publishes nothing more', async () => {
    const said: CognitiveEvent[] = []
    const reg = new EnergyRegulator()
    reg.attachBus( { publish: ( e: CognitiveEvent ) => { said.push( e ) } } as unknown as CognitiveBus )
    const r = await run( reg, { 'body.battery': 0.08 }, undefined, 600 )
    expect( r.events.filter( e => e === 'energy.critical') ).toHaveLength( 1 )
    const critical = said.filter( e => e.type === 'energy.level.critical')
    expect( critical ).toHaveLength( 1 )
    expect( critical[0]!.salience ).toBeGreaterThanOrEqual( 0.8 )
  })
})

// ── The gate (E2, E5) ────────────────────────────────────────

describe('the gate', () => {
  const model = { observe: () => ( { gated: true } ) } as unknown as GenerativeModel
  const gs = ( over: Partial<GatingState> = {} ): GatingState => ( {
    executiveInterval: 15, cooldownTicks: 5, lastExecutiveTick: 0, salienceBuffer: [], goallessTickCount: 0, lowValenceTickCount: 0, ...over,
  } )
  const goal: Entities = [ [ 'g', { id: 'g', type: 'goal', metadata: { status: 'active' } } ] ]
  const gate = ( metrics: Record<string, number>, entities: Entities = [], hasPendingEscalation = false ) =>
    evaluateGating( state( metrics, undefined, [ ...goal, ...entities ] ), 8 as Tick, { generativeModel: model, hasPendingWork: false, hasPendingEscalation }, gs() )

  const forced = { 'energy.level': 3, 'state.forced_rest': 1, 'state.resting': 1 }

  it('forced rest holds the master with nothing waiting', () => {
    expect( gate( forced ) ).toMatchObject( { shouldActivate: false, reason: 'forced_rest' } )
  })

  it('forced rest yields to a pending instruction (E2)', () => {
    const instruction: Entities = [ [ 'p', { id: 'p', type: 'percept', metadata: { salience: 0.9 } } ] ]
    expect( gate( forced, instruction ) ).toMatchObject( { shouldActivate: true, reason: 'awakened_from_forced_rest' } )
  })

  it('forced rest yields to a message addressed to the Will (E2)', () => {
    const spoken: Entities = [ [ 's', { id: 's', type: 'percept.social', metadata: { directedAtSelf: true, salience: 0.3 } } ] ]
    expect( gate( forced, spoken ) ).toMatchObject( { shouldActivate: true, reason: 'awakened_from_forced_rest' } )
    const overheard: Entities = [ [ 's', { id: 's', type: 'percept.social', metadata: { directedAtSelf: false, salience: 0.3 } } ] ]
    expect( gate( forced, overheard ).shouldActivate ).toBe( false )
  })

  it('forced rest yields to what a facet handed up to the seat (E2)', () => {
    expect( gate( forced, [], true ) ).toMatchObject( { shouldActivate: true, reason: 'awakened_from_forced_rest' } )
  })

  it('a chosen rest yields to a message addressed to the Will too', () => {
    const spoken: Entities = [ [ 's', { id: 's', type: 'percept.social', metadata: { directedAtSelf: true, salience: 0.3 } } ] ]
    expect( gate( { 'state.resting': 1 } ) ).toMatchObject( { shouldActivate: false, reason: 'resting' } )
    expect( gate( { 'state.resting': 1 }, spoken ) ).toMatchObject( { shouldActivate: true, reason: 'awakened_from_rest' } )
  })

  it('low energy bypasses nothing: critical decides as healthy does (E5)', () => {
    expect( gate( { 'energy.level': 5 } ) ).toEqual( gate( { 'energy.level': 80 } ) )
    expect( gate( { 'energy.level': 5 } ).shouldActivate ).toBe( false )
  })
})

// ── The prompt says only what is true (E4) ───────────────────

describe('energy in the prompt', () => {
  const energyOf = ( s: ReadonlySimulationState ): string =>
    ( PromptFactory as unknown as { _buildEnergy( s: ReadonlySimulationState, e: number ): string } )._buildEnergy( s, s.metrics.get('energy.level') ?? 100 )

  it('a declared body names the reserve that sets it, and what restores it', () => {
    const text = energyOf( state( { 'energy.level': 42, 'body.battery': 0.42, 'body.headroom': 0.9 } ) )
    expect( text ).toContain('set by my battery at 42%')
    expect( text ).toContain('Resting does not restore it')
  })

  it('a simulated body, low, says rest restores it', () => {
    expect( energyOf( state( { 'energy.level': 20 }, SIMULATED ) ) ).toContain('Resting restores it')
    expect( energyOf( state( { 'energy.level': 80 }, SIMULATED ) ) ).toBe('')
  })

  it('no body, nothing to say', () => {
    expect( energyOf( state( { 'energy.level': 100 } ) ) ).toBe('')
  })

  it('no act carries a cost figure', () => {
    for( const s of [ state( { 'energy.level': 5 }, SIMULATED ), state( { 'energy.level': 25 }, SIMULATED ), state( { 'energy.level': 5, 'body.battery': 0.05 } ) ] )
      expect( energyOf( s ) ).not.toMatch( /cost|\d\.\d|\| *(rest|sleep|learn)/i )
  })
})

// ── The door's checks (E7) ───────────────────────────────────

describe('what a host may declare and read', () => {
  it('refuses a body it could only feel wrongly', () => {
    expect( () => resolveEnergy( { body: { reserves: {} } } ) ).toThrow( /at least one/ )
    expect( () => resolveEnergy( { body: { reserves: { 'bat.tery': 1 } } } ) ).toThrow( /not a reserve name/ )
    expect( () => resolveEnergy( { body: { reserves: { battery: 1.5 } } } ) ).toThrow( /0 to 1/ )
    expect( () => resolveEnergy( { body: { reserves: { battery: 1 } }, collapse: true } ) ).toThrow( /simulated body only/ )
    expect( () => resolveEnergy( { collapse: { minGapSeconds: 60 } } ) ).toThrow( /simulated body only/ )
    expect( () => resolveEnergy( { body: 'simulated', collapse: { minGapSeconds: 0 } } ) ).toThrow( /minGapSeconds/ )
    expect( () => resolveEnergy( { collapse: false } ) ).not.toThrow()
    expect( () => resolveEnergy( { body: 'simulated', collapse: { minGapSeconds: 600 } } ) ).not.toThrow()
  })

  it('a reading may name only a declared reserve, at a level from 0 to 1', () => {
    const energy = { body: { reserves: { battery: 1 } } }
    expect( refuseReading( energy, { battery: 0.3 } ) ).toBeNull()
    expect( refuseReading( energy, { headroom: 0.3 } ) ).toMatch( /not a reserve/ )
    expect( refuseReading( energy, { battery: -0.1 } ) ).toMatch( /0 to 1/ )
    expect( refuseReading( energy, { battery: Number.NaN } ) ).toMatch( /0 to 1/ )
    expect( refuseReading( { body: 'simulated' }, { battery: 0.3 } ) ).toMatch( /not a reserve/ )
    expect( refuseReading( undefined, { battery: 0.3 } ) ).toMatch( /not a reserve/ )
  })

  it('seeds the body\'s kind and its collapse policy', () => {
    expect( energyParams( undefined ) ).toEqual( { simulated: 0, collapse: 1, collapseMinGapSeconds: 0 } )
    expect( energyParams( { body: 'simulated', collapse: false } ) ).toEqual( { simulated: 1, collapse: 0, collapseMinGapSeconds: 0 } )
    expect( energyParams( { body: 'simulated', collapse: { minGapSeconds: 600 } } ) ).toEqual( { simulated: 1, collapse: 1, collapseMinGapSeconds: 600 } )
  })
})
