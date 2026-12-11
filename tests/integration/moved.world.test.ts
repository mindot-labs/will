// ─────────────────────────────────────────────────────────────
// tests/integration/moved.world.test.ts
// ─────────────────────────────────────────────────────────────
//
// A mind moved somewhere else speaks of the place it is in (ONTOLOGY §3.7, §4.6, §4.7).
// A host describes its world; the mind is stopped and started again by another, from its
// snapshot or from its artifact. The new place is what that host says. The old one is a
// thing the mind remembers, and never what it thinks it still is.

import { describe, it, expect, afterEach } from 'vitest'
import { composeIdentityPrompt } from '#cognition/identity.entity'
import { WillStem, type WillConfig } from '#stem/index'
import { resetLogger, setLogger } from '#core/logger'
import { clearInboundRecorder, clearInboundSource, RecordedInboundSource, setInboundRecorder, setInboundSource, type InboundRecord } from '#core/inbound.recorder'
import { readDeclared, type WorldDescription } from '#cognition/world.description'
import type { PMASnapshot } from '#pma/index'
import type { StorageAdapter } from '#core/abstracts'

type Rec = Record<string, any>
let warned: string[] = []
const hear = () => { warned = []; setLogger( { debug(){}, info(){}, warn: ( ...s ) => { warned.push( s.map( String ).join(' ') ) }, error(){} } ) }
afterEach( () => resetLogger() )

const NORTH: WorldDescription = { context: 'A greenhouse on a hillside.', kinds: [ { name: 'valve', minds: false } ], position: { as: 'keeper', where: 'the north house', answersFor: [ { what: 'the beds' } ] } }
const INN:   WorldDescription = { context: 'An inn by a lake.', position: { as: 'porter', where: 'the front desk' } }
const WAS = 'I used to be the keeper at the north house. I answered for the beds.'

const disk = () => {
  const files = new Map<string, string>()
  const storage: StorageAdapter = {
    write:     async ( p, c ) => { files.set( p, String( c ) ) },
    delete:    async p => { files.delete( p ) },
    read:      async p => files.get( p )!,
    readBytes: async p => new TextEncoder().encode( files.get( p ) ),
    exists:    async p => files.has( p ),
  }
  return storage
}

/** One life: started where `world` says, stepped by hand. */
async function live( world: WorldDescription | undefined, over: Partial<WillConfig> = {}, pma?: PMASnapshot ){
  hear()
  const stem = new WillStem(), id = 'mover'
  await stem.createWill( {
    id, name: 'Mover', profile: null, identity: { prompt: 'I am Mover.', values: [], traits: {}, style: 'plain' },
    persistentMemory: false, snapshotInterval: 1_000, randomSeed: 3, testMode: true, stopTimeoutMs: 300,
    clock: { fixedDeltaMs: 1000, startTime: 0 }, ...( world ? { world } : {} ), ...over } as WillConfig, !!pma, { manual: true } )
  if( pma ){ stem.loadPMA( id, pma ); stem.resumeWill( id ) }
  const { simulation } = ( stem as never as { _wills: Map<string, Rec> } )._wills.get( id )!
  const entities = () => simulation.stateManager.snapshot().entities as Map<string, { id: string; type: string; metadata: Rec }>
  return {
    stem, id,
    run:      async ( n: number ) => { for( let i = 0; i < n; i++ ) await stem.runTick( id ) },
    told:     () => readDeclared( entities() ),
    identity: () => entities().get('identity-self')!.metadata,
    memories: () => [ ...entities().values() ].filter( e => e.type === 'episodic_memory' && /^I used to be/.test( e.metadata['content'] ) ).map( e => e.metadata['content'] as string ),
    believes: () => [ ...entities().values() ].filter( e => e.type === 'belief' ).map( e => String( e.metadata['statement'] ) ),
    stop:     () => stem.archiveWill( id ),
  }
}

describe('resumed from its snapshot', () => {
  async function moved( next: WorldDescription | undefined, over: Partial<WillConfig> = {} ){
    const store = { persistentMemory: true, snapshotStorage: disk() }
    const first = await live( NORTH, store )
    await first.run( 4 )
    expect( first.identity()['prompt'] ).toContain('A greenhouse on a hillside.')
    await first.stop()
    const then = await live( next, { ...store, ...over } )
    expect( warned.filter( w => w.includes('Snapshot restore failed') ) ).toEqual( [] )
    await then.run( 3 )
    return then
  }

  it('under another description, it is where it now is, and remembers where it was', async () => {
    const m = await moved( INN, { name: 'Mover' } )
    expect( m.told() ).toMatchObject( { context: 'An inn by a lake.', kinds: [], positions: [ { as: 'porter', where: 'the front desk' } ] } )
    expect( m.identity()['prompt'] ).toContain('## My Environment\nAn inn by a lake.')
    expect( m.identity()['prompt'] ).not.toContain('hillside')
    expect( m.identity()['prompt'] ).toContain('I am Mover.')
    expect( m.memories() ).toEqual( [ WAS ] )
    await m.stop()
  }, 60_000 )

  it('by a host that says nothing, it is told nothing', async () => {
    const m = await moved( undefined )
    expect( m.told() ).toEqual( { kinds: [], positions: [] } )
    expect( m.identity()['prompt'] ).not.toMatch( /My Environment|hillside/ )
    expect( m.memories() ).toEqual( [ WAS ] )
    await m.stop()
  }, 60_000 )

  it('where it was, it has not left', async () => {
    const m = await moved( NORTH )
    expect( m.told().positions ).toEqual( [ NORTH.position ] )
    expect( m.memories() ).toEqual( [] )
    expect( m.identity()['prompt'].split('A greenhouse on a hillside.') ).toHaveLength( 2 )
    await m.stop()
  }, 60_000 )
} )

