// ─────────────────────────────────────────────────────────────
// tests/unit/signals.about-doors.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What a signal is about gets in by every door, and stays with it (ONTOLOGY §4.4).
 *
 * A host says it once, where it already speaks to the mind. From there it goes with the
 * signal: to the percept, the turn it is spoken about in, what is held in mind, and the
 * memory of it, which can still say which delivery after the delivery is forgotten.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { Server } from 'node:http'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Will } from '#surface/sdk/will'
import { buildWillHttpServer } from '#surface/serve/server'
import { buildWillMcpServer } from '#surface/mcp/server'
import { TransportController } from '#stem/tracts/transport.controller'
import { LoopbackTransport } from '#stem/tracts/transport/loopback.transport'
import { InboundQueue } from '#stem/tracts/inbound.queue'
import { effectorController } from '#stem/tracts/effector.controller'
import { SensoryController } from '#stem/tracts/sensory.controller'
import { AuditionEngine } from '#senses/audition.engine/engine'
import { SomatosensationEngine } from '#senses/somatosensation.engine'
import type { Percept, SharedFile, SignalReferent, TextMessage } from '#senses/index'
import { Exteroception } from '#faculties/exteroception'
import { WorkingMemory } from '#faculties/working.memory'
import { EpisodicConsolidator } from '#faculties/episodic.consolidator'
import { KnownEntityTracker } from '#faculties/known.entity.tracker'
import { DefaultVectorMemoryAdapter } from '#memory/vector.adapter'
import { MockEmbedder } from '#memory/vector.embedder'
import { buildExecutiveContext, resolveRecall } from '#faculties/executive.engine/context'
import { buildUserMessage } from '#faculties/executive.engine/prompt.factory'
import { callView } from '#faculties/executive.engine/view'
import { PMADistiller, PMALoader } from '#pma/index'
import { mintReferentId, resolveKeid } from '#cognition/social.identity'
import { assembleMind } from '#stem/mind'
import { createTestBus } from '#cognition/bus'
import { DefaultStateManager } from '#core/state.manager'
import { createContext } from '#core/utils'
import { setLogger, resetLogger } from '#core/logger'
import type { EntityInput, ReadonlySimulationState } from '#core/types'

const ctx = createContext('sim', 'run', 42 )
const DELIVERY: SignalReferent = { id: 'erp:D-9', is: 'delivery', name: 'Cement delivery' }
const SUPPLIER: SignalReferent = { id: 'erp:S-4', name: 'Delta', as: 'supplier' }
const ABOUT  = [ DELIVERY, SUPPLIER ]
const WORDS  = 'Cement delivery (delivery, erp:D-9); supplier: Delta (erp:S-4)'

beforeAll( () => setLogger( { debug(){}, info(){}, warn(){}, error(){} } as never ) )
afterAll( () => resetLogger() )

// ── The doors ─────────────────────────────────────────────────

describe('a host says what it is about', () => {
  let will: Will, server: Server, client: Client, base: string
  const got: Array<Record<string, unknown>> = []

  beforeAll( async () => {
    will = await Will.create( { llm: 'mock', anatomy: 'mind', tickMs: 10, seed: 3, name: 'Doors', identity: { prompt: 'I listen.' } } )
    ;( will.stem as unknown as Record<string, unknown> )['senseText'] = async ( _id: string, input: never ) => { got.push( input ) }
    server = buildWillHttpServer( will )
    await new Promise<void>( r => server.listen( 0, '127.0.0.1', () => r() ) )
    base   = `http://127.0.0.1:${ ( server.address() as { port: number } ).port }`
    client = new Client( { name: 'test-client', version: '0.0.0' } )
    const [ ct, st ] = InMemoryTransport.createLinkedPair()
    await Promise.all( [ buildWillMcpServer( will ).connect( st ), client.connect( ct ) ] )
  }, 30_000 )
  afterAll( async () => {
    await client.close()
    await new Promise<void>( r => server.close( () => r() ) )
    await will.stop()
  } )

  const post = ( body: object ) => fetch(`${ base }/perceive`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify( body ) } )

  it('in code, over HTTP and over MCP, and says nothing of it when there is nothing', async () => {
    await will.sense( { text: 'it is late', from: 'ada', provenance: 'exafferent', about: ABOUT } )
    expect( ( await post( { text: 'it is late', about: ABOUT } ) ).status ).toBe( 202 )
    await client.callTool( { name: 'perceive', arguments: { text: 'it is late', about: ABOUT } } )
    expect( got.splice( 0 ).map( g => g['about'] ) ).toEqual( [ ABOUT, ABOUT, ABOUT ] )

    await will.sense( { text: 'hello', from: 'ada', provenance: 'exafferent' } )
    await post( { text: 'hello', about: 'nothing a person could use' } )
    await client.callTool( { name: 'perceive', arguments: { text: 'hello' } } )
    expect( got.splice( 0 ).map( g => 'about' in g ) ).toEqual( [ false, false, false ] )
  } )

  it('with what one of its abilities found, and for what kinds it made one', async () => {
    const acks: unknown[] = []
    ;( will.stem as unknown as Record<string, unknown> )['confirmEffectorExecution'] = ( ...a: unknown[] ) => { acks.push( a[ 2 ] ) }
    const found = { success: true, description: 'Looked.', observation: { late: true }, about: ABOUT }
    will.effector('look_up', async () => found )
    await ( will as unknown as { _runEffector: ( i: object ) => Promise<void> } )._runEffector( { effectorName: 'look_up', intentId: 'i-1', parameters: {} } )
    expect( acks ).toEqual( [ found ] )

    will.effector('expedite', { handler: async () => 'ok', of: [ 'delivery' ], binds: 'something' } )
    will.effector('mist', { handler: async () => 'ok', of: [ 'bed' ] } )
    const declared = ( will as unknown as { _effectorDecls: Map<string, unknown> } )._effectorDecls
    expect( declared.get('expedite') ).toMatchObject( { name: 'expedite', binds: 'something', of: [ 'delivery' ] } )
    expect( declared.get('mist') ).toMatchObject( { of: [ 'bed' ] } )
  } )
} )

