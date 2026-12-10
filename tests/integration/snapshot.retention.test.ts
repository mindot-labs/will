// ─────────────────────────────────────────────────────────────
// tests/integration/snapshot.retention.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * A Will that runs for long holds a bounded number of snapshots, and still
 * wakes as itself when its process dies at any point of a persist.
 *
 * A persist is four steps: kept.json, the snapshot, latest.json, a delete. The
 * storage here dies at a chosen one, as the process would: that step and every
 * later one never happens. Then a new stem wakes the Will from what is left.
 */

import { describe, it, expect } from 'vitest'
import { WillStem, type WillConfig } from '#stem/index'
import type { StorageAdapter } from '#core/abstracts'

type Rec = Record<string, any>

const EVERY = 15   // ticks between persists: the stem's persistInterval
const KEEP  = 3

/** Storage over `files` that stops for good at the step `dieAt` accepts. */
function storageOver( files: Map<string, string>, dieAt: ( step: string ) => boolean = () => false ){
  let dead = false, most = 0
  const held = () => [ ...files.keys() ].filter( p => p.includes('/snapshot-') )
  const step = ( what: string, path: string, act: () => void ) => {
    dead ||= dieAt(`${what} ${path.split('/').at( -1 )}`)
    if( dead ) throw new Error('the process is gone')
    act()
    most = Math.max( most, held().length )
  }
  const storage: StorageAdapter = {
    write:     async ( p, c ) => step('write', p, () => files.set( p, String( c ) ) ),
    delete:    async p => step('delete', p, () => files.delete( p ) ),
    read:      async p => files.get( p )!,
    readBytes: async p => new TextEncoder().encode( files.get( p ) ),
    exists:    async p => files.has( p ),
  }
  return { storage, held, most: () => most, dead: () => dead }
}

async function wake( id: string, storage: StorageAdapter ){
  const stem = new WillStem()
  await stem.createWill( {
    id, name: 'Keeper', profile: null,
    identity: { prompt: 'I run for a long time.', values: [], traits: {}, style: 'plain' },
    persistentMemory: true, snapshotInterval: EVERY, maxPersistedSnapshots: KEEP, snapshotStorage: storage,
    randomSeed: 3, testMode: true, stopTimeoutMs: 300, clock: { fixedDeltaMs: 1000, startTime: 0 },
  } as WillConfig, false, { manual: true } )
  const { simulation } = ( stem as never as { _wills: Map<string, Rec> } )._wills.get( id )!
  return {
    stem,
    tick:    () => simulation.clock.currentTick as number,
    marks:   () => [ ...simulation.stateManager.snapshot().entities.values() ]
      .filter( ( e: Rec ) => e.type === 'world.mark').map( ( e: Rec ) => e.metadata.n ).sort( ( a: number, b: number ) => a - b ),
    /** Run `persists` persist cycles, marking the world once in each. */
    run:     async ( persists: number, first = 0 ) => {
      for( let i = 0; i < persists; i++ ){
        stem.injectEvent( id, { type: 'world.mark', payload: { n: first + i } } )
        for( let t = 0; t < EVERY; t++ ) await stem.runTick( id )
        await new Promise( r => setTimeout( r, 0 ) )
      }
    },
  }
}

const pointer = ( files: Map<string, string> ) =>
  JSON.parse( [ ...files ].find( ( [ p ] ) => p.endsWith('/latest.json') )![ 1 ] ) as { path: string; tick: number }

describe('the snapshots a long-running Will holds', () => {
  it('stay at the limit however long it runs', async () => {
    const files = new Map<string, string>()
    const store = storageOver( files )
    const will  = await wake('keeper-long', store.storage )
    await will.run( 20 )
    expect( will.tick() ).toBe( 20 * EVERY )
    expect( store.held() ).toHaveLength( KEEP )
    expect( store.most(), 'one more only while the new one is written').toBe( KEEP + 1 )
    expect( store.held() ).toContain( pointer( files ).path )
    await will.stem.archiveWill('keeper-long')
    expect( store.held() ).toHaveLength( KEEP )
  }, 60_000 )

  // The sixth persist is at tick 90: it deletes the third, of tick 45.
  for( const [ where, dies, resumesAt ] of [
    [ 'before kept.json names the new one',        'write kept.json',               75 ],
    [ 'between kept.json and the snapshot',         'write snapshot-00000090.json',  75 ],
    [ 'between the snapshot and the pointer',       'write latest.json',             75 ],
    [ 'between the pointer and the delete',         'delete snapshot-00000045.json', 90 ],
  ] as const )
    it(`and it wakes as itself after dying ${where}`, async () => {
      const id    = `keeper-${resumesAt}-${dies.length}`
      const files = new Map<string, string>()
      let   seen  = 0
      const dying = storageOver( files, step => step === dies && ( step.includes('snapshot-') || ++seen === 6 ) )
      const first = await wake( id, dying.storage )
      await first.run( 6 )
      expect( dying.dead(), 'the crash never came').toBe( true )
      expect( pointer( files ).tick ).toBe( resumesAt )
      expect( files.has( pointer( files ).path ) ).toBe( true )

      const store  = storageOver( files )
      const second = await wake( id, store.storage )
      const had    = resumesAt / EVERY
      expect( second.tick() ).toBe( resumesAt )
      expect( second.marks() ).toEqual( Array.from( { length: had }, ( _, i ) => i ) )

      await second.run( 4, had )
      expect( pointer( files ).tick ).toBe( resumesAt + 4 * EVERY )
      expect( store.held(), 'a snapshot the crash left is still there').toHaveLength( KEEP )
      expect( store.most() ).toBeLessThanOrEqual( KEEP + 2 )
      await second.stem.archiveWill( id )

      const third = await wake( id, store.storage )
      expect( third.tick() ).toBe( resumesAt + 4 * EVERY )
      expect( third.marks() ).toContain( had + 3 )
      await third.stem.archiveWill( id )
      await first.stem.archiveWill( id ).catch( () => {} )
    }, 60_000 )

  it('do not pile up over many crashes, each between a pause\'s snapshot and its pointer', async () => {
    const files = new Map<string, string>()
    for( let life = 0; life < 6; life++ ){
      let seen = 0
      // Each life persists once on schedule, then dies saving at a tick no schedule would choose.
      const store = storageOver( files, step => step === 'write latest.json' && ++seen === 2 )
      const will  = await wake('keeper-crashes', store.storage )
      await will.run( 1, life )
      expect( will.marks() ).toContain( life )
      for( let t = 0; t <= life; t++ ) await will.stem.runTick('keeper-crashes')
      await will.stem.archiveWill('keeper-crashes').catch( () => {} )
      expect( store.dead() ).toBe( true )
      expect( store.held().length ).toBeLessThanOrEqual( KEEP + 1 )
    }
  }, 60_000 )
})
