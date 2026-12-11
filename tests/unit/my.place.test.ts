// ─────────────────────────────────────────────────────────────
// tests/unit/my.place.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What is mine weighs more, and never so much that I miss the rest (ONTOLOGY §4.6, §8.2):
 * the numbers of it, the places it is read, and the ones it is not.
 */

import { describe, it, expect } from 'vitest'
import { DefaultStateManager } from '#core/state.manager'
import { createContext } from '#core/utils'
import { declareWorld } from '#cognition/declared.world'
import { foundHere, leaning, placeHeld, POSITION_LEAN, whatIsMine } from '#cognition/my.place'
import { conceptIdOf } from '#cognition/social.identity'
import { AttentionAllocator } from '#faculties/attention.allocator'
import { WorkingMemory } from '#faculties/working.memory'
import type { EntityInput } from '#core/types'
import type { Position } from '#cognition/world.description'
import { alias, someone } from './helpers/whole.mind'

const BED = 'ke:1', GATE = 'ke:2', INES = 'ke:3'
const KEEPER: Position = { as: 'keeper', where: 'the north house', answersFor: [ { what: 'the beds', about: [ 'bed' ] }, { what: 'the gate', about: [ 'gh:gate' ] } ], answersTo: [ 'gh:ines' ] }

/** A found duty, as the mind holds it. */
const found = ( id: string, about: string[], over: Record<string, unknown> = {} ): EntityInput => ( { id, type: 'belief',
  metadata: { statement: `${ id }, always`, confidence: 0.5, relation: 'answer for', about: [ 'agent-self', ...about ], tags: [], lastUpdatedAt: 1, ...over } } )

function held( position: Position | Position[] | null, ...set: EntityInput[] ){
  const sm = new DefaultStateManager()
  declareWorld( sm, { position } )
  sm.applyCommands( { set: [
    someone( BED,  { name: 'bed 3',    minds: false, vouched: [ { id: 'gh:bed-3', is: conceptIdOf('bed') } ] } ),
    someone( GATE, { name: 'the gate', minds: false, vouched: [ { id: 'gh:gate' } ] } ),
    someone( INES, { name: 'Ines',     vouched: [ { id: 'gh:ines' } ] } ),
    alias('gh:bed-3', BED ), alias('gh:gate', GATE ), alias('gh:ines', INES ), ...set ] } )
  return sm.snapshot() as never as Parameters<typeof leaning>[ 0 ]
}
const lean = ( s: number, sure = 1, by = POSITION_LEAN ) => s + by * sure * s * ( 1 - s )

describe('how much a percept weighs', () => {
  const weigh = leaning( held( KEEPER ) )

  it('more where it is about something I answer for, by its id, its anchor or its kind', () => {
    const mine = [ { entityId: 'gh:gate' }, { entityId: GATE }, { entityId: 'gh:bed-3' }, { entityId: BED },
                   { about: [ { id: 'x', as: 'where' }, { id: 'gh:gate' } ] }, { about: [ { id: 'gh:never-met', is: 'Bed' } ] } ]
    for( const p of mine ) expect( weigh( { ...p, salience: 0.5 } ), JSON.stringify( p ) ).toBeCloseTo( lean( 0.5 ), 10 )
  } )

  it('as it was sent where it is not', () => {
    for( const p of [ {}, { entityId: 'gh:ines' }, { entityId: 'nobody' }, { about: [ { id: 'gh:shed', is: 'shed' } ] } ] )
      expect( weigh( { ...p, salience: 0.5 } ) ).toBe( 0.5 )
    expect( weigh( undefined ) ).toBe( 0 )
    expect( weigh( { entityId: GATE } ) ).toBe( 0 )
  } )

  it('never from nothing, never past all of it, and never out of order', () => {
    expect( weigh( { entityId: GATE, salience: 0 } ) ).toBe( 0 )
    expect( weigh( { entityId: GATE, salience: 1 } ) ).toBe( 1 )
    const at = Array.from( { length: 99 }, ( _, i ) => weigh( { entityId: GATE, salience: ( i + 1 ) / 100 } ) )
    for( const [ i, w ] of at.entries() ){
      expect( w ).toBeGreaterThan( ( i + 1 ) / 100 )
      expect( w ).toBeLessThan( 1 )
      if( i > 0 ) expect( w ).toBeGreaterThan( at[ i - 1 ]! )
    }
    // Nine in ten strong strangers noticed is what the number was set by (§8.2).
    expect( POSITION_LEAN ).toBe( 0.4 )
  } )

  it('a Will may lean otherwise, or not at all', () => {
    const at = ( positionLean: number ) => leaning( held( KEEPER, { id: 'engine-config-attention', type: 'engine.config', metadata: { params: { positionLean } } } ) )( { entityId: GATE, salience: 0.5 } )
    expect( at( 0 ) ).toBe( 0.5 )
    expect( at( 1 ) ).toBeCloseTo( lean( 0.5, 1, 1 ), 10 )
  } )

  it('what I found leans as far as I am sure of it, and what I was told, I was told', () => {
    expect( leaning( held( null, found('b', [ GATE ], { confidence: 0.3 } ) ) )( { entityId: GATE, salience: 0.5 } ) ).toBeCloseTo( lean( 0.5, 0.3 ), 10 )
    expect( leaning( held( KEEPER, found('b', [ GATE ], { confidence: 0.3 } ) ) )( { entityId: GATE, salience: 0.5 } ) ).toBeCloseTo( lean( 0.5 ), 10 )
  } )
} )