describe('woken from its artifact', () => {
  async function distilled(): Promise<PMASnapshot> {
    const m = await live( NORTH )
    await m.run( 4 )
    const pma = JSON.parse( JSON.stringify( m.stem.distillPMA( m.id ) ) ) as PMASnapshot
    await m.stop()
    return pma
  }

  it('what it was is carried as that, and becomes a memory: never a claim, and never a belief', async () => {
    const pma = await distilled()
    expect( pma.positions ).toEqual( [ NORTH.position ] )
    expect( JSON.stringify( pma.identity ) ).not.toContain('hillside')

    for( const next of [ INN, undefined ] ){
      const m = await live( next, {}, pma )
      await m.run( 3 )
      expect( m.told().positions ).toEqual( next ? [ next.position ] : [] )
      expect( m.identity()['prompt'] ).not.toContain('hillside')
      if( next ) expect( m.identity()['prompt'] ).toContain('An inn by a lake.')
      expect( m.memories() ).toEqual( [ WAS ] )
      expect( m.believes().join('\n') ).not.toContain('north house')
      await m.stop()
    }
    const back = await live( NORTH, {}, pma )
    await back.run( 3 )
    expect( back.memories() ).toEqual( [] )
    await back.stop()
  }, 60_000 )

  it('one written when where it was and who it is were one text brings only who it is', async () => {
    const pma = await distilled()
    pma.identity.prompt = composeIdentityPrompt('I am Mover.', NORTH.context! )
    const m = await live( INN, {}, pma )
    expect( m.identity()['persona'] ).toBe('I am Mover.')
    expect( m.identity()['prompt'] ).not.toContain('hillside')
    await m.stop()
  }, 60_000 )

  it('loaded twice into one mind, it left only once', async () => {
    const pma = await distilled(), m = await live( INN, {}, pma )
    await m.run( 3 )
    m.stem.pauseWill( m.id ); m.stem.loadPMA( m.id, pma ); m.stem.resumeWill( m.id )
    await m.run( 3 )
    expect( m.memories() ).toEqual( [ WAS ] )
    await m.stop()
  }, 60_000 )

  it('one that may not be held is left out, and the mind wakes all the same', async () => {
    const pma = { ...await distilled(), positions: [ { as: 'x'.repeat( 500 ) } ] }
    const m = await live( INN, {}, pma )
    await m.run( 3 )
    expect( m.memories() ).toEqual( [] )
    expect( warned.join('\n') ).toContain('what it was elsewhere is left out')
    await m.stop()
  }, 60_000 )
} )

describe('described while it runs', () => {
  it('leaving the same place twice is two things to remember', async () => {
    const m = await live( NORTH )
    for( const next of [ INN, NORTH, INN ] ){ m.stem.describeWorld( m.id, next ); await m.run( 2 ) }
    expect( m.memories().filter( w => w === WAS ) ).toHaveLength( 2 )
    await m.stop()
  }, 60_000 )

  it('at the next tick, merged, recorded, and the same when the record is replayed', async () => {
    const recorded: InboundRecord[] = []
    const after = async ( m: Awaited<ReturnType<typeof live>> ) => { await m.run( 4 ); const out = [ m.told(), m.identity()['prompt'], m.memories() ]; await m.stop(); return out }

    setInboundRecorder('mover', { recordInbound: r => recorded.push( r ) } )
    let first: unknown[]
    try {
      const m = await live( NORTH )
      await m.run( 2 )
      m.stem.describeWorld( m.id, { ...INN, context: undefined } )
      expect( m.told().positions ).toEqual( [ NORTH.position ] )                       // it is said, and heard at the tick
      expect( () => m.stem.describeWorld( m.id, { position: { as: '' } } ) ).toThrow('world.position.as is required')
      first = await after( m )
    }
    finally { clearInboundRecorder('mover') }
    expect( first ).toEqual( [ { context: NORTH.context, kinds: [ { id: 'co:valve', ...NORTH.kinds![ 0 ] } ], positions: [ INN.position ] }, expect.stringContaining('hillside'), [ WAS ] ] )
    expect( recorded.map( r => ( r.envelope as { channel: string } ).channel ) ).toEqual( [ 'world' ] )

    setInboundSource('mover', new RecordedInboundSource( JSON.parse( JSON.stringify( recorded ) ) ) )
    try {
      const m = await live( NORTH )
      await m.run( 2 )
      expect( await after( m ) ).toEqual( first )
    }
    finally { clearInboundSource('mover') }
  }, 60_000 )

  it('a profile is where it starts, and what its host says is over it', async () => {
    const { registerProfile } = await import('#stem/profiles/index')
    registerProfile( { id: 'test-north', name: 'North', description: 'x', effectors: [], ...NORTH } )
    const m = await live( { context: INN.context } , { profile: 'test-north' } )
    expect( m.told() ).toMatchObject( { context: INN.context, kinds: [ { name: 'valve' } ], positions: [ NORTH.position ] } )
    await m.stop()
  }, 60_000 )
} )
