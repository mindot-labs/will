// ─────────────────────────────────────────────────────────────
// tests/unit/kinds.are-learned.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * A mind learns what the things in its world are, from nothing (ONTOLOGY §4.2).
 *
 * Two worlds, one suite. Nothing about either is declared to the mind or named in its
 * code: what a word means it works out from what it is told, keeps as beliefs, and can
 * take back. Whether a referent is someone or something is one of those things, and it
 * decides what can be done with it and who counts as company.
 *
 * What was wrong (read in the code and then driven, 2026-12-11): that was fixed at first
 * sight by the sense something arrived through, and everything only heard about was
 * someone. A valve a person mentioned was offered `reach-out` and `greet`, and a mind
 * among nothing but instruments counted itself in company.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { KnownEntityTracker, type KnownEntity } from '#faculties/known.entity.tracker'
import { SocialPerception } from '#faculties/social.perception'
import { MINDS_EVIDENCE, conceptIdOf, mindsOf, mintReferentId, type Concept, type MindsBy } from '#cognition/social.identity'
import { isOfKind, IS } from '#faculties/semantic.engine/types'
import { DefaultStateManager } from '#core/state.manager'
import { clearCompletionSource } from '#core/completion.recorder'
import { createContext } from '#core/utils'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import type { EntityInput } from '#core/types'
import { entryOf, section, wholeMind } from './helpers/whole.mind'

type Told = NonNullable<ExecutiveOutputFull['knownEntityUpdates']>

// ── Two worlds ────────────────────────────────────────────────

interface World {
  id:        string
  /** Someone who speaks, what they are, and another of their kind who is only spoken of. */
  who:       { at: string; name: string; kind: string; fellow: string }
  /** Something a sense other than hearing meets. */
  sensed:    { at: string; name: string; kind: string }
  /** Something spoken of and never met, something true of it, and another of its kind. */
  heard:     { name: string; kind: string; fact: string; other: string; otherSaid: string }
  /** What is so of all of that kind. */
  ofAll:     string
  /** How the someone stands to the thing spoken of. */
  stands:    { relation: string; says: string }
}

const WORLDS: World[] = [
  {
    id:     'greenhouse',
    who:    { at: 'web:ines', name: 'Ines', kind: 'gardener', fellow: 'Bram' },
    sensed: { at: 'probe:7',  name: 'the fern bed probe', kind: 'moisture probe' },
    heard:  { name: 'the main valve', kind: 'valve', fact: 'sticks in the cold', other: 'the south valve', otherSaid: ' Valve ' },
    ofAll:  'have to be opened by hand',
    stands: { relation: 'looks after', says: 'oils it every Monday' },
  },
  {
    id:     'inn',
    who:    { at: 'web:otto', name: 'Otto', kind: 'innkeeper', fellow: 'Greta' },
    sensed: { at: 'lamp:2',   name: 'the hall lamp', kind: 'oil lamp' },
    heard:  { name: 'the blue chamber', kind: 'guest chamber', fact: 'faces the orchard', other: 'the attic', otherSaid: 'Guest  Chamber' },
    ofAll:  'are locked until three',
    stands: { relation: 'sleeps in', says: 'moved there in spring' },
  },
]

/** The two abilities a host declares: what is asked is only which of them is offered on what. */
const ABILITIES = [ { name: 'salute', binds: 'someone' as const }, { name: 'operate', binds: 'something' as const } ]

