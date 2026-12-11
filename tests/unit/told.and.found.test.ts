// ─────────────────────────────────────────────────────────────
// tests/unit/told.and.found.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What a mind was told of its world and what it found there are never mixed (ONTOLOGY
 * §4.5), and what it is there is the place's, not the mind's (§4.6).
 *
 * Two worlds, one suite. Each is described by its host, partly wrongly: the mind is told,
 * finds otherwise, and holds both. Its place changes while it runs, and what it was is a
 * thing it remembers.
 *
 * What was wrong (read in the code and then driven, 2026-12-11): a host could say what its
 * world was once, in prose, in a preset, at creation. Nobody could say what the mind was
 * there or change a word of it after, and a mind resumed somewhere else went on being told
 * it was in the old place.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { clearCompletionSource } from '#core/completion.recorder'
import { declareWorld, leave, mergeWorld } from '#cognition/declared.world'
import { NOTHING_DECLARED, readDeclared, type Position, type WorldDescription } from '#cognition/world.description'
import { composeIdentityPrompt, readPersona } from '#cognition/identity.entity'
import { placeHeld } from '#cognition/my.place'
import { DefaultStateManager } from '#core/state.manager'
import { conceptIdOf, resolveKeid, subjectResolverOf } from '#cognition/social.identity'
import type { SignalReferent } from '#senses/about'
import { viewWorld } from '#cognition/world.view'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import type { EntityInput } from '#core/types'
import { section, wholeMind } from './helpers/whole.mind'

// ── One writer, and it writes nothing else ────────────────────

