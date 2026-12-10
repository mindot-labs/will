// ─────────────────────────────────────────────────────────────
// tests/unit/snapshot.manager.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * SnapshotManager query / restore / persistence contract (REORIENT R7).
 *
 * The delta-baseline logic is already covered by snapshot.delta.test.ts (FN13);
 * this file pins the rest of the public surface the simulation depends on for
 * rollback and restart — none of which had direct coverage:
 *
 *   1. snapshotInterval gates how often onTick takes a snapshot.
 *   2. getSnapshot / getLatestSnapshot / snapshotCount query the in-memory ring.
 *   3. restoreState() round-trips a stored snapshot back to a live
 *      SimulationState (entities + metrics + clock) usable by StateManager.restore.
 *   4. The in-memory ring evicts oldest-first past maxInMemorySnapshots, and
 *      evicted ticks are no longer queryable.
 *   5. The onSnapshot callback (ReplayRecorder feed) fires per snapshot.
 *   6. persistNow() + loadLatestFromStorage() round-trip through a StorageAdapter
 *      (in-memory stub — no filesystem), and persistInterval: 0 disables both.
 *   7. Storage holds the last maxPersistedSnapshots and no more, and nothing is
 *      deleted that a mind could still need. The same over a whole Will, with a
 *      crash at every point of a persist, is snapshot.retention.test.ts.
 */

import { describe, it, expect } from 'vitest'
import { SnapshotManager } from '#core/snapshot.manager'
import { createContext } from '#core/utils'
import type { StorageAdapter } from '#core/abstracts'
import type {
  ReadonlySimulationState,
  SimulationEntity,
  SimulationContext,
} from '#core/types'

const ctx = createContext('sim', 'snap', 1 ) as unknown as SimulationContext

/** In-memory StorageAdapter — keeps persistence deterministic and off-disk. */
class MemoryStorage implements StorageAdapter {
  files = new Map<string, string>()
  async write( path: string, content: string | Uint8Array ): Promise<void> {
    this.files.set( path, typeof content === 'string' ? content : new TextDecoder().decode( content ) )
  }
  async read( path: string ): Promise<string> {
    const v = this.files.get( path )
    if( v === undefined ) throw new Error(`not found: ${path}`)
    return v
  }
  async readBytes( path: string ): Promise<Uint8Array> {
    return new TextEncoder().encode( await this.read( path ) )
  }
  async exists( path: string ): Promise<boolean> { return this.files.has( path ) }
  async delete( path: string ): Promise<void> { this.files.delete( path ) }
  async ensureDir( _path: string ): Promise<void> { /* no-op */ }
}

function entity( id: string, value: number ): SimulationEntity {
  return { id, type: 'thing', createdAt: 0, updatedAt: 0, metadata: { value } }
}

function stateAt(
  tick: number,
  entities: Array<[ string, SimulationEntity ]> = [],
  metrics:  Array<[ string, number ]> = []
): ReadonlySimulationState {
  return {
    tick,
    time:     tick * 100,
    entities: new Map( entities ),
    metrics:  new Map( metrics ),
  } as unknown as ReadonlySimulationState
}

// ── 1. snapshotInterval gating ────────────────────────────────

describe('SnapshotManager — snapshotInterval gating (R7)', () => {
  it('takes a snapshot only once every `snapshotInterval` ticks', () => {
    const mgr = new SnapshotManager({
      snapshotInterval: 2, persistInterval: 0, computeDeltas: false, storage: new MemoryStorage(),
    } )

    mgr.onTick( 1, stateAt( 1 ), ctx ); expect( mgr.snapshotCount ).toBe( 0 )
    mgr.onTick( 2, stateAt( 2 ), ctx ); expect( mgr.snapshotCount ).toBe( 1 )
    mgr.onTick( 3, stateAt( 3 ), ctx ); expect( mgr.snapshotCount ).toBe( 1 )
    mgr.onTick( 4, stateAt( 4 ), ctx ); expect( mgr.snapshotCount ).toBe( 2 )
  } )
} )

// ── 2. Query API ──────────────────────────────────────────────