describe('the wire, the world and an act bring it in', () => {

  it('a message, a voice and a signal over a transport', () => {
    const sensed: Array<Record<string, unknown>> = [], injected: unknown[] = []
    const transport = new LoopbackTransport()
    const instance  = { config: { id: 'w' }, transport, inbound: new InboundQueue(), _transportUnsub: null, cognition: {
      auditionEngine: { sense: async ( i: never ) => { sensed.push( i ) }, attachReplyCallback(){}, addChunkCallback: () => () => {} },
      planningEngine: { addActivityListener: () => () => {} } } }
    const wire = new TransportController()
    wire.attach( instance as never )
    const env = ( correlationId: string, over: object ) => transport.injectInbound( { willId: 'w', correlationId, seq: 1, wallTime: 0, entityId: 'ada', threadId: 't', content: 'late', ...over } as never )
    env('1', { channel: 'inbound_message', kind: 'text',  about: ABOUT } )
    env('2', { channel: 'inbound_message', kind: 'voice', about: ABOUT } )
    env('3', { channel: 'inbound_message', kind: 'text' } )
    env('4', { channel: 'inbound_percept', domain: 'somatosensation', payload: { signal: 'late', about: ABOUT } } )
    wire.applyInbound( instance as never, 1, { effector: {}, outbox: {}, sensory: { injectEvent: ( _i: unknown, e: never ) => injected.push( e ) } } as never )
    expect( sensed.map( s => [ s['kind'], s['about'] ] ) ).toEqual( [ [ 'text', ABOUT ], [ 'voice', ABOUT ], [ 'text', undefined ] ] )
    expect( injected ).toEqual( [ { type: 'senses.somatosensation', payload: { signal: 'late', about: ABOUT } } ] )
  } )

  it('an event put into the world is seen with it, and never as a thing itself', async () => {
    const sm = new DefaultStateManager()
    sm.updateClock( 4, 1000 )
    new SensoryController().injectEvent( { tickCount: 4, simulation: { stateManager: sm } } as never, { type: 'stock.low', payload: { left: 3, about: ABOUT } } )
    const { commands } = await new Exteroception().react( 1000 as never, 5 as never, { ...sm.snapshot(), tick: 5 } as never, ctx )
    const percepts = commands!.set!.filter( e => e.type === 'percept')
    expect( percepts ).toHaveLength( 1 )
    expect( percepts[ 0 ]!.metadata ).toMatchObject( { about: ABOUT, data: { left: 3 } } )
    expect( percepts[ 0 ]!.metadata!['data'] ).not.toHaveProperty('about')
  } )

  it('the answer to an act, and one that came after the mind stopped waiting', () => {
    const sensed: Array<Record<string, unknown>> = []
    const entities = new Map<string, EntityInput>( [ [ 'i-1', { id: 'i-1', type: 'agency.intent', metadata: { schema: 'look_up', status: 'awaiting' } } ] ] )
    const instance = { config: { id: 'w' }, tickCount: 8, pendingEffectorInvocations: [],
      simulation: { stateManager: { snapshot: () => ( { entities } ), setEntity: ( e: EntityInput ) => entities.set( e.id, e ), setMetric(){} }, clock: { currentTick: 8 } },
      cognition: { somatosensationEngine: { sense: async ( i: never ) => { sensed.push( i ) } } } }
    const body = new effectorController()
    const ack  = { success: true, description: 'Looked.', observation: { late: true }, about: ABOUT }
    body.confirmExecution( instance as never, 'i-1', ack )
    body.bufferInvocation( instance as never, { intentId: 'i-2', schema: 'look_up', parameters: {}, tick: 7 } )
    body.confirmExecution( instance as never, 'i-2', ack )
    expect( sensed.map( s => [ s['sourceIntentId'], s['about'] ] ) ).toEqual( [ [ 'i-1', ABOUT ], [ 'i-2', ABOUT ] ] )
  } )
} )

