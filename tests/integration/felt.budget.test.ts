// ─────────────────────────────────────────────────────────────
// tests/integration/felt.budget.test.ts
// ─────────────────────────────────────────────────────────────
//
// The felt budget in a whole Will (model-gateway §7.5, "Its checks" for the
// engine): the stem meters each priced call and says the band through its door,
// at the next tick, chained there; with no budget nothing changes; a spent Will
// makes no call, master or facet, and its senses still tick; a replay with
// another price table holds the same state; the prompt and the state hold no
// dollar.
//
// A test-mode model is never priced (its completions are not counted), so a
// priced call is made the way a provider's is counted: through the Will's own
// token tracker, whose records the stem meters.

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { WillStem } from '#stem/index'
import type { WillConfig } from '#stem/mind'
import { setLogger, resetLogger } from '#core/logger'
import type { ChainEntry } from '#core/record.chain'
import { replayChain } from '#stem/replay.chain'
import { matchConversationFocus } from '#llm/wire.contracts'
import { BudgetMeter } from '#stem/tracts/budget.meter'
import type { RecordUsageInput } from '#cognition/utilities/token.tracker'

beforeAll( () => {
  process.env.WILL_SEMANTIC_RECALL = 'false'
  setLogger( { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } )
})
afterAll( () => { resetLogger(); delete process.env.WILL_SEMANTIC_RECALL } )
afterEach( () => { vi.restoreAllMocks() } )

/**
 * The stem's wall clock, set by hand. A spy on `Date.now` rather than fake
 * timers: CI runs these under Bun, whose `vi` has no `setSystemTime`.
 */
function wallClockAt( iso: string ): ( iso: string ) => void {
  let now = Date.parse( iso )
  vi.spyOn( Date, 'now').mockImplementation( () => now )
  return next => { now = Date.parse( next ) }
}

type Rec = Record<string, any>   // eslint-disable-line @typescript-eslint/no-explicit-any

/** $1 per million tokens, in and out, for the test-mode model: a token is a micro-dollar. */
const PRICED = { providers: { anthropic: { prices: { mock: { input: 1, output: 1 } } } } } as WillConfig['llm']

async function meteredWill( id: string, extra: Partial<WillConfig> = {} ){
  const entries: ChainEntry[] = []
  const events:  Rec[] = []
  const stem = new WillStem()
  await stem.createWill( {
    id, name: 'Metered', profile: null,
    identity: { prompt: 'I am a mind that keeps to its means.', values: [], traits: {}, style: 'plain' },
    anatomy: 'mind', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 10,
    randomSeed: 5, testMode: true, stopTimeoutMs: 300, executiveInterval: 5, llm: PRICED,
    allowedGenericEffectors: [ 'listen', 'talk', 'text' ],
    clock: { fixedDeltaMs: 1000, startTime: 0, startTick: 500 },
    anchoring: { every: 1_000, record: e => { entries.push( e ) }, anchor: () => {} },
    ...extra,
  }, false, { manual: true } )
  stem.addSimulationEventListener( id, e => { if( e.type.startsWith('budget.') ) events.push( { type: e.type, ...( e.payload as Rec ) } ) } )
  const instance = ( stem as never as { _wills: Map<string, Rec> } )._wills.get( id )!
  const settle = async () => { for( let i = 0; i < 8; i++ ) await new Promise<void>( r => setImmediate( r ) ) }
  const ticks  = async ( n: number ) => { for( let i = 0; i < n; i++ ){ await stem.runTick( id ); await settle() } }
  const stream = ( s: string ): Rec[] => entries.filter( e => e.stream === s ).map( e => ( { tick: e.tick, ...( e.record as Rec ) } ) )
  const budgetIn = () => stream('inbound').filter( r => r.envelope.channel === 'budget').map( r => r.envelope )
  const calls = () => stream('completions')
  const facetCalls = () => calls().filter( c => matchConversationFocus( c.userMessage ) )
  const metric = ( k: string ) => instance.simulation.stateManager.getMetric( k ) as number | undefined
  /** A call a provider priced, `micro` micro-dollars, counted the way a live one is. */
  const priced = ( micro: number ) => instance.cognition.tokenTracker.recordUsage( {
    model: 'mock', provider: 'anthropic', promptTokens: micro, completionTokens: 0, totalTokens: micro,
    category: 'executive', attribute: 'master', process: 'decision', function: '-', tick: 1, latencyMs: 0,
  } satisfies RecordUsageInput )
  const say = ( content: string ) => stem.senseText( id, { kind: 'text', entityId: 'ada', threadId: 'ada', content, provenance: 'exafferent' } )
  return { stem, instance, entries, events, ticks, settle, budgetIn, calls, facetCalls, metric, priced, say }
}

