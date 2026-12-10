// ─────────────────────────────────────────────────────────────
// tests/unit/memory.has-subjects.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What happened with someone is remembered under them (ONTOLOGY P1, §4.3).
 *
 * A conversation was filed under the address it came from, an act under whatever its
 * target was written as, and what was noticed about someone under nothing. So one
 * person on two channels was two people to memory, and "what happened with Mara" found
 * only what had her name in its words, which an exchange seldom does.
 *
 * And what a mind carries to a new life (the PMA) held the people and not the addresses
 * that mean them: someone it had concluded was one person came back as two.
 */

import { describe, it, expect } from 'vitest'
import { Exteroception } from '#faculties/exteroception'
import { WorkingMemory } from '#faculties/working.memory'
import { EpisodicConsolidator } from '#faculties/episodic.consolidator'
import { EmpathySimulator } from '#faculties/empathy.simulator'
import { buildConversationExchange } from '#cognition/conversation.memory'
import { actMemoryEntity } from '#faculties/executive.engine/action.record'
import { buildExecutiveContext, resolveRecall } from '#faculties/executive.engine/context'
import { mintReferentId, resolveKeid } from '#cognition/social.identity'
import { PMADistiller, PMALoader, type PMASnapshot } from '#pma/index'
import { DefaultStateManager } from '#core/state.manager'
import { createContext } from '#core/utils'
import { assembleMind } from '#stem/mind'
import type { EntityInput, ReadonlySimulationState } from '#core/types'

const ctx  = createContext('sim', 'run', 42 )
const MARA = mintReferentId('web:42'), EM = mintReferentId('chat:m'), TOMAS = mintReferentId('web:77')

const someone = ( keid: string, name: string, over: object = {} ): EntityInput => ( { id: `ke-${ keid }`, type: 'known-entity',
  metadata: { keid, name, kind: 'sentient', familiarity: 0.6, encounterCount: 4, firstSeenTick: 0, lastSeenTick: 1, resolutionConfidence: 0.6, valence: 0, reliability: 0.5, ...over } } )
const alias = ( address: string, keid: string ): EntityInput => ( { id: `kea-${ address }`, type: 'known-entity-alias', metadata: { aliasKeid: address, canonicalKeid: keid } } )
const APART = [ someone( MARA, 'Mara', { valence: 0.7 } ), alias('web:42', MARA ), someone( EM, 'Em' ), alias('chat:m', EM ), someone( TOMAS, 'Tomas' ), alias('web:77', TOMAS ) ]

const exchange = ( entityId: string, userMessage: string, tick: number ) =>
  buildConversationExchange( { entityId, entityName: 'x', idSeed: tick, tick, userMessage, willReply: 'Noted.' } )
const act = ( target: string, tick: number ) =>
  actMemoryEntity(`act-${ tick }`, { type: 'send-seeds', status: 'completed', tick, outcome: 'sent', targetEntityId: target } as never, undefined, { binds: 'entity' } as never )

/** Working memory and the consolidator, over one committed state. */
function remembering( ...entities: EntityInput[] ){
  const sm = new DefaultStateManager(), memory = new EpisodicConsolidator( { autoIndex: false } )
  sm.applyCommands( { set: entities } )
  let tick = 9
  const beat = async ( ...more: EntityInput[] ) => {
    sm.applyCommands( { set: more } )
    const { commands } = await memory.react( 1000 as never, ++tick as never, { ...sm.snapshot(), tick } as never, ctx )
    sm.applyCommands( commands! )
  }
  return { sm, memory, beat, of: ( ...about: string[] ) => memory.query( { about } ).map( e => said( e.content ) ).sort() }
}
const said = ( c: unknown ): string => { const m = c as Record<string, string>; return m['userMessage'] ?? m['actionType'] ?? m['summary'] ?? '' }