describe('SnapshotManager — query API (R7)', () => {
  it('exposes snapshots by tick, the latest entry, and a count', () => {
    const mgr = new SnapshotManager({
      snapshotInterval: 1, persistInterval: 0, storage: new MemoryStorage(),
    } )

    mgr.onTick( 1, stateAt( 1, [ [ 'e1', entity('e1', 1 ) ] ] ), ctx )
    mgr.onTick( 2, stateAt( 2, [ [ 'e1', entity('e1', 2 ) ] ] ), ctx )

    expect( mgr.snapshotCount ).toBe( 2 )
    expect( mgr.getSnapshot( 1 ) ).toBeDefined()
    expect( mgr.getSnapshot( 99 ) ).toBeUndefined()
    expect( mgr.getLatestSnapshot()?.tick ).toBe( 2 )
  } )
} )

// ── 3. restoreState round-trip ────────────────────────────────

describe('SnapshotManager — restoreState round-trip (R7)', () => {
  it('rebuilds a live SimulationState (entities + metrics + clock) from a snapshot', () => {
    const mgr = new SnapshotManager({
      snapshotInterval: 1, persistInterval: 0, storage: new MemoryStorage(),
    } )

    mgr.onTick( 5, stateAt( 5, [ [ 'e1', entity('e1', 42 ) ] ], [ [ 'm', 7 ] ] ), ctx )

    const restored = mgr.restoreState( 5 )
    expect( restored ).toBeDefined()
    expect( restored!.tick ).toBe( 5 )
    expect( restored!.time ).toBe( 500 )
    expect( restored!.entities.get('e1')?.metadata?.value ).toBe( 42 )
    expect( restored!.metrics.get('m') ).toBe( 7 )

    expect( mgr.restoreState( 99 ) ).toBeUndefined()
  } )
} )

// ── 4. Ring-buffer eviction ───────────────────────────────────

describe('SnapshotManager — in-memory ring eviction (R7)', () => {
  it('evicts oldest-first past maxInMemorySnapshots', () => {
    const mgr = new SnapshotManager({
      snapshotInterval: 1, maxInMemorySnapshots: 2, persistInterval: 0, storage: new MemoryStorage(),
    } )

    for( const t of [ 1, 2, 3, 4 ] )
      mgr.onTick( t, stateAt( t ), ctx )

    expect( mgr.snapshotCount ).toBe( 2 )
    expect( mgr.getSnapshot( 1 ) ).toBeUndefined()   // evicted
    expect( mgr.getSnapshot( 2 ) ).toBeUndefined()   // evicted
    expect( mgr.getSnapshot( 3 ) ).toBeDefined()
    expect( mgr.getLatestSnapshot()?.tick ).toBe( 4 )
  } )
} )

// ── 5. onSnapshot callback ────────────────────────────────────

describe('SnapshotManager — onSnapshot callback (R7)', () => {
  it('invokes the replay-feed callback for each snapshot taken', () => {
    const mgr = new SnapshotManager({
      snapshotInterval: 1, persistInterval: 0, computeDeltas: false, storage: new MemoryStorage(),
    } )
    const ticks: number[] = []
    mgr.onSnapshot = ( tick ) => { ticks.push( tick ) }

    mgr.onTick( 1, stateAt( 1 ), ctx )
    mgr.onTick( 2, stateAt( 2 ), ctx )

    expect( ticks ).toEqual( [ 1, 2 ] )
  } )
} )

// ── 6. Persistence round-trip ─────────────────────────────────

describe('SnapshotManager — persistence via StorageAdapter (R7)', () => {
  it('persistNow() writes a snapshot + sentinel that loadLatestFromStorage() reads back', async () => {
    const storage = new MemoryStorage()
    const mgr = new SnapshotManager({ persistInterval: 100, persistPath: '/snaps', storage } )

    await mgr.persistNow( stateAt( 7, [ [ 'e1', entity('e1', 99 ) ] ] ) )

    expect( await storage.exists('/snaps/latest.json') ).toBe( true )

    const loaded = await mgr.loadLatestFromStorage()
    expect( loaded ).toBeDefined()
    expect( loaded!.entities.get('e1')?.metadata?.value ).toBe( 99 )
  } )

  it('persistInterval: 0 disables both persistNow and loadLatestFromStorage', async () => {
    const storage = new MemoryStorage()
    const mgr = new SnapshotManager({ persistInterval: 0, persistPath: '/snaps', storage } )

    await mgr.persistNow( stateAt( 1 ) )
    expect( storage.files.size ).toBe( 0 )                       // nothing written
    expect( await mgr.loadLatestFromStorage() ).toBeUndefined()  // nothing to load
  } )
} )