// ── The senses ────────────────────────────────────────────────

/** An ear whose facet answers when it is let, and everything it was given and left behind. */
function ear(){
  const focus: Array<{ content: string; recallQuery?: string }> = [], laid: EntityInput[] = [], kept: EntityInput[] = [], answer: Array<() => void> = []
  const e = new AuditionEngine()
  e.attachBus( createTestBus() )
  e.attachExecutiveEngine( { spawnFacet(){
    let sub: (( d: unknown ) => void) | null = null
    return { attention: 'available', handle: { facetId: 'f1',
      report(){ answer.push( () => sub?.( { decision: { reply: 'Noted.', replyBubbles: [ 'Noted.' ], targetEntityId: 'x', requiresMasterAttention: false }, reasoning: '', confidence: 0.9 } ) ) },
      subscribe( fn: never ){ sub = fn; return () => { sub = null } }, setFocus( f: never ){ focus.push( f ) }, setStateRef(){}, onChunk(){}, onReaped(){}, destroy(){} } }
  } } as never )
  e.attachMemorySink( m => kept.push( m as never ) )
  e.attachPerceptTrace( p => laid.push( p as never ), () => 9 )
  const say = ( content: string, about?: SignalReferent[], attachments?: SharedFile[] ) =>
    e.sense( { kind: 'text', entityId: 'web:ada', threadId: 't1', content, speakerName: 'Ada', provenance: 'exafferent', ...( about ? { about } : {} ), ...( attachments ? { attachments } : {} ) } as TextMessage )
  const settle = async ( ...turns: Array<Promise<unknown>> ) => {
    for( let i = 0; i < 6; i++ ){ await new Promise( r => setTimeout( r, 0 ) ); answer.splice( 0 ).forEach( a => a() ) }
    await Promise.all( turns )
  }
  return { say, settle, focus, laid, kept }
}

describe('the senses carry it', () => {

  it('into the turn it is spoken about in, what that turn recalls, and the memory of it', async () => {
    const h = ear()
    await h.settle( h.say('is it late?', ABOUT ) )
    expect( h.focus[ 0 ]!.content ).toContain(`The current message is about: ${ WORDS }`)
    expect( h.focus[ 0 ]!.recallQuery ).toBe(`is it late? (about ${ WORDS })`)
    const memory = h.kept.find( k => !!k.metadata!['regarding'] )!
    expect( memory.metadata ).toMatchObject( { about: [ 'web:ada', 'erp:D-9', 'erp:S-4' ], regarding: ABOUT } )

    const plain = ear()
    await plain.settle( plain.say('hello') )
    expect( plain.focus[ 0 ]!.content ).not.toContain('is about:')
    expect( plain.focus[ 0 ]!.recallQuery ).toBe('hello')
    expect( plain.kept.every( k => !( 'regarding' in k.metadata! ) ) ).toBe( true )
  } )

  it('one turn made of three messages is about what each of them was, and the next only about its own', async () => {
    const h = ear()
    await h.settle( h.say('the cement', [ DELIVERY ] ), h.say('is late'), h.say('from Delta', [ SUPPLIER, DELIVERY ] ) )
    expect( h.focus ).toHaveLength( 1 )
    expect( h.focus[ 0 ]!.content ).toContain(`is about: ${ WORDS }`)
    await h.settle( h.say('thanks') )
    expect( h.focus.at( -1 )!.content ).not.toContain('is about:')
    expect( h.kept.at( -1 )!.metadata!['about'] ).toEqual( [ 'web:ada' ] )
  } )

  it('a file shared is about what the words it came with were', async () => {
    const h = ear()
    await h.settle( h.say('the note', ABOUT, [ { name: 'note.md', text: 'weighed twice' } ] ) )
    expect( h.laid.find( p => p.metadata!['data'] === 'weighed twice')!.metadata!['about'] ).toEqual( ABOUT )
  } )

  it('a signal in the mind\'s own log, and two alike but for what they are about are two', async () => {
    const seen: Percept[] = [], laid: EntityInput[] = []
    const e = new SomatosensationEngine()
    e.attachBus( { publish: ( ev: { payload: Percept } ) => seen.push( ev.payload ), subscribe(){} } as never )
    e.attachPerceptTrace( p => laid.push( p as never ), () => 9 )
    for( const about of [ [ DELIVERY ], [ SUPPLIER ], undefined, [ DELIVERY ] ] )
      await e.sense( { kind: 'system', signal: 'late', data: {}, provenance: 'exafferent', ...( about ? { about } : {} ) } )
    await e.sense( { kind: 'webhook', source: 'carrier', payload: {}, headers: {}, provenance: 'exafferent', about: [ { id: ' erp:D-9 ', name: 'a\nb' } ] } as never )
    expect( seen.map( p => p.about ) ).toEqual( [ [ DELIVERY ], [ SUPPLIER ], undefined, [ DELIVERY ], [ { id: 'erp:D-9', name: 'a b' } ] ] )
    expect( new Set( laid.map( p => p.id ) ).size ).toBe( 4 )
    expect( laid[ 0 ]!.metadata!['about'] ).toEqual( [ DELIVERY ] )
    expect( laid[ 2 ]!.metadata ).not.toHaveProperty('about')
  } )
} )