/** A mind dropped into a world, and what the tests ask of it. */
function drop( world: string ){
  const told = new Map<string, Partial<ExecutiveOutputFull>>()
  let willed: ExecutiveOutputFull['actions'] | undefined
  const w = wholeMind( world, asked => asked.includes('Active Conversation') ? [ ...told ].find( ( [ said ] ) => asked.includes( said ) )?.[ 1 ] ?? {}
                                     : { actions: willed }, [], { allowedGenericEffectors: ABILITIES } )
  const bus      = ( w.simulation.orchestrator as never as { _bus: { publish( e: unknown ): void } } )._bus
  const entities = (): EntityInput[] => [ ...( w.simulation.stateManager.snapshot() as never as { entities: Map<string, EntityInput> } ).entities.values() ]
  const ofType   = ( type: string ) => entities().filter( e => e.type === type ).map( e => e.metadata as Record<string, unknown> )
  const dossier  = ( name: string ) => ofType('known-entity').find( m => m['name'] === name )
  const now      = () => w.seen.findLast( p => p.includes('then, ') ) ?? ''
  let turns = 0
  return {
    ...w, ofType, dossier, now,
    kinds: () => entities().filter( e => e.type === 'concept').map( e => ( { id: e.id, ...( e.metadata as object ) } ) as Concept ),
    /** The mind hears something, and this is what it takes from it. */
    learns: async ( output: Partial<ExecutiveOutputFull> ) => {
      const said = `turn ${ ++turns }.`
      told.set( said, output )
      await w.talk( said )
      await w.simulation.step( 4 )
      // The next thing the model is asked, whichever focus asks it: one mind, one prompt.
      await w.talk( `then, ${ ++turns }` )
      await w.simulation.step( 1 )
    },
    /** The mind means to do this, toward that. */
    wills: async ( type: string, target: string ) => {
      willed = [ { type, target, reasoning: 'r', expectedOutcome: 'o' } ]
      const open = () => ofType('affordance').some( a => a['schema'] === type && a['targetEntityId'] === dossier( target )!['keid'] )
      for( let i = 0; i < 40 && !open(); i++ ) await w.simulation.step( 1 )
      return open()
    },
    meets: async ( domain: string, at: string, speakerName: string ) => {
      bus.publish( { type: `senses.${ domain }.percept`, version: 1, sourceEngine: 'test', salience: 0.6,
        payload: { domain, sourceEntityId: at, raw: { speakerName } } } )
      await w.simulation.step( 4 )
    },
    /** What is offered toward it, now. */
    offered: ( name: string ) => [ ...new Set( ofType('affordance').filter( m => m['targetEntityId'] === dossier( name )?.['keid'] ).map( m => m['schema'] as string ) ) ]
      .filter( s => [ 'reach-out', 'salute', 'operate' ].includes( s ) ).sort(),
    line:    ( name: string ) => entryOf( section( now(), 'Who and What I Know'), name ),
    kindsShown: () => section( now(), 'Kinds I Know'),
    company: () => w.simulation.stateManager.snapshot().metrics.get('social.active_agents'),
  }
}

afterEach( () => WORLDS.forEach( w => clearCompletionSource( w.id ) ) )