describe('what is mine', () => {
  const here = foundHere( [ KEEPER ] )
  const mine = ( position: Position | Position[] | null, b: EntityInput ) => whatIsMine( held( position, b ).entities ).filter( m => m.foundAs ).map( m => m.foundAs )

  it('what I found counts where I found it, and again when I am back', () => {
    const b = found('b', [ BED ], { tags: here } )
    expect( mine( KEEPER, b ) ).toEqual( [ 'b' ] )
    expect( mine( { ...KEEPER, as: 'night keeper' }, b ) ).toEqual( [ 'b' ] )                                      // the same place
    expect( mine( { as: 'keeper', where: 'the south house' }, b ) ).toEqual( [] )
    expect( mine( null, b ) ).toEqual( [] )
    expect( mine( [ { as: 'keeper', where: 'the south house' }, { as: 'friend', where: ' The  North House ' } ], b ) ).toEqual( [ 'b' ] )
    expect( mine( KEEPER, found('b', [ BED ] ) ) ).toEqual( [ 'b' ] )                                              // found before I had any place
  } )

  it('what I found while I was nothing in particular counts wherever I am, and still does once found again somewhere', () => {
    const nowhere = foundHere( [] )
    for( const tags of [ nowhere, [ ...nowhere, ...here ] ] )
      for( const position of [ KEEPER, { as: 'porter', where: 'the inn' }, null ] )
        expect( mine( position, found('b', [ BED ], { tags } ) ), JSON.stringify( { tags, position } ) ).toEqual( [ 'b' ] )
  } )

  it('is only what I hold, of me, for something', () => {
    for( const over of [ { relation: 'feeds' }, { lastUpdatedAt: undefined }, { about: [ 'agent-self' ] }, { about: [ INES, BED ] }, { about: undefined } ] )
      expect( mine( KEEPER, found('b', [ BED ], over ) ), JSON.stringify( over ) ).toEqual( [] )
  } )

  it('is said with everyone and everything called as I call them, the surest first', () => {
    const place = placeHeld( held( { ...KEEPER, answersTo: [ 'gh:ines', 'the board' ] }, found('a', [ BED ], { confidence: 0.2 } ), found('b', [ GATE ], { confidence: 0.9 } ) ).entities )!
    expect( place.positions ).toEqual( [ { as: 'keeper', where: 'the north house', answersFor: [ { what: 'the beds', names: [ 'bed' ] }, { what: 'the gate', names: [ 'the gate (gh:gate)' ] } ], answersTo: [ 'Ines (gh:ines)', 'the board' ] } ] )
    expect( place.found.map( f => f.id ) ).toEqual( [ 'b', 'a' ] )
    expect( placeHeld( held( null ).entities ) ).toBeUndefined()
  } )
} )

it('what is mine is what stays in mind, and what may interrupt me is as it was sent', async () => {
  const percepts = ( mine: boolean ) => Array.from( { length: 12 }, ( _, i ): EntityInput => ( { id: `p-${ i }`, type: 'percept', metadata: {
    summary: `p-${ i } happened`, category: 'observation', salience: 0.5 + i / 1000, tick: 1, provenance: 'exafferent', entityId: i === 0 && mine ? 'gh:gate' : `gh:other-${ i }` } } ) )
  const kept = async ( mine: boolean ) => {
    const wm = new WorkingMemory(), state = { ...held( KEEPER, ...percepts( mine ) ), tick: 1 }
    await wm.react( 1000 as never, 1 as never, state as never, createContext('sim', 'run', 42 ) )
    expect( [ ...state.entities.values() ].filter( e => e.type === 'percept').map( e => e.metadata!['salience'] ).sort() ).toEqual( percepts( mine ).map( p => p.metadata!['salience'] ).sort() )
    return JSON.stringify( wm.getItems().map( i => i.content ) ).includes('p-0 happened')
  }
  expect( await kept( false ) ).toBe( false )
  expect( await kept( true ) ).toBe( true )
} )

it('what is mine is what I attend to first', async () => {
  const percepts = [ [ 'else', 0.5 ], [ 'mine', 0.49 ] ].map( ( [ id, salience ] ): EntityInput => ( { id: id as string, type: 'percept', metadata: { salience, entityId: id === 'mine' ? 'gh:gate' : 'gh:other' } } ) )
  const first = async ( position: Position | null ) => {
    const { commands } = await new AttentionAllocator().react( 1000 as never, 1 as never, held( position, ...percepts ) as never, createContext('sim', 'run', 42 ) )
    const foci = ( commands!.set ?? [] ).filter( e => e.type === 'attention.focus').map( e => e.metadata as { entityId: string; salienceAtCapture: number } )
    return foci.sort( ( a, b ) => b.salienceAtCapture - a.salienceAtCapture )[ 0 ]?.entityId
  }
  expect( await first( null ) ).toBe('else')
  expect( await first( KEEPER ) ).toBe('mine')
} )
