// ─────────────────────────────────────────────────────────────
// tests/unit/world.view.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What a host reads back (ONTOLOGY §5): what it said and what the mind found, side by
 * side, and where the two cannot both be so. Read-only, and never a judgement on words.
 */

import { describe, it, expect } from 'vitest'
import { DefaultStateManager } from '#core/state.manager'
import { declareWorld } from '#cognition/declared.world'
import { conceptIdOf, toldKinds, type Concept } from '#cognition/social.identity'
import { viewWorld } from '#cognition/world.view'
import type { WorldDescription } from '#cognition/world.description'
import type { EntityInput } from '#core/types'
import { alias, someone } from './helpers/whole.mind'

const VALVE = 'ke:1', INES = 'ke:2', FEED = 'ke:3'
const co = conceptIdOf
const kind   = ( name: string, minds?: boolean ): EntityInput => ( { id: co( name ), type: 'concept', metadata: { name, ...( minds === undefined ? {} : { minds } ) } as Partial<Concept> as never } )
const belief = ( id: string, statement: string, about: string[] | undefined, over: Record<string, unknown> = {} ): EntityInput =>
  ( { id, type: 'belief', metadata: { statement, confidence: 0.6, tags: [], lastUpdatedAt: 1, ...( about ? { about } : {} ), ...over } } )

function held( said: WorldDescription, ...set: EntityInput[] ){
  const sm = new DefaultStateManager()
  declareWorld( sm, said )
  sm.applyCommands( { set } )
  return { sm, view: () => viewWorld( sm.snapshot() as never ) }
}
const valve = ( over: Record<string, unknown> = {} ) => someone( VALVE, { name: 'the main valve', minds: undefined, vouched: [ { id: 'gh:v-1', is: co('valve') } ], ...over } )