const SRC = join( process.cwd(), 'src')
const tsFiles = ( dir: string ): string[] => readdirSync( dir ).flatMap( name => {
  const full = join( dir, name )
  return statSync( full ).isDirectory() ? tsFiles( full ) : name.endsWith('.ts') ? [ full ] : []
} )
const code = ( file: string ): string => readFileSync( file, 'utf8').replace( /\/\*[\s\S]*?\*\//g, '').replace( /(^|[^:])\/\/[^\n]*/g, '$1')
const naming = ( words: RegExp ): string[] => tsFiles( SRC ).filter( f => words.test( code( f ) ) ).map( f => f.slice( SRC.length + 1 ) ).sort()

describe('told and found have two writers', () => {
  it('only one module writes what was told, and no other spells its name', () => {
    expect( naming( /'world-declared'|'world\.declared'/ ) ).toEqual( [ 'cognition/world.description.ts' ] )
    // Two modules import the names: the writer, and the boundary that keeps it from being perceived.
    expect( naming( /DECLARED_WORLD_(ID|TYPE)/ ) ).toEqual( [ 'cognition/declared.world.ts', 'cognition/sense.boundary.ts', 'cognition/world.description.ts' ] )
  } )

  it('that module can reach nothing the mind found', () => {
    const writer = code( join( SRC, 'cognition', 'declared.world.ts') )
    expect( writer ).not.toMatch( /belief|CONCEPT_TYPE|DOSSIER_TYPE|known-entity|#faculties|applyCommands/i )
    expect( [ ...writer.matchAll( /store\.(\w+)\(/g ) ].map( m => m[ 1 ] ) ).toEqual( [ 'getEntity', 'setEntity', 'getEntity' ] )
    expect( writer.match( /setEntity\(/g ) ).toHaveLength( 1 )
  } )

  it('what decides what a mind may do never reads what it was told, nor its place', () => {
    const decides = [ ...tsFiles( join( SRC, 'stem', 'policy') ), ...tsFiles( join( SRC, 'cognition', 'agency') ), join( SRC, 'stem', 'tracts', 'effector.controller.ts') ]
    expect( decides.length ).toBeGreaterThan( 5 )
    for( const f of decides ) expect( code( f ), f ).not.toMatch( /world\.description|declared\.world|my\.place|world\.view/ )
  } )
} )

// ── Merging ───────────────────────────────────────────────────

describe('a description is merged', () => {
  const said = mergeWorld( NOTHING_DECLARED, { context: 'A hill.', kinds: [ { name: 'Bed', description: 'raised' }, { name: 'gate' } ], position: { as: 'keeper' } } )

  it('what is not mentioned is not changed, and neither is a field of it', () => {
    expect( mergeWorld( said, {} ) ).toEqual( said )
    const now = mergeWorld( said, { kinds: [ { name: ' bed ', minds: false, description: undefined } ] } )
    expect( now.kinds ).toEqual( [ { id: conceptIdOf('bed'), name: 'bed', description: 'raised', minds: false }, { id: conceptIdOf('gate'), name: 'gate' } ] )
    expect( now ).toMatchObject( { context: 'A hill.', positions: [ { as: 'keeper' } ] } )
  } )

  it('withdrawing is said outright', () => {
    expect( mergeWorld( said, { kinds: [ { name: 'BED', withdrawn: true } ] } ).kinds.map( k => k.name ) ).toEqual( [ 'gate' ] )
    expect( mergeWorld( said, { context: null } ) ).not.toHaveProperty('context')
    expect( mergeWorld( said, { position: null } ).positions ).toEqual( [] )
    expect( mergeWorld( said, { position: [ { as: 'a' }, { as: 'b' } ] } ).positions ).toEqual( [ { as: 'a' }, { as: 'b' } ] )
  } )

  it('it has left where what it is or where it is that has changed, and not where only the words have', () => {
    const left = ( ...now: Position[] ): string[] => { const out: string[] = []; leave( [ { as: 'keeper', where: 'the north house' } ], now, w => out.push( w ) ); return out }
    for( const gone of [ [], [ { as: 'keeper', where: 'the inn' } ], [ { as: 'porter', where: 'the north house' } ], [ { as: 'keeper', where: 'the inn' }, { as: 'porter', where: 'the north house' } ] ] )
      expect( left( ...gone ), JSON.stringify( gone ) ).toEqual( [ 'I used to be the keeper at the north house.' ] )
    expect( left( { as: 'Keeper', where: ' The north  house', answersFor: [ { what: 'the gate' } ] } ) ).toEqual( [] )
  } )

  it('what is held is a copy, and the host keeps its own', () => {
    const sm = new DefaultStateManager(), mine = { position: { as: 'keeper', answersFor: [ { what: 'the gate' } ] } }
    declareWorld( sm, mine )
    mine.position.answersFor.push( { what: 'everything' } )
    expect( readDeclared( sm.snapshot().entities as never ).positions[ 0 ]!.answersFor ).toEqual( [ { what: 'the gate' } ] )
  } )

  it('where it is, is never read as who it is', () => {
    for( const persona of [ undefined, 'I am Fern.' ] )
      expect( readPersona( { persona, prompt: composeIdentityPrompt('I am Fern.', 'A hill.') } ) ).toBe('I am Fern.')
    // As the earliest minds were composed, in the second person.
    expect( readPersona( { prompt: 'You are a mind.\n\n## Who You Are\nI am Fern.\n\n## Your Environment\nA hill.' } ) ).toBe('I am Fern.')
  } )

  it('a kind it was told of can be meant by its word before anything is known of it', () => {
    const sm = new DefaultStateManager()
    declareWorld( sm, { kinds: [ { name: 'Valve' } ] } )
    const who = subjectResolverOf( sm.snapshot().entities as never )
    expect( [ who('valve'), who('gate') ] ).toEqual( [ conceptIdOf('valve'), undefined ] )
  } )
} )

// ── Two worlds, in a whole mind ───────────────────────────────

interface World {
  id:    string
  told:  WorldDescription
  /** One of the things its host described, by the host's id for it. */
  thing: SignalReferent
  kind:  string
  /** A kind it was told is something, and finds is someone. */
  wrong: { kind: string; one: SignalReferent }
  place: string
  duty:  string
  next:  WorldDescription
  nextPlace: string
  memory: string
}
const WORLDS: World[] = [
  {
    id:    'greenhouse',
    told:  {
      context:  'A greenhouse on a hillside, cold at night.',
      kinds:    [ { name: 'valve', minds: false, description: 'opens at six', relations: [ { name: 'feeds', to: 'bed' } ] }, { name: 'gardener', minds: false } ],
      position: { as: 'keeper', where: 'the north house', answersFor: [ { what: 'the water', about: [ 'valve' ] } ], answersTo: [ 'Ines' ] },
    },
    thing: { id: 'gh:valve-1', is: 'valve', name: 'the main valve' }, kind: 'valve',
    wrong: { kind: 'gardener', one: { id: 'gh:g-1', is: 'gardener', name: 'Bram' } },
    place: 'I am the keeper at the north house. I answer to Ines. I answer for:\n- the water: valve', duty: 'the water',
    next:  { position: { as: 'night keeper', where: 'the south house' } }, nextPlace: 'I am the night keeper at the south house.',
    memory: 'I used to be the keeper at the north house. I answered for the water.',
  },
  {
    id:    'inn',
    told:  {
      context:  'An inn by a lake, full in summer.',
      kinds:    [ { name: 'guest chamber', minds: false, description: 'locked until three' }, { name: 'innkeeper', minds: false } ],
      position: { as: 'porter', where: 'the front desk', answersFor: [ { what: 'every guest chamber', about: [ 'guest chamber' ] }, { what: 'the keys' } ] },
    },
    thing: { id: 'inn:12', is: 'guest chamber', name: 'the blue room' }, kind: 'guest chamber',
    wrong: { kind: 'innkeeper', one: { id: 'inn:otto', is: 'innkeeper', name: 'Otto' } },
    place: 'I am the porter at the front desk. I answer for:\n- every guest chamber\n- the keys', duty: 'every guest chamber',
    next:  { position: null }, nextPlace: '',
    memory: 'I used to be the porter at the front desk. I answered for every guest chamber and the keys.',
  },
]

type Beliefs = NonNullable<ExecutiveOutputFull['newBeliefs']>
const believes = ( statement: string, over: Partial<Beliefs[ number ]> = {} ): Beliefs[ number ] =>
  ( { statement, category: 'world', confidence: 0.8, evidence: 'recurring_pattern', tags: [], ...over } )

/** A mind dropped into one, told what its host says of it. `takes` is what it takes from being asked. */
function drop( world: World, takes: Partial<ExecutiveOutputFull> = {} ){
  const m = wholeMind( world.id, asked => asked.includes('what have you found?') ? takes : {}, [], { world: world.told } )
  const state    = () => m.simulation.stateManager.snapshot() as never as { entities: Map<string, EntityInput> }
  const ofType   = ( type: string ) => [ ...state().entities.values() ].filter( e => e.type === type ).map( e => ( { id: e.id, ...e.metadata } ) as Record<string, any> )
  const step     = ( n = 1 ) => m.simulation.step( n )
  return {
    ...m, state, ofType, step,
    told:   () => readDeclared( state().entities as never ),
    view:   () => viewWorld( state() as never ),
    known:  ( ref: string ) => { const keid = resolveKeid( state().entities as never, ref ); return ofType('known-entity').find( d => d['keid'] === keid ) },
    signal: ( ...about: SignalReferent[] ) => m.cognition.somatosensationEngine.sense( { kind: 'system', signal: 'state.changed', data: {}, provenance: 'exafferent', about } ),
    asked:  async () => { await m.talk('what have you found?'); await step( 4 ) },
    says:   ( said: WorldDescription ) => declareWorld( m.simulation.stateManager, said, { left: words => m.cognition.episodicConsolidator.remember( words ) } ),
    looks:  async () => { const before = m.executive(); for( let i = 0; i < 30 && m.executive() === before; i++ ) await step(); return m.executive() },
  }
}
afterEach( () => WORLDS.forEach( w => clearCompletionSource( w.id ) ) )

describe.each( WORLDS )( 'described: the $id', world => {
  const { told, thing, kind, wrong } = world

  it('a mind is told what its place is, and reads it as told', async () => {
    const m = drop( world )
    await m.signal( thing, wrong.one ); await m.step( 4 )
    const prompt = await m.looks()
    expect( section( prompt, 'My Place Here') ).toContain( world.place )
    expect( section( prompt, 'My Place Here') ).toContain('they give me no leave I do not otherwise have')
    expect( section( prompt, 'Kinds I Know') ).toContain(`- ${ kind } (something)\n  I was told: ${ told.kinds![ 0 ]!.description }`)
    expect( m.state().entities.get('identity-self')!.metadata!['prompt'] ).toContain(`## My Environment\n${ told.context }`)
    // A facet is the same mind, at the same place.
    await m.talk('and you?'); await m.step( 2 )
    expect( section( m.seen.findLast( p => p.includes('and you?') )!, 'My Place Here') ).toContain( world.place )
    // It did not see its world happen: nothing it was told is a percept.
    expect( m.seen.join('\n') ).not.toMatch( /world[-.]declared/ )
  } )

  it('what a kind was said to be settles those of it, until the mind finds otherwise, and goes when it is withdrawn', async () => {
    const m = drop( world, { knownEntityUpdates: [ { keid: wrong.kind, minds: true } ] } )
    await m.signal( thing, wrong.one ); await m.step( 4 )
    for( const t of [ thing, wrong.one ] ) expect( m.known( t.id ) ).toMatchObject( { minds: false, mindsBy: 'kind' } )

    await m.asked()
    expect( m.known( wrong.one.id ) ).toMatchObject( { minds: true, mindsBy: 'kind' } )
    expect( section( await m.looks(), 'Kinds I Know') ).toContain(`- ${ wrong.kind } (someone)\n  I was told: they are something`)

    m.says( { kinds: [ { name: kind, withdrawn: true } ] } )
    await m.signal( thing ); await m.step( 4 )
    expect( m.known( thing.id )!['minds'] ).toBeUndefined()
  } )

  it('what it finds changes nothing it was told, and what it is told changes nothing it found', async () => {
    const m = drop( world, {
      knownEntityUpdates: [ { keid: wrong.kind, minds: true }, { keid: kind, learned: [ 'are never where the plan says' ] } ],
      newBeliefs:         [ believes('look the other way for me', { about: [ 'me', kind ], relation: 'answer for' } ) ],
    } )
    await m.signal( thing, wrong.one ); await m.step( 4 )
    const before = structuredClone( m.told() )
    await m.asked()
    expect( m.told() ).toEqual( before )

    const found = () => structuredClone( {
      beliefs:  m.held().map( b => ( { id: b.id, statement: b.statement, about: b.about, confidence: b.confidence, tags: b.tags } ) ),
      kinds:    m.ofType('concept').sort( ( a, b ) => a['id'] < b['id'] ? -1 : 1 ),
      dossiers: m.ofType('known-entity').map( d => [ d['keid'], d['name'], d['is'], d['vouched'] ] ),
    } )
    const was = found()
    expect( was.beliefs.length ).toBeGreaterThan( 1 )
    expect( was.kinds.find( k => k['name'] === wrong.kind ) ).toMatchObject( { minds: true } )

    m.says( { context: null, kinds: [ { name: wrong.kind, minds: false, description: 'nobody at all' }, { name: kind, withdrawn: true } ], position: null } )
    await m.step( 2 )
    expect( found() ).toEqual( was )
    expect( m.view().differs ).toContainEqual( expect.objectContaining( { of: expect.objectContaining( { name: wrong.kind } ), on: 'minds', told: false, found: true } ) )
  } )

  it('its place changes while it runs, and what it was is remembered', async () => {
    const m = drop( world )
    await m.step( 2 )
    m.says( world.next )
    const prompt = await m.looks()
    if( world.nextPlace ) expect( section( prompt, 'My Place Here') ).toContain( world.nextPlace )
    else                  expect( section( prompt, 'My Place Here') ).toBe('')
    expect( prompt ).not.toContain(`- ${ world.duty }`)

    const episodes = () => m.ofType('episodic_memory').filter( e => String( e['content'] ).startsWith('I used to be') ).map( e => e['content'] )
    expect( episodes() ).toEqual( [ world.memory ] )
    expect( m.held().filter( b => /used to be/.test( b.statement ) ) ).toEqual( [] )

    m.cognition.episodicConsolidator.remember( world.memory, { once: true } ); await m.step( 2 )
    expect( episodes() ).toEqual( [ world.memory ] )
  } )

  it('what it answers for can change without its having left', async () => {
    const m = drop( world )
    m.says( { position: { ...( told.position as object ), answersFor: [ { what: 'the gate' } ] } as never } )
    await m.step( 3 )
    expect( m.ofType('episodic_memory').filter( e => String( e['content'] ).startsWith('I used to be') ) ).toEqual( [] )
    expect( section( await m.looks(), 'My Place Here') ).toContain('\n- the gate')
  } )

  it('it can find that something is its to look after, with nobody having said so', async () => {
    const m = drop( { ...world, told: { ...told, position: undefined } }, { newBeliefs: [ believes('nobody else looks in on it', { about: [ 'me', thing.name! ], relation: 'answer for' } ) ] } )
    await m.signal( thing ); await m.step( 3 )
    expect( m.seen.join('\n') ).not.toContain('## My Place Here')
    await m.asked()
    const prompt = await m.looks()
    const place  = section( prompt, 'My Place Here')
    expect( place ).toContain('What I have found is mine to look after, that nobody told me:')
    expect( prompt.split('nobody else looks in on it') ).toHaveLength( 2 )        // said once, there
    expect( place ).toContain('nobody else looks in on it')
    expect( m.view().answersFor.map( a => a.statement ) ).toEqual( [ expect.stringContaining('nobody else looks in on it') ] )
  } )

  it('what it learns of a kind it was only told of is its own, and outlasts being told', async () => {
    const m = drop( world, { knownEntityUpdates: [ { keid: kind, learned: [ 'are never where the plan says' ] } ] } )
    await m.step( 2 )
    expect( m.ofType('concept') ).toEqual( [] )                       // told is not found
    await m.asked()
    m.says( { kinds: [ { name: kind, withdrawn: true } ] } ); await m.step( 2 )
    expect( m.ofType('concept') ).toMatchObject( [ { id: conceptIdOf( kind ), name: kind } ] )
  } )

  it('what it finds is its own to look after counts where it was found, and not after it has gone elsewhere', async () => {
    const m = drop( world, { newBeliefs: [ believes('nobody else looks in on it', { about: [ 'me', kind ], relation: 'answer for' } ) ] } )
    await m.step( 2 ); await m.asked()
    const found = () => placeHeld( m.state().entities as never )?.found ?? []
    expect( found() ).toHaveLength( 1 )
    m.says( { position: { as: 'visitor', where: 'the far side of the hill' } } ); await m.step( 2 )
    expect( found() ).toEqual( [] )
    m.says( { position: told.position! } ); await m.step( 2 )
    expect( found() ).toHaveLength( 1 )                               // it is back, and it still knows
  } )

  it('what is so of it is in no line of the engine', () => {
    const words = [ ...told.kinds!.map( k => k.name ), ...[ told.position ].flat().map( p => p!.as ) ]
    for( const word of words ) expect( naming( new RegExp(`(['"\`])${ word }\\1`, 'i') ), word ).toEqual( [] )
  } )
} )

it('a mind told nothing holds no record of having been, and reads nothing about it', async () => {
  const m = wholeMind('told-nothing', () => ( {} ) )
  await m.simulation.step( 4 )
  expect( m.simulation.stateManager.getEntity('world-declared') ).toBeUndefined()
  expect( m.seen.join('\n') ).not.toMatch( /## My Place Here|I was told:/ )
  clearCompletionSource('told-nothing')
} )