describe.each( WORLDS )( 'dropped into the $id, with nothing declared', world => {
  const { who, sensed, heard, ofAll, stands } = world

  it('something spoken of is not settled, then is what the mind works out it is, and so is the next of its kind', async () => {
    const m = drop( world.id )
    await m.simulation.step( 4 )
    expect( m.kinds() ).toEqual( [] )
    expect( m.seen.join('\n') ).not.toContain('Kinds I Know')

    // Heard of, and what it is called. Nothing is offered on it, and it is no company.
    await m.learns( { knownEntityUpdates: [ { keid: heard.name, is: [ heard.kind ], learned: [ heard.fact ] } ] } )
    expect( m.dossier( heard.name ) ).toMatchObject( { encounterCount: 0 } )
    expect( mindsOf( m.dossier( heard.name ) ) ).toBeUndefined()
    expect( m.offered( heard.name ) ).toEqual( [] )
    expect( m.company() ).toBe( 0 )
    expect( m.line( heard.name ) ).toContain(`- ${ heard.name } (someone or something — I have not settled which) — what they are: ${ heard.kind } (confidence: 60%)`)
    expect( m.line( heard.name ) ).toContain(`- ${ heard.fact } (confidence: `)

    // It works out what those are.
    await m.learns( { knownEntityUpdates: [ { keid: heard.kind, minds: false, learned: [ ofAll ] } ] } )
    expect( m.kinds() ).toEqual( [ { id: conceptIdOf( heard.kind ), name: heard.kind, minds: false } ] )
    expect( m.dossier( heard.name ) ).toMatchObject( { minds: false, mindsBy: 'kind' } )
    expect( m.offered( heard.name ) ).toEqual( [ 'operate' ] )
    expect( m.line( heard.name ) ).toContain(`- ${ heard.name } (something) — what it is: ${ heard.kind } (confidence: 60%)`)
    expect( m.kindsShown() ).toContain(`- ${ heard.kind } (something)\n  what I know of them:\n  - ${ ofAll } (confidence: `)
    // Nobody stands behind the kind's word: it is an idea, and has no dossier to act on.
    expect( m.dossier( heard.kind ) ).toBeUndefined()

    // The next of them is placed by the word alone, however it is written.
    await m.learns( { knownEntityUpdates: [ { keid: heard.other, is: [ heard.otherSaid ] } ] } )
    expect( m.kinds() ).toHaveLength( 1 )
    expect( m.dossier( heard.other ) ).toMatchObject( { minds: false, mindsBy: 'kind' } )
    expect( m.offered( heard.other ) ).toEqual( [ 'operate' ] )
    expect( m.company() ).toBe( 0 )
  } )

  it('whoever speaks is someone, and another of their kind when the mind says they all are', async () => {
    const m = drop( world.id )
    await m.meets( 'audition', who.at, who.name )
    expect( m.dossier( who.name ) ).toMatchObject( { minds: true, mindsBy: 'voice' } )
    expect( m.company() ).toBe( 1 )

    await m.learns( { knownEntityUpdates: [ { keid: who.name, is: [ who.kind ] }, { keid: who.fellow, is: who.kind as never } ] } )
    // One of them being someone does not make the next so: the mind has not said it.
    expect( m.kinds() ).toEqual( [ { id: conceptIdOf( who.kind ), name: who.kind } ] )
    expect( mindsOf( m.dossier( who.fellow ) ) ).toBeUndefined()
    expect( m.company() ).toBe( 1 )

    await m.learns( { knownEntityUpdates: [ { keid: who.kind, minds: true } ] } )
    expect( m.dossier( who.fellow ) ).toMatchObject( { minds: true, mindsBy: 'kind', encounterCount: 0 } )
    expect( m.offered( who.fellow ) ).toEqual( [ 'reach-out', 'salute' ] )
    expect( m.line( who.name ) ).toContain(`- ${ who.name } (someone) — what they are: ${ who.kind }`)
    expect( m.company() ).toBe( 2 )
  } )

  it('what a sense meets is something, whatever it is of', async () => {
    const m = drop( world.id )
    await m.meets( 'vision', sensed.at, sensed.name )
    await m.learns( { knownEntityUpdates: [ { keid: sensed.name, is: [ sensed.kind ] } ] } )
    expect( m.dossier( sensed.name ) ).toMatchObject( { minds: false, mindsBy: 'sense' } )
    // Where it came from says nothing of its kind: an owl is seen before it speaks.
    expect( m.kinds() ).toEqual( [ { id: conceptIdOf( sensed.kind ), name: sensed.kind } ] )
    expect( m.offered( sensed.name ) ).toEqual( [ 'operate' ] )
    expect( m.company() ).toBe( 0 )
  } )

  it('what is offered is only what comes to mind: an act it means to do is open to it all the same', async () => {
    const m = drop( world.id )
    await m.meets( 'vision', sensed.at, sensed.name )
    await m.learns( { knownEntityUpdates: [ { keid: heard.name, feeling: 0.4 } ] } )
    expect( [ sensed.name, heard.name ].map( m.offered ) ).toEqual( [ [ 'operate' ], [] ] )
    for( const toward of [ sensed.name, heard.name ] ){
      expect( await m.wills( 'salute', toward ), toward ).toBe( true )
    }
  } )

  it('how one stands to another is on the line of each, from where they stand', async () => {
    const m = drop( world.id )
    await m.meets( 'audition', who.at, who.name )
    await m.learns( { knownEntityUpdates: [ { keid: heard.name, is: [ heard.kind ] } ] } )
    await m.learns( { newBeliefs: [ { statement: stands.says, category: 'world_fact', confidence: 0.7, evidence: 'single_observation', tags: [],
      about: [ who.name, heard.name ], relation: stands.relation } ] } )
    expect( m.held().find( b => b.relation === stands.relation )!.about ).toEqual( [ m.dossier( who.name )!['keid'], m.dossier( heard.name )!['keid'] ] )
    expect( m.line( who.name ) ).toContain(`\n  - ${ stands.relation } ${ heard.name }: ${ stands.says } (confidence: `)
    expect( m.line( heard.name ) ).toContain(`\n  - ${ who.name }: ${ stands.says } (confidence: `)
  } )
} )

