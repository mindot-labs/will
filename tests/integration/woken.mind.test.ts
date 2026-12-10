// ─────────────────────────────────────────────────────────────
// tests/integration/woken.mind.test.ts
// ─────────────────────────────────────────────────────────────
//
// A mind woken from storage runs like one that never slept. Every faculty takes
// itself back from entities state has frozen, so one that keeps a list of theirs
// and adds to it throws at every pass from then on. The orchestrator logs that
// and goes on, so nothing else notices: here, no engine may throw after a wake.

import { describe, it, expect, afterEach } from 'vitest'
import { WillStem, type WillConfig } from '#stem/index'
import { AutobiographicalNarrator } from '#faculties/autobiographical.narrator'
import { setLogger, resetLogger } from '#core/logger'
import type { StorageAdapter } from '#core/abstracts'

type Rec = Record<string, any>
afterEach( () => resetLogger() )

const files = new Map<string, string>()
const storage: StorageAdapter = {
  write:     async ( p, c ) => { files.set( p, String( c ) ) },
  delete:    async p => { files.delete( p ) },
  read:      async p => files.get( p )!,
  readBytes: async p => new TextEncoder().encode( files.get( p ) ),
  exists:    async p => files.has( p ),
}

/** One life of the same Will: woken, run for `ticks`, archived. */
async function live( ticks: number ){
  const threw: string[] = []
  const heard = ( ...said: unknown[] ) => { if( /Engine ".+" threw/.test( String( said[ 0 ] ) ) ) threw.push( said.map( String ).join(' ') ) }
  setLogger( { debug(){}, info(){}, warn(){}, error: heard } )
  const stem = new WillStem(), id = 'sleeper'
  await stem.createWill( {
    id, name: 'Sleeper', profile: null,
    identity: { prompt: 'I sleep and wake.', values: [], traits: {}, style: 'plain' },
    persistentMemory: true, snapshotInterval: 1_000, snapshotStorage: storage,
    randomSeed: 3, testMode: true, stopTimeoutMs: 300, clock: { fixedDeltaMs: 1000, startTime: 0 },
  } as WillConfig, false, { manual: true } )
  const { simulation } = ( stem as never as { _wills: Map<string, Rec> } )._wills.get( id )!
  const story = () => simulation.stateManager.snapshot().entities.get('self-narrative')?.metadata as Rec | undefined
  const woke  = { tick: simulation.clock.currentTick as number, story: story() }
  for( let t = 0; t < ticks; t++ ){
    if( t % 10 === 0 ) stem.injectEvent( id, { type: 'world.mark', payload: { n: t } } )
    await stem.runTick( id )
  }
  const slept = story()
  await stem.archiveWill( id )
  return { threw, woke, slept }
}

describe('a mind woken from storage', () => {
  it('has no faculty that throws, and its story goes on', async () => {
    const first = await live( 110 )
    expect( first.threw ).toEqual( [] )
    expect( first.slept!.pivotalEvents.length, 'nothing to take back').toBeGreaterThan( 0 )

    const second = await live( 160 )
    expect( second.woke.tick ).toBe( 110 )
    expect( second.woke.story!.version ).toBe( first.slept!.version )
    expect( second.threw ).toEqual( [] )
    expect( second.slept!.version ).toBeGreaterThan( first.slept!.version )
  }, 60_000 )
})

describe('the narrator, woken', () => {
  const EPISODE = { activationStrength: 0.9, affectiveContext: { valence: 0.6 }, timestamp: 95, content: 'a door opened' }
  const woken = () => {
    const entity = { id: 'self-narrative', type: 'self_narrative', metadata: {
      story: 'So far.', themes: [ 'curiosity' ], pivotalEvents: [ '[tick 1] before' ], currentSelfView: 'me', version: 4, lastUpdatedAt: 90 } }
    const state    = { tick: 91, entities: new Map<string, unknown>( [ [ entity.id, entity ] ] ), metrics: new Map() } as never
    const narrator = new AutobiographicalNarrator()
    narrator.attachEpisodicConsolidator( { query: () => [ EPISODE ] } as never )
    const at = async ( tick: number ) => ( await narrator.react( 1000 as never, tick as never, state, {} as never ) ).commands!.set![ 0 ]?.metadata as Rec | undefined
    return { entity, at }
  }

  it('counts its interval from when it last told the story, and says when that was', async () => {
    const { at } = woken()
    expect( await at( 91 ) ).toBeUndefined()
    expect( await at( 139 ) ).toBeUndefined()
    expect( await at( 140 ) ).toMatchObject( { version: 5, lastUpdatedAt: 140 } )
  })

  it('adds to its own copy, never to what state holds', async () => {
    const { entity, at } = woken()
    expect( ( await at( 140 ) )!.pivotalEvents ).toEqual( [ '[tick 1] before', '[tick 95] a door opened' ] )
    expect( entity.metadata.pivotalEvents ).toEqual( [ '[tick 1] before' ] )
  })
})