describe('an episode is found by whom it was with', () => {

  it('a conversation, an act and a sighting — by name, address or anchor', async () => {
    const r = remembering( ...APART )
    await r.beat( exchange('web:42', 'The ferns need water.', 10 ), exchange('web:77', 'The bellows leak.', 11 ), act('Mara', 12 ) )
    expect( r.of('Mara') ).toEqual( [ 'The ferns need water.', 'send-seeds' ] )
    expect( r.of('web:42') ).toEqual( r.of('Mara') )
    expect( r.of( MARA ) ).toEqual( r.of('Mara') )
    expect( r.of('Tomas') ).toEqual( [ 'The bellows leak.' ] )
    expect( r.of('Wren') ).toEqual( [] )
    // Filed under who they are as it was remembered, and saved so.
    expect( r.memory.getAllEpisodes().map( e => e.about ) ).toEqual( [ [ MARA ], [ TOMAS ], [ MARA ] ] )
    expect( r.sm.getEntitiesByType('episodic_memory').map( e => e.metadata!['about'] ) ).toEqual( [ [ MARA ], [ TOMAS ], [ MARA ] ] )
    expect( r.memory.getAllEpisodes().flatMap( e => e.tags ).some( t => t.startsWith('entity:') ) ).toBe( false )
  } )

  it('what is noticed about someone keeps them from the senses to the episode, and feels as they do', async () => {
    const sm = new DefaultStateManager(), wm = new WorkingMemory(), memory = new EpisodicConsolidator( { autoIndex: false } )
    sm.applyCommands( { set: [ ...APART, { id: 'web:42', type: 'visitor', metadata: { summary: 'Mara is at the gate', salience: 0.9 } } ] } )
    const run = async ( e: { react: ( ...a: never[] ) => Promise<{ commands?: never }> }, tick: number ) =>
      sm.applyCommands( ( await e.react( 1000 as never, tick as never, { ...sm.snapshot(), tick } as never, ctx as never ) ).commands! )
    await run( new Exteroception() as never, 1 )
    const percept = sm.getEntitiesByType('percept').find( p => p.metadata!['entityId'] === 'web:42')!
    expect( percept.metadata ).toMatchObject( { valence: 0.7, valenceSource: 'entity' } )       // held under who she is

    await run( wm as never, 2 )
    const item = wm.getItems().find( i => i.sourceEntityId === percept.id )!
    expect( item.about ).toEqual( [ MARA ] )
    expect( ( item.content as { entityId: string } ).entityId ).toBe( percept.id )              // the handle recall uses
    expect( sm.getEntity(`wm-item-${ item.id }`)!.metadata!['about'] ).toEqual( [ MARA ] )

    const { id, type, metadata } = sm.getEntity(`wm-item-${ item.id }`)!
    sm.applyCommands( { set: [ { id, type, metadata: { ...metadata, activation: 0.9, attendedCount: 9 } } ] } )
    await run( memory as never, 3 )
    expect( memory.query( { about: [ 'Mara' ] } ) ).toHaveLength( 1 )
  } )

  it('two records found to be one someone share what happened with both', async () => {
    const r = remembering( ...APART )
    await r.beat( exchange('web:42', 'The ferns need water.', 10 ), exchange('chat:m', 'It is me, from the other channel.', 11 ) )
    expect( r.of('Mara') ).toHaveLength( 1 )
    r.sm.applyCommands( { delete: [ `ke-${ EM }` ] } )
    await r.beat( alias('chat:m', MARA ), alias( EM, MARA ) )
    expect( r.of('Mara') ).toEqual( [ 'It is me, from the other channel.', 'The ferns need water.' ] )
    expect( r.of('chat:m') ).toEqual( r.of('Mara') )
  } )

  it('through a restart; and an episode from before says whom by what it holds, not by its tags', async () => {
    const r = remembering( ...APART )
    await r.beat( exchange('web:42', 'The ferns need water.', 10 ) )
    const old = ( id: string, sourceType: string, content: object, tags: string[] ): EntityInput =>
      ( { id, type: 'episodic_memory', metadata: { sourceType, sourceId: id, content, tags, timestamp: 1, activationStrength: 0.8, emotionalTags: {}, createdAt: 1 } } )
    r.sm.applyCommands( { set: [
      old('e1', 'conversation.exchange', { userMessage: 'The kiln is cold.', entityId: 'web:77' }, [ 'entity:web:77', 'entity:web:42' ] ),   // the second came in a dream
      old('e2', 'action.outcome',        { actionType: 'repot', targetEntityId: 'web:42' }, [ 'entity:web:42' ] ),
      old('e3', 'percept',               { summary: 'rain', entityId: 'percept-1' }, [ 'entity:web:42' ] ),
    ] } )
    const woken = new EpisodicConsolidator( { autoIndex: false } )
    await woken.react( 1000 as never, 20 as never, { ...r.sm.snapshot(), tick: 20 } as never, ctx )
    expect( woken.query( { about: [ 'Mara' ] } ).map( e => said( e.content ) ).sort() ).toEqual( [ 'The ferns need water.', 'repot' ] )
    expect( woken.query( { about: [ 'Tomas' ] } ).map( e => said( e.content ) ) ).toEqual( [ 'The kiln is cold.' ] )
  } )

  it('a dream passes tags between memories, and never whom they were with', async () => {
    const r = remembering( ...APART )
    await r.beat( exchange('web:42', 'The ferns need water.', 10 ), exchange('web:77', 'The bellows leak.', 11 ) )
    const tags = r.memory.getAllEpisodes().flatMap( e => e.tags )
    r.memory.applyDreamUpdates( new Map( r.memory.getAllEpisodes().map( e => [ e.id, { activationStrength: 0.9, emotionalTags: {}, tags } ] ) ) as never )
    expect( r.of('Mara') ).toEqual( [ 'The ferns need water.' ] )
  } )

  it('asked for someone by name, memory answers with what happened with them first', async () => {
    const r = remembering( ...APART )
    // One of the two with Mara says the name, and one does not; Tomas only speaks of Mara.
    await r.beat( exchange('web:42', 'The ferns need water.', 8 ), exchange('web:42', 'It is Mara again.', 9 ), exchange('web:77', 'Mara sends her regards.', 11 ) )
    const state   = { ...r.sm.snapshot(), tick: 12 } as ReadonlySimulationState
    const deps    = { workingMemory: null, goalManager: null, episodicConsolidator: r.memory, semanticIntegrator: null } as never
    const context = await buildExecutiveContext( state, deps )
    const [ got ] = await resolveRecall( [ { section: 'memories', query: 'mara', page: 1 } ], state, deps, context ) as Array<{ memories: { items: Array<{ content: string }>; found: number } }>
    const said = got!.memories.items.map( m => m.content )
    expect( said.slice( 0, 2 ).sort() ).toEqual( [ expect.stringContaining('It is Mara'), expect.stringContaining('ferns') ] )
    expect( said.slice( 2 ) ).toEqual( [ expect.stringContaining('regards') ] )
    expect( got!.memories.found ).toBe( 3 )                    // each once
  } )
} )

