// ─────────────────────────────────────────────────────────────
// tests/integration/energy.body.test.ts
// ─────────────────────────────────────────────────────────────
//
// Energy is what the body has, in a whole Will (__ENERGY_FOR_ENTERPRISE.md,
// "Proposals, as decided"): a declared body's reading comes through the stem's
// door, applied at the next tick and chained, and a replay holds it (E7); a
// host's ack may move only a reserve the Will declared, by either path (E8); a
// simulated Will lives a day without collapsing (E1); held awake, a Will low on
// its reserve thinks no more than a full one (E5); the felt budget leaves energy
// where it was (E6); and the prompt names the reserve that sets it (E4).

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { WillStem } from '#stem/index'
import type { WillConfig } from '#stem/mind'
import { setLogger, resetLogger } from '#core/logger'
import type { ChainEntry } from '#core/record.chain'
import { replayChain } from '#stem/replay.chain'
import { LoopbackTransport } from '#stem/tracts/transport/loopback.transport'
import { wholeMind, section } from '../unit/helpers/whole.mind'

const warned: string[] = []
beforeAll( () => { process.env.WILL_SEMANTIC_RECALL = 'false' } )
// Before each: a replay sets its own logger and puts the console's back.
beforeEach( () => { setLogger( { debug: () => {}, info: () => {}, warn: ( m: string ) => { warned.push( String( m ) ) }, error: () => {} } ) } )
afterAll( () => { resetLogger(); delete process.env.WILL_SEMANTIC_RECALL } )

type Rec = Record<string, any>   // eslint-disable-line @typescript-eslint/no-explicit-any

const BATTERY = { body: { reserves: { battery: 0.6 } } } satisfies WillConfig['energy']

async function bodiedWill( id: string, extra: Partial<WillConfig> = {} ){
  const entries: ChainEntry[] = []
  const stem = new WillStem()
  await stem.createWill( {
    id, name: 'Bodied', profile: null,
    identity: { prompt: 'I am a mind that lives in a machine.', values: [], traits: {}, style: 'plain' },
    anatomy: 'mind', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 10,
    randomSeed: 7, testMode: true, stopTimeoutMs: 300, executiveInterval: 5,
    allowedGenericEffectors: [ 'listen', 'talk', 'text' ],
    clock: { fixedDeltaMs: 1000, startTime: 0, startTick: 500 },
    anchoring: { every: 1_000, record: e => { entries.push( e ) }, anchor: () => {} },
    ...extra,
  }, false, { manual: true } )
  const instance = ( stem as never as { _wills: Map<string, Rec> } )._wills.get( id )!
  const settle = async () => { for( let i = 0; i < 8; i++ ) await new Promise<void>( r => setImmediate( r ) ) }
  const ticks  = async ( n: number ) => { for( let i = 0; i < n; i++ ){ await stem.runTick( id ); await settle() } }
  const bodyIn = () => entries.filter( e => e.stream === 'inbound' ).map( e => ( e.record as Rec ).envelope ).filter( e => e.channel === 'body' )
  const metric = ( k: string ) => instance.simulation.stateManager.getMetric( k ) as number | undefined
  const intent = ( iid: string ) => instance.simulation.stateManager.setEntity( { id: iid, type: 'agency.intent', createdAt: 0, updatedAt: 0, metadata: {} } )
  return { stem, instance, entries, ticks, settle, bodyIn, metric, intent }
}

// ── The body door (E7) ──────────────────────────────────────