// ── What is kept of it ────────────────────────────────────────

const percept = ( id: string, about: SignalReferent[], over: object = {} ): EntityInput => ( { id, type: 'percept',
  metadata: { tick: 2, category: 'somatosensation', salience: 0.9, summary: 'status changed', entityId: 'system:feed', provenance: 'exafferent', data: { late: true }, about, ...over } } )

/** What a mind noticed, held long enough to be a memory of it. */
async function noticed( about: SignalReferent[], ...known: EntityInput[] ){
  const sm = new DefaultStateManager(), wm = new WorkingMemory(), memory = new EpisodicConsolidator( { autoIndex: false } )
  const run = async ( e: { react: ( ...a: never[] ) => Promise<{ commands?: never }> }, tick: number ) =>
    sm.applyCommands( ( await e.react( 1000 as never, tick as never, { ...sm.snapshot(), tick } as never, ctx as never ) ).commands! )
  sm.applyCommands( { set: [ ...known, percept('p-1', about ) ] } )
  await run( wm as never, 2 )
  const item = sm.getEntity('wm-item-wm-percept-p-1')!
  const { id, type, metadata } = item
  sm.applyCommands( { set: [ { id, type, metadata: { ...metadata, activation: 0.9, attendedCount: 9 } } ] } )
  await run( memory as never, 3 )
  return { sm, memory, item, run }
}