describe('what is carried to a new life keeps who is who', () => {

  const carried = ( entities: EntityInput[], edit: ( p: PMASnapshot ) => PMASnapshot = p => p ) => {
    const sm = new DefaultStateManager()
    sm.applyCommands( { set: entities } )
    const pma = edit( JSON.parse( JSON.stringify( new PMADistiller().distill('w', 'W', sm.snapshot() as never, 's') ) ) )
    const id  = 'subj-pma'
    const { simulation, cognition } = assembleMind( id, { id, name: 'T', anatomy: 'reflex', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 0, maxTicks: 0,
      identity: { prompt: 'Test.', values: [ 'x' ], style: 'concise', traits: {} } } as never )
    new PMALoader().load( pma, simulation, cognition )
    return { pma, entities: simulation.stateManager.snapshot().entities, beliefs: cognition.semanticIntegrator.getBeliefs() }
  }
  const belief = ( id: string, metadata: object ): EntityInput =>
    ( { id, type: 'belief', metadata: { statement: id, category: 'social_belief', confidence: 0.6, supportingEpisodes: 1, lastUpdatedAt: 1, tags: [], history: [], ...metadata } } )
  const FUSED = [ someone( MARA, 'Mara' ), alias('web:42', MARA ), alias('chat:m', MARA ), alias( EM, MARA ) ]
  const told  = ( entityId: string, summary: string, tick: number ): EntityInput =>
    ( { id: `ep-${ tick }`, type: 'episodic_memory', metadata: { sourceType: 'conversation.exchange', tags: [], tick, timestamp: tick, content: { summary, entityId, entityName: 'Mara', tick } } } )

  it('a fact, and every address that means the person it is about', () => {
    const { entities, beliefs } = carried( [ ...FUSED, belief('is allergic to nuts', { about: [ MARA ] } ) ] )
    expect( beliefs.map( b => [ b.statement, b.about ] ) ).toEqual( [ [ 'is allergic to nuts', [ MARA ] ] ] )
    for( const ref of [ 'web:42', 'chat:m', EM, 'Mara' ] ) expect( resolveKeid( entities, ref ), ref ).toBe( MARA )
  } )

  it('someone met at two addresses is one relationship, holding the last thing said at either', () => {
    const { pma, entities } = carried( [ ...FUSED, told('web:42', 'the ferns', 3 ), told('chat:m', 'the cello', 9 ) ] )
    expect( pma.relationships.map( r => [ r.keid, r.lastConversationDigest ] ) ).toEqual( [ [ MARA, 'the cello' ] ] )
    const restored = [ ...entities.values() ].filter( e => ( e.metadata?.['tags'] as string[] | undefined )?.includes('pma-restored') )
    expect( restored.map( e => [ e.metadata!['summary'], e.metadata!['about'] ] ) ).toEqual( [ [ 'the cello', [ MARA ] ] ] )
  } )

  it('an artifact from before reads its tags as subjects, and finds people without their addresses', () => {
    const { entities, beliefs } = carried( [ ...FUSED, belief('is allergic to nuts', { about: [ MARA ] } ) ], p => ( { ...p,
      beliefs:       p.beliefs.map( ( { about: _, ...b } ) => ( { ...b, tags: [ 'social', 'known-entity', 'keid:web:42' ] } ) ),
      relationships: p.relationships.map( r => ( { ...r, dossier: { ...r.dossier!, aliases: undefined } } ) ),
    } ) )
    expect( beliefs.map( b => [ b.about, b.tags ] ) ).toEqual( [ [ [ 'web:42' ], [] ] ] )      // resolved on the first tick
    expect( resolveKeid( entities, 'web:42') ).toBe( MARA )
  } )
} )

describe('feeling with someone', () => {
  it('is stronger for someone close, by the bond as it is kept', async () => {
    const felt = async ( strength: number ) => {
      const e = new EmpathySimulator(), sm = new DefaultStateManager()
      e.attachTheoryOfMind( { getModel: () => undefined } as never )
      sm.applyCommands( { set: [ { id: `bond-${ MARA }`, type: 'attachment.bond', metadata: { keid: MARA, strength } } ] } )
      e.onCognitiveEvent( { type: 'interaction.occurred', salience: 0.5, payload: { keid: MARA, valence: -0.8, intensity: 1, directedAtSelf: true } } as never )
      const { commands } = await e.react( 1000 as never, 5 as never, sm.snapshot(), ctx )
      return commands!.metrics!.find( ( [ k ] ) => k === 'empathy.vicarious_valence')![ 1 ]
    }
    expect( await felt( 0.8 ) ).toBeLessThan( await felt( 0 ) )
  } )
} )