describe('the body door', () => {
  it('the launch reading and each report come through the door, applied at the next tick and chained', async () => {
    const w = await bodiedWill('body-door', { energy: BATTERY })
    await w.ticks( 2 )
    expect( w.bodyIn() ).toMatchObject( [ { channel: 'body', reserves: { battery: 0.6 } } ] )
    expect( w.metric('body.battery') ).toBe( 0.6 )
    expect( w.metric('energy.level') ).toBeCloseTo( 60 )

    w.stem.reportBody('body-door', { battery: 0.25 })
    expect( w.metric('body.battery') ).toBe( 0.6 )      // waits for its tick
    await w.ticks( 1 )
    expect( w.bodyIn().map( e => e.reserves.battery ) ).toEqual( [ 0.6, 0.25 ] )
    expect( w.metric('body.battery') ).toBe( 0.25 )
    expect( w.metric('energy.level') ).toBeCloseTo( 25 )
    await w.stem.archiveWill('body-door')
  })

  it('refuses a reading of a reserve it did not declare, or out of range, at the host', async () => {
    const w = await bodiedWill('body-refuse', { energy: BATTERY })
    await w.ticks( 1 )
    expect( () => w.stem.reportBody('body-refuse', { fuel: 0.5 }) ).toThrow( /reportBody: .*fuel/ )
    expect( () => w.stem.reportBody('body-refuse', { battery: 1.5 }) ).toThrow( /reportBody/ )
    await w.stem.archiveWill('body-refuse')
  })

  it('refuses a body it could only feel wrongly, before a mind is assembled', async () => {
    await expect( new WillStem().createWill( { id: 'body-bad', energy: { body: { reserves: {} } } } as WillConfig ) ).rejects.toThrow( /reserve/ )
    await expect( new WillStem().createWill( { id: 'body-bad2', energy: { body: { reserves: { battery: 0.5 } }, collapse: true } } as never as WillConfig ) ).rejects.toThrow( /collapse/ )
  })

  it('a reading put round the door is refused there too, and changes nothing', async () => {
    const w = await bodiedWill('body-round', { energy: BATTERY })
    await w.ticks( 1 )
    const hostInput = ( w.stem as never as { _hostInput( i: unknown, e: Rec ): Promise<void> } )._hostInput.bind( w.stem )
    await hostInput( w.instance, { channel: 'body', correlationId: 'x-1', reserves: { fuel: 0.1 } } )
    await hostInput( w.instance, { channel: 'body', correlationId: 'x-2', reserves: { battery: -1 } } )
    await w.ticks( 1 )
    expect( w.metric('body.fuel') ).toBeUndefined()
    expect( w.metric('body.battery') ).toBe( 0.6 )
    await w.stem.archiveWill('body-round')
  })

  it('a replay feels the same body and holds the same state', async () => {
    const w = await bodiedWill('body-replay', { energy: BATTERY })
    await w.ticks( 4 )
    w.stem.reportBody('body-replay', { battery: 0.3 });  await w.ticks( 6 )
    w.stem.reportBody('body-replay', { battery: 0.05 }); await w.ticks( 6 )
    await w.stem.archiveWill('body-replay')
    const report = await replayChain( w.entries )
    expect( report.divergence ).toBeUndefined()
    expect( report.reproduced ).toBe( true )
  })

  it('with nothing declared, nothing is sent and energy holds at full', async () => {
    const w = await bodiedWill('body-none')
    await w.ticks( 30 )
    expect( w.bodyIn() ).toEqual( [] )
    expect( w.metric('energy.level') ).toBe( 100 )
    expect( w.metric('state.forced_rest') ?? 0 ).toBe( 0 )
    await w.stem.archiveWill('body-none')
  })
})

// ── What an ack may move (E8) ───────────────────────────────