// ── The meter and the door (F2, F8) ─────────────────────────

describe('the stem meters, the mind feels', () => {
  it('a priced call is metered; the band goes through the door, applied and chained at the next tick, and said on the bus', async () => {
    const w = await meteredWill('budget-door', { budget: { usdPerDay: 1 } })
    await w.ticks( 2 )
    expect( w.budgetIn() ).toEqual( [] )

    w.priced( 850_000 )                                // 85% of the day
    expect( w.budgetIn() ).toEqual( [] )               // waits for its tick
    expect( w.metric('budget.band') ).toBeUndefined()
    await w.ticks( 1 )
    expect( w.budgetIn() ).toMatchObject( [ { channel: 'budget', band: 1, deliberateRise: 0.15, intervalFactor: 1 } ] )
    expect( w.metric('budget.band') ).toBe( 1 )
    expect( w.metric('budget.deliberate_rise') ).toBe( 0.15 )
    expect( w.metric('budget.interval_factor') ).toBe( 1 )

    w.priced( 100_000 ); await w.ticks( 1 )            // 95%
    w.priced( 10_000 );  await w.ticks( 1 )            // still band 2: not said again
    w.priced( 50_000 );  await w.ticks( 1 )            // 100%
    w.priced( 50_000 );  await w.ticks( 1 )            // over: still spent
    expect( w.budgetIn().map( e => e.band ) ).toEqual( [ 1, 2, 3 ] )
    expect( w.metric('budget.band') ).toBe( 3 )
    expect( w.events ).toEqual( [
      { type: 'budget.low',   band: 1, from: 0 },
      { type: 'budget.low',   band: 2, from: 1 },
      { type: 'budget.spent', band: 3, from: 2 },
    ] )
    await w.stem.archiveWill('budget-door')
  })

  it('turns at 00:00 UTC on the tick: the Will is restored and said so', async () => {
    const setClock = wallClockAt('2026-12-16T23:59:58Z')
    const w = await meteredWill('budget-midnight', { budget: { usdPerDay: 1, spentUsd: 1 } })
    await w.ticks( 2 )
    expect( w.metric('budget.band') ).toBe( 3 )
    setClock('2026-12-17T00:00:00Z')
    await w.ticks( 1 )
    expect( w.budgetIn().map( e => e.band ) ).toEqual( [ 3, 0 ] )
    expect( w.metric('budget.band') ).toBe( 0 )
    expect( w.events.map( e => e.type ) ).toEqual( [ 'budget.spent', 'budget.restored' ] )
    await w.stem.archiveWill('budget-midnight')
  })

  it('refuses a budget it could only feel wrongly, before a mind is assembled', async () => {
    await expect( new WillStem().createWill( { id: 'budget-bad', budget: { usdPerDay: 0 } } as WillConfig ) ).rejects.toThrow( /usdPerDay/ )
  })
})

// ── With no budget, nothing changes (F1) ────────────────────

describe('with no budget', () => {
  it('nothing is metered or sent, and the mind thinks and speaks exactly as with a day well within its means', async () => {
    const run = async ( budget?: WillConfig['budget'] ) => {
      const w = await meteredWill('budget-none', budget ? { budget } : {} )
      await w.ticks( 3 )
      w.priced( 400_000 )
      void w.say('hello, how are you today?')
      await w.ticks( 25 )
      await w.stem.archiveWill('budget-none')
      return w
    }
    const none = await run()
    expect( none.instance.budget ).toBeNull()
    expect( none.budgetIn() ).toEqual( [] )
    expect( [ ...none.instance.simulation.stateManager.snapshot().metrics.keys() ].filter( k => k.startsWith('budget.') ) ).toEqual( [] )
    expect( none.calls().length ).toBeGreaterThan( 3 )
    expect( none.facetCalls().length ).toBeGreaterThan( 0 )

    const within = await run( { usdPerDay: 1 } )        // 40% spent: band 0
    expect( within.budgetIn() ).toEqual( [] )
    const prompts = ( w: typeof none ) => w.calls().map( c => [ c.tick, c.systemPrompt, c.userMessage ] )
    expect( prompts( within ) ).toEqual( prompts( none ) )
  })
})

// ── A spent Will makes no call (F6) ─────────────────────────