describe('what the mind makes of its world', () => {
  it('holds what it was told beside what it found, of each kind and each thing', () => {
    const { view } = held( { context: 'A hill.', kinds: [ { name: 'valve', description: 'opens at six', minds: false }, { name: 'bed' } ], position: { as: 'keeper' } },
      kind('valve', false ), kind('rumour'), valve( { is: [ { concept: co('valve'), confidence: 0.9 } ], minds: false, mindsBy: 'kind' } ),
      someone( INES, { name: 'Ines', handles: [ { keid: 'web:ines' } ] } ), alias('web:ines', INES ),
      someone( FEED, { name: undefined } ), alias('system:probe', FEED ), alias('ke:old', FEED ),
      belief('b1', 'stick in the cold', [ co('valve') ] ), belief('b2', 'was shut at six', [ VALVE ], { confidence: 0.9 } ), belief('b3', 'drips', [ 'web:ines', VALVE ] ),
      belief('b4', 'oils it', [ INES, VALVE ], { relation: 'looks after' } ), belief('b5', 'is a valve', [ VALVE, co('valve') ], { relation: 'is' } ),
      belief('b6', 'the world is round', undefined ), belief('b7', 'on its way', [ VALVE ], { lastUpdatedAt: undefined } ) )
    const v = view()

    expect( v.told ).toMatchObject( { context: 'A hill.', positions: [ { as: 'keeper' } ] } )
    expect( v.kinds ).toEqual( [
      { id: co('valve'),  name: 'valve',  told: { description: 'opens at six', minds: false }, minds: false, found: [ { belief: 'b1', statement: 'stick in the cold', confidence: 0.6 } ] },
      { id: co('bed'),    name: 'bed',    told: {}, found: [] },
      { id: co('rumour'), name: 'rumour', found: [] },
    ] )
    const thing = ( id: string ) => v.things.find( t => t.id === id )!
    expect( thing( VALVE ) ).toEqual( { id: VALVE, name: 'the main valve', given: [ 'gh:v-1' ], minds: false,
      told: [ { id: co('valve'), name: 'valve' } ], is: [ { id: co('valve'), name: 'valve', confidence: 0.9 } ],
      found: [ { belief: 'b2', statement: 'was shut at six', confidence: 0.9 }, { belief: 'b3', statement: 'drips', confidence: 0.6 } ] } )
    expect( thing( INES ) ).toMatchObject( { name: 'Ines', given: [ 'web:ines' ], minds: true } )
    // One the mind has no name for is told by the address it is met at, and never by an anchor.
    expect( thing( FEED ).given ).toEqual( [ 'system:probe' ] )
    expect( v.relations ).toEqual( [ { belief: 'b4', statement: 'oils it', confidence: 0.6, relation: 'looks after',
      about: [ { id: INES, name: 'Ines', given: [ 'web:ines' ] }, { id: VALVE, name: 'the main valve', given: [ 'gh:v-1' ] } ] } ] )
    expect( v.differs ).toEqual( [] )
  } )

  it('the mind itself may be one end of a relation, and is none of the things', () => {
    const { view } = held( {}, valve(), belief('b1', 'nobody else does', [ 'agent-self', VALVE ], { relation: 'answer for', confidence: 0.7 } ) )
    expect( view().relations[ 0 ]!.about[ 0 ] ).toEqual( { id: 'agent-self' } )
    expect( view().answersFor ).toEqual( [ { belief: 'b1', statement: 'nobody else does', confidence: 0.7 } ] )
    expect( view().things.map( t => t.id ) ).toEqual( [ VALVE ] )
  } )

  it('reads where it found otherwise: what a thing is, and whether it is someone', () => {
    const { view } = held( { kinds: [ { name: 'valve', minds: false }, { name: 'gardener', minds: false } ] }, kind('gardener', true ), kind('sensor'),
      valve( { is: [ { concept: co('sensor'), confidence: 0.8 } ] } ),
      someone( INES, { name: 'Ines', minds: true, mindsBy: 'voice', vouched: [ { id: 'gh:i', is: co('valve') } ] } ) )
    expect( view().differs ).toEqual( [
      { of: { id: co('gardener'), name: 'gardener' }, on: 'minds', told: false, found: true },
      { of: { id: VALVE, name: 'the main valve', given: [ 'gh:v-1' ] }, on: 'kind', told: [ { id: co('valve'), name: 'valve' } ], found: [ { id: co('sensor'), name: 'sensor', confidence: 0.8 } ] },
      { of: { id: INES, name: 'Ines', given: [ 'gh:i' ] }, on: 'minds', told: false, found: true },
    ] )
  } )

  it('is not told of one that is no difference: both kinds, nothing found, or what its kind alone settled', () => {
    const both = valve( { is: [ { concept: co('sensor'), confidence: 0.9 }, { concept: co('valve'), confidence: 0.3 } ] } )
    expect( held( { kinds: [ { name: 'valve', minds: false } ] }, both ).view().differs ).toEqual( [] )
    expect( held( { kinds: [ { name: 'valve', minds: false } ] }, kind('valve'), valve( { minds: true, mindsBy: 'kind' } ) ).view().differs ).toEqual( [] )
    expect( held( { kinds: [ { name: 'valve', description: 'opens at six' } ] }, belief('b', 'never opens at six', [ co('valve') ] ) ).view().differs ).toEqual( [] )
  } )

  it('two kinds it holds as one are still both as they were told', () => {
    const { sm, view } = held( { kinds: [ { name: 'valve', minds: false, description: 'opens at six', relations: [ { name: 'feeds', to: 'bed' } ] }, { name: 'tap', description: 'in the kitchen', relations: [ { name: 'drips on', to: 'floor' } ] } ] },
      kind('valve'), alias( co('tap'), co('valve') ) )
    const both = { minds: false, description: 'opens at six; in the kitchen', relations: [ { name: 'feeds', to: 'bed' }, { name: 'drips on', to: 'floor' } ] }
    expect( view().kinds ).toEqual( [ { id: co('valve'), name: 'valve', told: both, found: [] } ] )
    expect( [ ...toldKinds( sm.snapshot().entities as never ).values() ] ).toEqual( [ { id: co('valve'), name: 'valve', ...both } ] )
  } )

  it('is read of a mind an older build wrote, whatever it left there', () => {
    const { view } = held( {}, { id: 'ke-x', type: 'known-entity', metadata: {} }, valve( { is: 'valve' } ), belief('b1', 'drips', VALVE as never ) )
    expect( view().things.map( t => [ t.id, t.is ] ) ).toEqual( [ [ VALVE, [] ] ] )
  } )

  it('is a copy: nothing done to it reaches the mind', () => {
    const { sm, view } = held( { context: 'A hill.', kinds: [ { name: 'valve' } ], position: { as: 'keeper', answersFor: [ { what: 'the water' } ] } }, valve() )
    const was = JSON.stringify( [ ...sm.snapshot().entities ] ), v = view()
    v.told.positions[ 0 ]!.answersFor!.push( { what: 'everything' } ); v.told.kinds.length = 0; v.things[ 0 ]!.name = 'mine'
    expect( JSON.stringify( [ ...sm.snapshot().entities ] ) ).toBe( was )
    expect( view().told.positions[ 0 ]!.answersFor ).toEqual( [ { what: 'the water' } ] )
  } )
} )