it('no word of either world is in the mind\'s own code', () => {
  const files = ( dir: string ): string[] => readdirSync( dir ).flatMap( n => {
    const full = join( dir, n )
    return statSync( full ).isDirectory() ? files( full ) : full.endsWith('.ts') ? [ full ] : []
  } )
  const strings = files( join( process.cwd(), 'src') ).flatMap( f => {
    const code = readFileSync( f, 'utf8').replace( /\/\*[\s\S]*?\*\//g, '').replace( /(^|[^:])\/\/[^\n]*/g, '$1')
    return ( code.match( /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g ) ?? [] ).map( s => [ f, s.toLowerCase() ] as const )
  } )
  expect( strings.length ).toBeGreaterThan( 1000 )
  for( const w of WORLDS )
    for( const kind of [ w.who.kind, w.sensed.kind, w.heard.kind ] )
      expect( strings.filter( ( [ , s ] ) => new RegExp( `\\b${ kind }s?\\b` ).test( s ) ), kind ).toEqual( [] )
} )

// ── One tracker, and the beliefs it reads ─────────────────────

const ctx  = createContext('sim', 'run', 42 )
const VALVE = mintReferentId('the main valve'), INES = mintReferentId('web:ines')

/** A tracker over a state it writes to itself, as its ticks would go. `beliefs` are what it holds. */
function tracking( saved: EntityInput[] = [] ){
  const sm = new DefaultStateManager()
  sm.applyCommands( { set: saved } )
  const t = new KnownEntityTracker()
  let at  = 0
  const self = {
    sm,
    tell:  ( ...told: Told ) => { for( const u of told ) t.onCognitiveEvent( { type: 'known.entity.learned', salience: 0.4, payload: u } as never ) },
    meet:  ( domain: string, at: string, name?: string ) => t.onCognitiveEvent( { type: `senses.${ domain }.percept`, salience: 0.5,
      payload: { domain, sourceEntityId: at, raw: name ? { speakerName: name } : {} } } as never ),
    /** Hold that something is of a kind; `drop` it again. */
    hold:  ( keid: string, kind: string, confidence = 0.7 ) => sm.applyCommands( { set: [ { id: `is-${ keid }-${ kind }`, type: 'belief',
      metadata: { statement: isOfKind( kind ), category: 'world_fact', about: [ keid, conceptIdOf( kind ) ], relation: IS, confidence, lastUpdatedAt: at } } ] } ),
    drop:  ( keid: string, kind: string ) => sm.applyCommands( { delete: [ `is-${ keid }-${ kind }` ] } ),
    ticks: async ( n = 1 ) => {
      for( let i = 0; i < n; i++ ){
        const { commands } = await t.react( 1000 as never, ++at as never, { ...sm.snapshot(), tick: at } as never, ctx )
        sm.applyCommands( commands! )
      }
    },
    of:    ( ref: string ): KnownEntity => t.getDossier( ref )!,
    kind:  ( word: string ) => sm.snapshot().entities.get( conceptIdOf( word ) )?.metadata as Partial<Concept> | undefined,
  }
  return self
}

describe('whether it is someone: the strongest evidence for it', () => {

  /** How each kind of evidence comes to a referent, saying that it is someone or something. */
  const GIVE: Record<MindsBy, ( t: ReturnType<typeof tracking>, minds: boolean ) => void> = {
    sense:   t => t.meet('vision', 'web:x', 'X'),
    kind:    ( t, minds ) => { t.tell( { keid: 'web:x', name: 'X', is: [ 'owl' ] }, { keid: 'owl', minds } ); t.hold( mintReferentId('web:x'), 'owl') },
    voice:   t => t.meet('audition', 'web:x', 'X'),
    verdict: ( t, minds ) => t.tell( { keid: 'web:x', name: 'X', minds } ),
  }
  /** What each can say: a sense only that it is something, a voice only that it is someone. */
  const SAYS: Record<MindsBy, boolean[]> = { sense: [ false ], kind: [ true, false ], voice: [ true ], verdict: [ true, false ] }

  const pairs = MINDS_EVIDENCE.flatMap( ( weak, i ) => MINDS_EVIDENCE.slice( i + 1 ).flatMap( strong =>
    SAYS[ weak ].flatMap( w => SAYS[ strong ].filter( s => s !== w ).map( s => [ weak, w, strong, s ] as const ) ) ) )

  it('asks of every pair that can disagree', () => expect( pairs ).toHaveLength( 7 ) )

  it.each( pairs )( '%s (%s) never unsettles %s (%s), whichever came first', async ( weak, w, strong, s ) => {
    for( const order of [ [ [ weak, w ], [ strong, s ] ], [ [ strong, s ], [ weak, w ] ] ] as const ){
      const t = tracking()
      for( const [ by, minds ] of order ){ GIVE[ by ]( t, minds ); await t.ticks( 2 ) }
      expect( t.of('web:x') ).toMatchObject( { minds: s, mindsBy: strong } )
    }
  } )

  it('a verdict is taken back by the next verdict', async () => {
    const t = tracking()
    t.meet('audition', 'web:x', 'X'); await t.ticks()
    for( const minds of [ false, true, false ] ){
      t.tell( { keid: 'X', minds } ); await t.ticks()
      expect( t.of('web:x').minds ).toBe( minds )
    }
  } )

  it('two records found to be one keep what was settled on the stronger evidence', async () => {
    for( const said of [ [ 'web:x', 'web:y' ], [ 'web:y', 'web:x' ] ] ){
      const t = tracking()
      t.meet('audition', 'web:x', 'X'); t.tell( { keid: 'web:y', name: 'Y', minds: false } ); await t.ticks()
      t.tell( { keid: said[ 0 ]!, sameAs: said[ 1 ]! } ); await t.ticks()
      expect( t.of('web:x') ).toMatchObject( { minds: false, mindsBy: 'verdict' } )
      expect( t.of('web:y').keid ).toBe( t.of('web:x').keid )
    }
  } )
} )

describe('a kind, and what is of it', () => {

  it('is never settled by what is of it: some helpers are someone, and the next is a trolley', async () => {
    const t = tracking()
    const TROLLEY = mintReferentId('the trolley')
    t.meet('audition', 'web:ines', 'Ines')
    t.tell( { keid: 'Ines', is: [ 'helper' ] }, { keid: 'Bram', is: [ 'helper' ], minds: true }, { keid: 'the trolley', is: [ 'helper' ] } )
    for( const id of [ INES, mintReferentId('bram'), TROLLEY ] ) t.hold( id, 'helper')
    await t.ticks( 2 )
    expect( t.kind('helper') ).toEqual( { name: 'helper' } )
    expect( t.of( TROLLEY ).minds ).toBeUndefined()
  } )

  it('the mind can take back what it said of one, and of all of them', async () => {
    const t = tracking()
    t.tell( { keid: 'the caller', is: [ 'owl' ] }, { keid: 'owl', minds: true } ); t.hold( mintReferentId('the caller'), 'owl')
    for( const minds of [ true, false, true ] ){
      t.tell( { keid: 'owl', minds } ); await t.ticks( 2 )
      expect( t.of( mintReferentId('the caller') ) ).toMatchObject( { minds, mindsBy: 'kind' } )
    }
  } )

  it('that no longer says leaves a thing as it was met, or not settled', async () => {
    const t = tracking()
    t.meet('vision', 'cam:1', 'the post')
    t.tell( { keid: 'the post', is: [ 'owl' ] }, { keid: 'the caller', is: [ 'owl' ] }, { keid: 'owl', minds: true } )
    const ids = [ mintReferentId('cam:1'), mintReferentId('the caller') ]
    ids.forEach( id => t.hold( id, 'owl') )
    await t.ticks( 2 )
    expect( ids.map( id => t.of( id ).minds ) ).toEqual( [ true, true ] )
    ids.forEach( id => t.drop( id, 'owl') )
    await t.ticks( 2 )
    expect( ids.map( id => [ t.of( id ).minds, t.of( id ).mindsBy, t.of( id ).is ] ) ).toEqual( [ [ false, 'sense', undefined ], [ undefined, undefined, undefined ] ] )
  } )

  it('the surest of its kinds that says anything is the one that places it', async () => {
    const t = tracking()
    t.tell( { keid: 'the main valve', is: [ 'nuisance', 'owl', 'fitting' ] }, { keid: 'owl', minds: true }, { keid: 'fitting', minds: false } )
    t.hold( VALVE, 'nuisance', 0.9 ); t.hold( VALVE, 'owl', 0.3 ); t.hold( VALVE, 'fitting', 0.6 )
    await t.ticks( 2 )
    expect( t.of( VALVE ).is ).toEqual( [ [ 'nuisance', 0.9 ], [ 'fitting', 0.6 ], [ 'owl', 0.3 ] ].map( ( [ w, confidence ] ) => ( { concept: conceptIdOf( w as string ), confidence } ) ) )
    expect( t.of( VALVE ).minds ).toBe( false )
  } )

  it('another word for a kind is the same kind, whatever was held under it', async () => {
    const t = tracking()
    t.tell( { keid: 'the main valve', is: [ 'tap' ] }, { keid: 'tap', minds: false } ); t.hold( VALVE, 'tap')
    t.tell( { keid: 'the south valve', is: [ 'stopcock' ] } ); t.hold( mintReferentId('the south valve'), 'stopcock')
    await t.ticks( 2 )
    expect( t.of( mintReferentId('the south valve') ).minds ).toBeUndefined()
    t.tell( { keid: 'stopcock', sameAs: 'Tap' } ); await t.ticks( 2 )
    expect( [ t.kind('stopcock'), t.kind('tap') ] ).toEqual( [ { name: 'stopcock', minds: false }, undefined ] )
    expect( [ VALVE, mintReferentId('the south valve') ].map( id => [ t.of( id ).is![ 0 ]!.concept, t.of( id ).minds ] ) )
      .toEqual( [ [ conceptIdOf('stopcock'), false ], [ conceptIdOf('stopcock'), false ] ] )
    // And it stays so for the next thing called by the old word, and after a restart.
    const again = tracking( [ ...t.sm.snapshot().entities.values() ] )
    for( const mind of [ t, again ] ){
      mind.tell( { keid: 'the third', is: [ 'tap' ] } ); await mind.ticks()
      expect( mind.kind('tap') ).toBeUndefined()
    }
  } )

  it('is let go soon after the last belief about it, and not while its first is on the way', async () => {
    const t = tracking()
    t.meet('audition', 'web:ines', 'Ines'); t.hold( INES, 'gardener'); t.tell( { keid: 'Ines', is: [ 'gardener' ] } ); await t.ticks( 2 )
    t.tell( { keid: 'the main valve', is: 'valve' as never } ); await t.ticks( 3 )
    expect( t.kind('valve') ).toEqual( { name: 'valve' } )          // said, and its belief not here yet
    t.hold( VALVE, 'valve'); await t.ticks()
    // Its last belief went a while ago, and it is said again: the new one is on the way.
    t.drop( VALVE, 'valve'); await t.ticks( 5 )
    t.tell( { keid: 'the main valve', is: [ 'valve' ] } ); await t.ticks( 3 )
    expect( t.kind('valve') ).toEqual( { name: 'valve' } )
    t.hold( VALVE, 'valve'); await t.ticks( 9 )
    expect( t.kind('valve') ).toBeDefined()
    t.drop( VALVE, 'valve'); await t.ticks( 4 )
    expect( t.kind('valve'), 'as long as the first time').toBeDefined()
    await t.ticks( 2 )
    expect( t.kind('valve') ).toBeUndefined()
    expect( t.kind('gardener') ).toBeDefined()
  } )

  it('is let go when nothing ever comes of it: taken back in the same breath, or saved with nothing left about it', async () => {
    const t = tracking( [ { id: conceptIdOf('ferry'), type: 'concept', metadata: { name: 'ferry' } } ] )
    t.tell( { keid: 'the main valve', is: [ 'rose' ], isNot: [ 'rose' ] } ); await t.ticks( 6 )
    expect( [ t.kind('rose'), t.kind('ferry') ] ).toEqual( [ undefined, undefined ] )
  } )

  it('is never the same as somebody', async () => {
    const t = tracking()
    t.meet('audition', 'web:ines', 'Ines'); t.tell( { keid: 'the caller', is: [ 'gardener' ] } ); await t.ticks()
    t.tell( { keid: 'gardener', sameAs: 'Ines' } ); await t.ticks()
    expect( t.sm.getEntity(`kea-${ conceptIdOf('Ines') }`) ).toBeUndefined()
  } )

  it('is known by its word and by no other\'s', () => {
    expect( conceptIdOf(' Guest  Chamber ') ).toBe('co:guest chamber')
    expect( conceptIdOf('liquid') ).not.toBe( conceptIdOf('costarring') )      // one, while the id was a hash of the word
  } )

  it('a word that is somebody\'s name means them', async () => {
    const t = tracking()
    t.meet('audition', 'web:r', 'Robin'); t.tell( { keid: 'the one on the fence', is: [ 'robin' ] } ); await t.ticks()
    t.tell( { keid: 'Robin', minds: false } ); await t.ticks()
    expect( t.of('web:r').minds ).toBe( false )
    expect( t.kind('robin') ).toEqual( { name: 'robin' } )
  } )
} )

describe('what was saved before a kind was learned', () => {
  it('is read as it was meant, and the evidence for it ranked as ever', async () => {
    const old = ( keid: string, kind: string, over: object = {} ): EntityInput =>
      ( { id: `ke-${ keid }`, type: 'known-entity', metadata: { keid, name: keid, kind, encounterCount: 2, familiarity: 0.5, handles: [ { keid: 'web:r', kind: 'room' } ], ...over } } )
    const t = tracking( [ old('Ines', 'sentient'), old('the post', 'thing'), old('Bram', 'sentient', { encounterCount: 0 } ) ] )
    // A room's id never meant who was met in it, so this is about nobody.
    t.tell( { keid: 'web:r', minds: false } ); await t.ticks()
    expect( [ 'Ines', 'the post', 'Bram' ].map( k => [ t.of( k ).minds, t.of( k ).mindsBy ] ) ).toEqual( [ [ true, 'voice' ], [ false, 'sense' ], [ undefined, undefined ] ] )
    expect( t.sm.getEntity('ke-Ines')!.metadata!['handles'] ).toEqual( [ { keid: 'web:r', private: false } ] )
  } )
} )

describe('something it keeps meeting and cannot place', () => {
  it('is something to get to know, and not someone', async () => {
    const t = tracking()
    for( let i = 0; i < 5; i++ ){ t.meet('vision', 'cam:1'); t.meet('audition', 'web:x'); await t.ticks() }
    const wants = [ 'cam:1', 'web:x' ].map( at => t.sm.getEntity(`curiosity-${ mintReferentId( at ) }`)?.metadata!['goalDescription'] )
    expect( wants ).toEqual( [ 'Get to know something I keep encountering', 'Get to know someone I keep encountering' ] )
  } )
} )

describe('knowing what a thing is, is most of knowing it', () => {
  it('for something, and one fact like any other for someone', async () => {
    const t = tracking()
    t.meet('vision', 'cam:1'); t.meet('audition', 'web:x'); await t.ticks()
    const [ thing, person ] = [ t.of('cam:1'), t.of('web:x') ]
    expect( [ thing.resolutionConfidence, person.resolutionConfidence ] ).toEqual( [ 0.05, 0.05 ] )
    t.tell( { keid: 'cam:1', is: [ 'parcel' ] }, { keid: 'web:x', is: [ 'guest' ] } )
    t.hold( thing.keid, 'parcel'); t.hold( person.keid, 'guest'); await t.ticks( 2 )
    expect( thing.resolutionConfidence ).toBeCloseTo( 0.65 )
    expect( person.resolutionConfidence ).toBeCloseTo( 0.15 )
  } )

  it('and one it can say the kind of is not let go as a blip', async () => {
    const faded = ( keid: string ): EntityInput => ( { id: `ke-${ keid }`, type: 'known-entity', metadata: { keid, minds: true, mindsBy: 'voice', familiarity: 0.02, encounterCount: 1, resolutionConfidence: 0.1 } } )
    const t = tracking( [ faded('ke:a'), faded('ke:b') ] )
    t.tell( { keid: 'ke:a', is: [ 'guest' ] } ); t.hold('ke:a', 'guest'); await t.ticks( 2 )
    expect( [ t.of('ke:a'), t.of('ke:b') ].map( Boolean ) ).toEqual( [ true, false ] )
  } )
} )

describe('company is those with minds', () => {
  it('and neither instruments, nor what is not settled', async () => {
    const met  = ( id: string, over: object ): EntityInput => ( { id: `ke-${ id }`, type: 'known-entity', metadata: { keid: id, ...over } } )
    const count = async ( ...set: EntityInput[] ) => {
      const sm = new DefaultStateManager(); sm.applyCommands( { set } )
      const { commands } = await new SocialPerception().react( 1000 as never, 1 as never, sm.snapshot(), ctx )
      return commands!.metrics!.find( ( [ k ]: [ string, number ] ) => k === 'social.active_agents')![ 1 ]
    }
    expect( await count( met('a', { minds: true } ), met('b', { minds: false } ), met('c', {} ) ) ).toBe( 1 )
    // As they were saved before: someone met, someone only heard of, a thing.
    expect( await count( met('a', { kind: 'sentient', encounterCount: 2 } ), met('b', { kind: 'sentient', encounterCount: 0 } ), met('c', { kind: 'thing', encounterCount: 3 } ) ) ).toBe( 1 )
    // What a host puts there itself, under its own word, is company as before.
    expect( await count( { id: 'g', type: 'agent', metadata: {} } ) ).toBe( 1 )
  } )
} )