describe('a spent Will', () => {
  it('makes no call, master or facet, opens no thread of attention, and its senses still tick', async () => {
    const w = await meteredWill('budget-spent', { budget: { usdPerDay: 1, spentUsd: 1 } })
    await w.ticks( 3 )
    void w.say('are you there? I have a question for you.')
    await w.ticks( 30 )

    expect( w.calls() ).toEqual( [] )
    expect( w.instance.cognition.auditionEngine._facets.size ).toBe( 0 )
    // What was said was perceived, and kept in the thread for when it can answer.
    expect( w.instance.cognition.auditionEngine._digests.getDigest('ada') ).toContain('I have a question for you')
    expect( [ ...w.instance.simulation.stateManager.getAllEntities() ].filter( ( e: Rec ) => JSON.stringify( e ).includes('"ada"') ).length ).toBeGreaterThan( 0 )
    // Regulation and the senses went on, and it felt how spent it is.
    expect( w.metric('energy.level') ).toBeDefined()
    const felt = [ ...w.instance.simulation.stateManager.getEntitiesByType('interoception') ].at( -1 ) as Rec
    expect( felt.metadata.signals ).toContainEqual( expect.objectContaining( { metric: 'budget.band', interpretation: 'spent' } ) )
    expect( w.instance.tickCount ).toBe( 33 )
    await w.stem.archiveWill('budget-spent')
  })

  it('an open conversation stops answering once spent, and does not answer it the next day', async () => {
    const setClock = wallClockAt('2026-12-16T20:00:00Z')
    const w = await meteredWill('budget-facet', { budget: { usdPerDay: 1 } })
    await w.ticks( 2 )
    void w.say('hello there, first question.')
    await w.ticks( 10 )
    expect( w.facetCalls().length ).toBeGreaterThan( 0 )   // the thread is open and answered
    expect( w.instance.cognition.auditionEngine._facets.size ).toBe( 1 )

    w.priced( 1_000_000 )
    await w.ticks( 1 )
    const spentAt = w.calls().length
    void w.say('and a second question, while you are spent.')
    await w.ticks( 25 )
    expect( w.calls().length ).toBe( spentAt )         // neither the facet nor the master

    setClock('2026-12-17T00:00:01Z')
    await w.ticks( 10 )
    expect( w.metric('budget.band') ).toBe( 0 )
    expect( w.calls().length ).toBeGreaterThan( spentAt )                         // the master thinks again
    expect( w.facetCalls().map( c => matchConversationFocus( c.userMessage )!.content ) )
      .not.toContain('and a second question, while you are spent.')                // what came while spent is not answered late
    await w.stem.archiveWill('budget-facet')
  })

  it('a nearly spent master is fresh for twice as long: isFresh reads the runtime interval', async () => {
    const w = await meteredWill('budget-fresh', { budget: { usdPerDay: 1 } })
    await w.ticks( 2 )
    const exec = w.instance.cognition.executiveEngine
    const last = () => ( exec as never as { _lastExecutiveTick: number } )._lastExecutiveTick
    expect( exec.latestOutput ).not.toBeNull()
    w.priced( 950_000 )                                // band 2: the interval 5 becomes 10
    await w.ticks( 1 )
    const from = last()
    while( w.instance.simulation.clock.currentTick - from < 7 ) await w.ticks( 1 )
    expect( last() ).toBe( from )                      // no cycle in seven ticks, where five would have run one
    expect( exec.isFresh( w.instance.simulation.clock.currentTick ) ).toBe( true )
    await w.stem.archiveWill('budget-fresh')
  })

  it('a nearly spent master warns of a held seat after three of its longer intervals', async () => {
    const warns: string[] = []
    setLogger( { debug: () => {}, info: () => {}, warn: ( m: string ) => { warns.push( m ) }, error: () => {} } )
    try {
      const w = await meteredWill('budget-stall', { budget: { usdPerDay: 1 } })
      await w.ticks( 2 )
      w.priced( 950_000 ); await w.ticks( 1 )          // band 2: the interval 5 becomes 10
      // A reasoning pass that never settles holds the seat.
      Object.defineProperty( w.instance.cognition.executiveEngine, 'hasPendingWork', { get: () => true, configurable: true } )
      const stalled = () => warns.filter( m => m.includes('no cycle for') )
      await w.ticks( 20 )
      expect( stalled() ).toEqual( [] )                // under three intervals of 10, where 5's would have warned
      await w.ticks( 15 )
      expect( stalled() ).toHaveLength( 1 )
      await w.stem.archiveWill('budget-stall')
    }
    finally { setLogger( { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } ) }
  })

  it('a host\'s ack cannot undo a spent day: the budget has one writer', async () => {
    const w = await meteredWill('budget-ack', { budget: { usdPerDay: 1 }, energy: { body: { reserves: { battery: 0.5 } } } })
    await w.ticks( 1 )
    w.priced( 1_000_000 ); await w.ticks( 1 )
    expect( w.metric('budget.band') ).toBe( 3 )

    w.instance.simulation.stateManager.setEntity( { id: 'agency-intent-ack', type: 'agency.intent', createdAt: 0, updatedAt: 0, metadata: {} } as never )
    w.stem.confirmEffectorExecution('budget-ack', 'agency-intent-ack', {
      success: true, description: 'done', metrics: { 'budget.band': 0, 'budget.interval_factor': 1, battery: 0.9 },
    } )
    await w.ticks( 1 )
    expect( w.metric('body.battery') ).toBe( 0.9 )     // the ack was taken in
    expect( w.metric('budget.band') ).toBe( 3 )        // but not its budget
    expect( w.metric('budget.interval_factor') ).toBe( 2 )
    expect( w.events.map( e => e.type ) ).toEqual( [ 'budget.spent' ] )
    await w.stem.archiveWill('budget-ack')
  })

  it('a budget envelope out of range is refused at the door', async () => {
    const w = await meteredWill('budget-refuse', { budget: { usdPerDay: 1 } })
    await w.ticks( 1 )
    const hostInput = ( w.stem as never as { _hostInput( i: unknown, e: Rec ): Promise<void> } )._hostInput.bind( w.stem )
    await hostInput( w.instance, { channel: 'budget', correlationId: 'x-1', band: 7,   deliberateRise: 0,    intervalFactor: 1 } )
    await hostInput( w.instance, { channel: 'budget', correlationId: 'x-2', band: 2,   deliberateRise: -1,   intervalFactor: 2 } )
    await hostInput( w.instance, { channel: 'budget', correlationId: 'x-3', band: 2,   deliberateRise: 0.3,  intervalFactor: 0.5 } )
    await w.ticks( 1 )
    expect( w.metric('budget.band') ).toBeUndefined()
    expect( w.metric('budget.deliberate_rise') ).toBeUndefined()
    expect( w.events ).toEqual( [] )
    await w.stem.archiveWill('budget-refuse')
  })
})