describe('a host\'s ack', () => {
  it('moves a declared reserve and nothing of the mind\'s own', async () => {
    const w = await bodiedWill('body-ack', { energy: BATTERY })
    await w.ticks( 2 )
    const before = { energy: w.metric('energy.level'), forced: w.metric('state.forced_rest') }
    w.intent('agency-intent-ack')
    w.stem.confirmEffectorExecution('body-ack', 'agency-intent-ack', {
      success: true, description: 'done', metrics: { 'energy.level': 100, 'state.forced_rest': 1, 'body.battery': 1, battery: 0.9 },
    } )
    await w.ticks( 1 )
    expect( w.metric('body.battery') ).toBe( 0.9 )
    expect( w.metric('energy.level') ).toBeCloseTo( 90 )      // the regulator's, from the reserve
    expect( w.metric('state.forced_rest') ).toBe( before.forced )
    expect( warned.some( m => m.includes('"energy.level"') && m.includes('refused') ) ).toBe( true )

    w.intent('agency-intent-ack2')
    w.stem.confirmEffectorExecution('body-ack', 'agency-intent-ack2', { success: true, description: 'done', metrics: { battery: 7 } } )
    await w.ticks( 1 )
    expect( w.metric('body.battery') ).toBe( 0.9 )
    await w.stem.archiveWill('body-ack')
  })

  it('by the transport\'s path too: a peer\'s result-ack is held to the same rule', async () => {
    const transport = new LoopbackTransport()
    transport.setAckPolicy( () => ( { acked: true, via: 'callback', payload: { success: true, description: 'done', metrics: { 'energy.level': 3, 'budget.band': 3, battery: 0.4 } } } ) )
    const w = await bodiedWill('body-peer', { energy: BATTERY, transport } )
    await w.ticks( 2 )
    w.intent('agency-intent-peer')
    const ctrl = ( w.stem as never as { _transport: { emitInvocations( i: unknown, v: unknown[] ): void } } )._transport
    ctrl.emitInvocations( w.instance, [ { id: 'agency-intent-peer', intentId: 'agency-intent-peer', effectorName: 'move', parameters: {}, reasoning: '', tick: 0, timestamp: 0 } ] )
    await w.settle()
    await w.ticks( 1 )
    expect( w.metric('body.battery') ).toBe( 0.4 )
    expect( w.metric('energy.level') ).toBeCloseTo( 40 )
    expect( w.metric('budget.band') ).toBeUndefined()
    await w.stem.archiveWill('body-peer')
  })
})

// ── A day, and a low reserve (E1, E5, E6, E4) ───────────────

/** A whole mind stepped one second at a time; `each` runs after every step. */
async function live( w: ReturnType<typeof wholeMind>, seconds: number, each: () => void = () => {} ){
  for( let s = 0; s < seconds; s++ ){ await w.simulation.step( 1 ); each() }
}