// ── 7. What storage keeps ─────────────────────────────────────

describe('SnapshotManager — only the last few persisted snapshots are kept', () => {
  const at = ( tick: number ) => stateAt( tick, [ [ 'e', entity('e', tick ) ] ] )
  const kept = ( s: MemoryStorage ) =>
    [ ...s.files.keys() ].filter( p => p.includes('/snapshot-') ).map( p => Number( p.slice( -13, -5 ) ) ).sort( ( a, b ) => a - b )
  const manager = ( storage: StorageAdapter, maxPersistedSnapshots?: number ) =>
    new SnapshotManager({ snapshotInterval: 1, persistInterval: 1, persistPath: '/snaps', storage, maxPersistedSnapshots } )
  const persist = async ( mgr: SnapshotManager, ticks: number[] ) => {
    for( const t of ticks ){
      mgr.onTick( t, at( t ), ctx )
      await mgr.persistNow( at( t ) )
    }
  }

  it('keeps five by default, the number it is given, or every one', async () => {
    for( const [ limit, left ] of [ [ undefined, [ 4, 5, 6, 7, 8 ] ], [ 1, [ 8 ] ], [ Infinity, [ 1, 2, 3, 4, 5, 6, 7, 8 ] ] ] as const ){
      const storage = new MemoryStorage()
      await persist( manager( storage, limit ), [ 1, 2, 3, 4, 5, 6, 7, 8 ] )
      expect( kept( storage ) ).toEqual( left )
      // kept.json is as bounded as what it names: the last few, and the one it was about to delete.
      const named = storage.files.get('/snaps/kept.json')
      expect( named === undefined ? 0 : JSON.parse( named ).ticks.length ).toBe( limit === Infinity ? 0 : left.length + 1 )
    }
  } )

  it('refuses a limit that could delete the only snapshot, or means nothing', () => {
    for( const limit of [ 0, -1, 2.5, NaN ] )
      expect( () => manager( new MemoryStorage(), limit ) ).toThrow( RangeError )
  } )

  it('deletes only after the new snapshot and its pointer are written', async () => {
    const storage = new MemoryStorage()
    const ops: string[] = []
    const write = storage.write.bind( storage ), del = storage.delete.bind( storage )
    storage.write  = async ( p, c ) => { ops.push(`write ${p.slice( 7 )}`); await write( p, c ) }
    storage.delete = async p => { ops.push(`delete ${p.slice( 7 )}`); await del( p ) }
    const mgr = manager( storage, 1 )
    await mgr.persistNow( at( 0 ) )
    ops.length = 0
    mgr.onTick( 1, at( 1 ), ctx )
    await mgr.persistNow( at( 1 ) )
    expect( ops.slice( 0, 4 ) ).toEqual( [ 'write kept.json', 'write snapshot-00000001.json', 'write latest.json', 'delete snapshot-00000000.json' ] )
  } )

  it('goes on from the snapshots an earlier run left', async () => {
    const storage = new MemoryStorage()
    await persist( manager( storage, 3 ), [ 1, 2, 3 ] )
    const next = manager( storage, 3 )
    expect( ( await next.loadLatestFromStorage() )!.tick ).toBe( 3 )
    await persist( next, [ 4, 5 ] )
    expect( kept( storage ) ).toEqual( [ 3, 4, 5 ] )
  } )

  it('a mind that could not be read is never deleted by the blank one that follows', async () => {
    const storage = new MemoryStorage()
    await persist( manager( storage, 2 ), [ 10, 20 ] )
    const read = storage.read.bind( storage )
    storage.read = async p => { if( p.includes('/snapshot-') ) throw new Error('the database is away'); return read( p ) }
    const blank = manager( storage, 2 )
    expect( await blank.loadLatestFromStorage() ).toBeUndefined()
    // Past the old mind's ticks too: what keeps it is not that its numbers are higher.
    await persist( blank, [ 1, 2, 3, 30, 40 ] )
    expect( kept( storage ) ).toEqual( [ 10, 20, 30, 40 ] )
  } )

  it('nor when it was read but the restore failed, so time starts again', async () => {
    const storage = new MemoryStorage()
    await persist( manager( storage, 2 ), [ 10, 20 ] )
    const blank = manager( storage, 2 )
    await blank.loadLatestFromStorage()
    await persist( blank, [ 1, 2, 3, 30, 40 ] )
    expect( kept( storage ) ).toEqual( [ 10, 20, 30, 40 ] )
  } )

  it('a pointer from before kept.json is taken over; a bad kept.json costs nothing but itself', async () => {
    for( const content of [ undefined, '', '{}', '{"ticks":["../latest",null,1]}' ] ){
      const storage = new MemoryStorage()
      await persist( manager( storage, 2 ), [ 1, 2 ] )
      if( content === undefined ) storage.files.delete('/snaps/kept.json')
      else storage.files.set('/snaps/kept.json', content )
      const next = manager( storage, 2 )
      expect( ( await next.loadLatestFromStorage() )!.tick ).toBe( 2 )
      await persist( next, [ 3, 4 ] )
      expect( kept( storage ).filter( t => t !== 1 ) ).toEqual( [ 3, 4 ] )
    }
  } )

  it('a failed write keeps the good ones; what it left is deleted before them', async () => {
    const storage = new MemoryStorage()
    const mgr = manager( storage, 2 )
    await persist( mgr, [ 1, 2 ] )
    const write = storage.write.bind( storage )
    storage.write = async ( p, c ) => { if( p.endsWith('latest.json') ) throw new Error('disk full'); await write( p, c ) }
    for( const t of [ 3, 4 ] ){
      mgr.onTick( t, at( t ), ctx )
      await expect( mgr.persistNow( at( t ) ) ).rejects.toThrow('disk full')
    }
    expect( kept( storage ) ).toEqual( [ 1, 2, 3, 4 ] )
    expect( ( await manager( storage, 2 ).loadLatestFromStorage() )!.tick ).toBe( 2 )

    storage.write = write
    await persist( mgr, [ 5 ] )
    expect( kept( storage ) ).toEqual( [ 2, 5 ] )
  } )

  it('the mind is saved when kept.json cannot be written or an old one deleted, which is tried again', async () => {
    const storage = new MemoryStorage()
    const mgr = manager( storage, 1 )
    const write = storage.write.bind( storage ), del = storage.delete.bind( storage )
    storage.write  = async ( p, c ) => { if( p.endsWith('kept.json') ) throw new Error('no'); await write( p, c ) }
    storage.delete = async () => { throw new Error('no') }
    await persist( mgr, [ 1, 2 ] )
    expect( kept( storage ) ).toEqual( [ 1, 2 ] )
    expect( ( await manager( storage, 1 ).loadLatestFromStorage() )!.tick ).toBe( 2 )
    storage.delete = del
    await persist( mgr, [ 3 ] )
    expect( kept( storage ) ).toEqual( [ 3 ] )
  } )

  it('one persist at a time: a slow one cannot leave the pointer on an older snapshot', async () => {
    const storage = new MemoryStorage()
    const write = storage.write.bind( storage )
    storage.write = async ( p, c ) => { if( p.includes('snapshot-00000001') ) await new Promise( r => setTimeout( r, 20 ) ); await write( p, c ) }
    const mgr = manager( storage, 1 )
    mgr.onTick( 1, at( 1 ), ctx )
    mgr.onTick( 2, at( 2 ), ctx )
    await mgr.persistNow( at( 2 ) )
    expect( JSON.parse( await storage.read('/snaps/latest.json') ).tick ).toBe( 2 )
    expect( kept( storage ) ).toEqual( [ 2 ] )
  } )

  it('a storage that cannot delete keeps every one and is given no kept.json', async () => {
    const storage = new MemoryStorage()
    const { files } = storage
    const noDelete: StorageAdapter = {
      write: storage.write.bind( storage ), read: storage.read.bind( storage ),
      readBytes: storage.readBytes.bind( storage ), exists: storage.exists.bind( storage ),
    }
    await persist( manager( noDelete, 1 ), [ 1, 2, 3 ] )
    expect( kept( storage ) ).toEqual( [ 1, 2, 3 ] )
    expect( files.has('/snaps/kept.json') ).toBe( false )
  } )
} )