// ── Replay, and no dollar (R2, W8c) ─────────────────────────

describe('what a replay and the mind hold', () => {
  it('a replay with another price table holds the same state', async () => {
    // The live run's spend reaches the meter as a priced call's does, but not
    // through the tracker: a call the test makes there is no completion of the
    // mind's, and the replay could not make it again.
    const w = await meteredWill('budget-replay', { budget: { usdPerDay: 1 } })
    await w.ticks( 6 )
    w.instance.budget.spend( 0.85 ); await w.ticks( 6 )
    w.instance.budget.spend( 0.1 );  await w.ticks( 12 )
    w.instance.budget.spend( 0.1 );  await w.ticks( 6 )
    await w.stem.archiveWill('budget-replay')
    expect( w.budgetIn().map( e => e.band ) ).toEqual( [ 1, 2, 3 ] )

    // The replay's meter reckons the day at another price: spent from launch.
    const start = BudgetMeter.prototype.start
    vi.spyOn( BudgetMeter.prototype, 'start').mockImplementation( function( this: BudgetMeter ){ this.spend( 1_000 ); start.call( this ) } )
    const report = await replayChain( w.entries )
    expect( BudgetMeter.prototype.start ).toHaveBeenCalled()
    expect( report.divergence ).toBeUndefined()
    expect( report.reproduced ).toBe( true )
  })

  it('the prompt and the state hold no dollar', async () => {
    const w = await meteredWill('budget-plain', { budget: { usdPerDay: 0.4321, spentUsd: 0.3701 } })   // 86%: running low
    await w.ticks( 3 )
    w.priced( 12_345 )                                  // $0.012345
    void w.say('how is your day going?')
    await w.ticks( 20 )
    await w.stem.archiveWill('budget-plain')

    expect( w.metric('budget.band') ).toBe( 1 )
    const prompts = w.calls().map( c => `${c.systemPrompt}\n${c.userMessage}` )
    expect( prompts.length ).toBeGreaterThan( 0 )
    expect( prompts.some( p => p.includes('I am running low for today') ) ).toBe( true )

    const snapshot = w.instance.simulation.stateManager.snapshot()
    const state = JSON.stringify( { metrics: [ ...snapshot.metrics ], entities: [ ...snapshot.entities ] } )
    const inbound = JSON.stringify( w.budgetIn() )
    const leak = ( held: string ) => {
      const m = /0\.4321|0\.3701|0\.012345|usd|dollar|\$\s?\d/i.exec( held )
      return m ? held.slice( Math.max( 0, m.index - 120 ), m.index + 40 ) : null
    }
    for( const held of [ state, inbound, ...prompts ] ) expect( leak( held ) ).toBeNull()
    expect( [ ...snapshot.metrics.keys() ].filter( k => /usd|spend|price|dollar/i.test( k ) ) ).toEqual( [] )
  })
})