describe('what was noticed stays about it', () => {
  const keid = mintReferentId('erp:D-9')
  const dossier: EntityInput[] = [
    { id: `ke-${ keid }`, type: 'known-entity', metadata: { keid, name: 'Cement delivery', nameBy: 'host', familiarity: 0.2, encounterCount: 1, vouched: [ { id: 'erp:D-9', is: 'co:delivery' } ] } },
    { id: 'kea-erp:D-9', type: 'known-entity-alias', metadata: { aliasKeid: 'erp:D-9', canonicalKeid: keid } },
  ]

  it('held in mind and remembered, it is found by the thing, and can still say which after the thing is forgotten', async () => {
    const { sm, memory, item } = await noticed( ABOUT, ...dossier )
    expect( item.metadata!['about'] ).toContain( keid )
    expect( ( item.metadata!['content'] as Record<string, unknown> )['about'] ).toEqual( ABOUT )
    for( const ref of [ 'erp:D-9', keid, 'Cement delivery' ] ) expect( memory.query( { about: [ ref ] } ), ref ).toHaveLength( 1 )
    expect( memory.query( { about: [ 'erp:D-1' ] } ) ).toEqual( [] )

    sm.applyCommands( { delete: [ `ke-${ keid }`, 'kea-erp:D-9' ] } )
    await memory.react( 1000 as never, 4 as never, { ...sm.snapshot(), tick: 4 } as never, ctx )
    for( const ref of [ 'erp:D-9', keid ] ) expect( memory.query( { about: [ ref ] } ), ref ).toHaveLength( 1 )

    const state   = { ...sm.snapshot(), tick: 5 } as ReadonlySimulationState
    const deps    = { workingMemory: null, goalManager: null, episodicConsolidator: memory, semanticIntegrator: null } as never
    const context = await buildExecutiveContext( state, deps )
    const [ back ] = await resolveRecall( [ { section: 'memories', query: 'erp:D-9', page: 1 } ], state, deps, context ) as Array<{ memories: { found: number } }>
    expect( back!.memories.found ).toBe( 1 )
    expect( buildUserMessage( { context, state, qualityModulation: 1, epistemicUncertainty: 0.3, deps: { summarizer: null }, focus: { title: 'T', content: '' }, mode: 'master', view: callView( 203_000, 8_096, 'system') } as never ) )
      .toContain(`\n  about: ${ WORDS }`)
  } )

  it('what the host gave no name is called what the mind calls it', async () => {
    const { sm, memory } = await noticed( [ { id: 'erp:D-9' } ], ...dossier )
    const context = await buildExecutiveContext( { ...sm.snapshot(), tick: 5 } as never, { workingMemory: null, goalManager: null, episodicConsolidator: memory, semanticIntegrator: null } as never )
    expect( context.percepts.map( p => p.about ) ).toEqual( [ [ { id: 'erp:D-9', name: 'Cement delivery' } ] ] )
  } )

  it('is searched for by its name, which is in neither the label nor the data', async () => {
    const texts: string[] = []
    const embedder = new MockEmbedder( 42 )
    const adapter  = new DefaultVectorMemoryAdapter( Object.assign( Object.create( embedder ), {
      embed:      ( t: string )   => { texts.push( t ); return embedder.embed( t ) },
      embedBatch: ( t: string[] ) => { texts.push( ...t ); return embedder.embedBatch( t ) } } ) as never, { dimensions: 128, minSimilarity: 0, seed: 42 } )
    const { memory } = await noticed( ABOUT )
    const [ episode ] = memory.getAllEpisodes()
    await adapter.index( episode!, episode!.content )
    expect( texts[ 0 ] ).toMatch( /status changed.* \(about Cement delivery \(delivery, erp:D-9\); supplier: Delta \(erp:S-4\)\)$/ )
  } )
} )

// ── A new life ────────────────────────────────────────────────

it('what a mind has something of its own about goes with it, its host\'s word for it too, and what only passed stays behind', async () => {
  const sm = new DefaultStateManager(), t = new KnownEntityTracker()
  const beat = async ( at: number ) => sm.applyCommands( ( await t.react( 1000 as never, at as never, { ...sm.snapshot(), tick: at } as never, ctx ) ).commands! )
  const kept = mintReferentId('erp:D-9')
  t.onCognitiveEvent( { type: 'senses.somatosensation.percept', salience: 0.5, payload: { domain: 'somatosensation', sourceEntityId: 'system:feed', raw: {}, about: [ DELIVERY, { ...DELIVERY, id: 'erp:D-1' } ] } } as never )
  await beat( 1 )
  sm.applyCommands( { set: [ { id: 'b-1', type: 'belief', metadata: { statement: 'came a week late', category: 'world_fact', about: [ kept ], confidence: 0.7, supportingEpisodes: 1, lastUpdatedAt: 1, tags: [], history: [] } } ] } )
  await beat( 2 )

  const pma = JSON.parse( JSON.stringify( new PMADistiller().distill('w', 'W', sm.snapshot() as never, 's') ) )
  const vouched = pma.relationships.filter( ( r: never ) => ( r as { dossier?: { vouched?: unknown } } ).dossier?.vouched )
  expect( vouched.map( ( r: { keid: string; dossier: object } ) => [ r.keid, r.dossier ] ) ).toEqual( [ [ kept, expect.objectContaining( { name: 'Cement delivery', nameBy: 'host', vouched: [ { id: 'erp:D-9', is: 'co:delivery' } ], aliases: [ 'erp:D-9' ] } ) ] ] )

  const { simulation, cognition } = assembleMind('woken', { id: 'woken', name: 'T', anatomy: 'reflex', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 0, maxTicks: 0,
    identity: { prompt: 'Test.', values: [ 'x' ], style: 'concise', traits: {} } } as never )
  new PMALoader().load( pma, simulation, cognition )
  const entities = simulation.stateManager.snapshot().entities
  expect( resolveKeid( entities as never, 'erp:D-9') ).toBe( kept )
  expect( entities.get(`ke-${ kept }`)!.metadata ).toMatchObject( { nameBy: 'host', vouched: [ { id: 'erp:D-9', is: 'co:delivery' } ] } )
} )