describe('a whole mind', () => {
  it('a simulated body lives a day without collapsing, mostly well, and sleeps', async () => {
    const w = wholeMind('energy-day', () => ( {} ), [], { executiveInterval: 60, energy: { body: 'simulated' } } )
    const sm = w.simulation.stateManager
    let well = 0, slept = 0, forced = 0
    await live( w, 24 * 3600, () => {
      if( ( sm.getMetric('energy.level') ?? 100 ) >= 15 ) well++
      if( ( sm.getMetric('state.sleeping') ?? 0 ) > 0 ) slept++
      if( ( sm.getMetric('state.forced_rest') ?? 0 ) > 0 ) forced++
    } )
    expect( forced ).toBe( 0 )
    expect( well / ( 24 * 3600 ) ).toBeGreaterThan( 0.95 )
    expect( slept ).toBeGreaterThan( 3600 )
  }, 600_000 )

  it('a declared body holds its level through a rest: only what restores the reserve restores it', async () => {
    const w = wholeMind('energy-held', () => ( {} ), [], { executiveInterval: 60, energy: { body: { reserves: { battery: 0.2 } } } } )
    const sm = w.simulation.stateManager
    sm.setMetric('body.battery', 0.2 )
    let rested = 0
    await live( w, 1800, () => { if( ( sm.getMetric('state.resting') ?? 0 ) > 0 ) rested++ } )
    expect( rested ).toBeGreaterThan( 0 )
    expect( sm.getMetric('energy.level') ).toBeCloseTo( 20 )
  }, 120_000 )

  it('a full body is not stood down by a reflex: rest lasts as long as the body asks', async () => {
    const w = wholeMind('energy-full', () => ( {} ), [], { executiveInterval: 60, energy: { body: { reserves: { battery: 0.8 } } } } )
    const sm = w.simulation.stateManager
    sm.setMetric('body.battery', 0.8 )
    let rested = 0
    await live( w, 1800, () => { if( ( sm.getMetric('state.resting') ?? 0 ) > 0 ) rested++ } )
    expect( rested ).toBe( 0 )
    expect( w.seen.length ).toBeGreaterThan( 0 )
  }, 120_000 )

  it('a forced rest yields to what a facet handed up to the seat (E2)', async () => {
    const run = async ( handed: boolean ) => {
      const w = wholeMind(`energy-handed-${ handed }`, () => ( {} ), [], { executiveInterval: 60, energy: { body: 'simulated' } } )
      const sm = w.simulation.stateManager
      const faint = () => sm.applyCommands( { metrics: [ [ 'energy.level', 2 ], [ 'state.forced_rest', 1 ], [ 'state.resting', 1 ] ] } )
      faint(); await live( w, 5, faint )
      const before = w.seen.length
      if( handed )
        w.cognition.executiveEngine.onCognitiveEvent( { type: 'executive.facet.handoff', version: 1, sourceEngine: 'audition-engine', salience: 0.9,
          payload: { subjectEntityId: 'ada', threadId: 'ada', body: { kind: 'escalation', reasoning: 'they need the report today' } } } as never )
      await live( w, 30, faint )
      return w.seen.length - before
    }
    expect( await run( false ) ).toBe( 0 )
    expect( await run( true ) ).toBeGreaterThan( 0 )
  }, 60_000 )

  it('held awake, a Will low on its reserve thinks no more than a full one: low energy bypasses nothing', async () => {
    const run = async ( level: number ) => {
      const w = wholeMind(`energy-awake-${ level }`, () => ( {} ), [], { executiveInterval: 60, energy: { body: { reserves: { battery: level } } } } )
      const sm = w.simulation.stateManager
      const hold = () => sm.applyCommands( { metrics: [ [ 'body.battery', level ], [ 'state.resting', 0 ], [ 'state.rest_remaining', 0 ] ] } )
      hold()
      await live( w, 3600, hold )
      return w.seen.length
    }
    const full = await run( 0.8 ), low = await run( 0.1 )
    expect( full ).toBeGreaterThan( 0 )
    expect( low ).toBeLessThanOrEqual( full )
  }, 300_000 )

  it('a budget band leaves energy where it was', async () => {
    const w = wholeMind('energy-budget', () => ( {} ), [], { executiveInterval: 5, energy: { body: { reserves: { battery: 0.7 } } } } )
    const sm = w.simulation.stateManager
    sm.setMetric('body.battery', 0.7 )
    await live( w, 5 )
    sm.applyCommands( { metrics: [ [ 'budget.band', 3 ], [ 'budget.interval_factor', 2 ] ] } )
    await live( w, 30, () => sm.setMetric('body.battery', 0.7 ) )
    expect( sm.getMetric('energy.level') ).toBeCloseTo( 70 )
  }, 60_000 )

  it('the executive is told its energy, the reserve that sets it and what restores it, and no cost', async () => {
    const w = wholeMind('energy-prompt', () => ( {} ), [], { executiveInterval: 2, energy: { body: { reserves: { battery: 0.12 } } } } )
    const sm = w.simulation.stateManager
    await live( w, 20, () => sm.applyCommands( { metrics: [ [ 'body.battery', 0.12 ], [ 'state.resting', 0 ], [ 'state.rest_remaining', 0 ] ] } ) )
    const energy = section( w.executive(), 'Energy' )
    expect( energy ).toMatch( /My energy is 12\/100, low, set by my battery at 12%/ )
    expect( energy ).toMatch( /comes back when it is restored to me/ )
    expect( w.executive() ).not.toMatch( /Energy Budget|cost/i )
  }, 60_000 )
})
