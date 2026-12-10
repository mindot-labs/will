// ─────────────────────────────────────────────────────────────
// tests/unit/beliefs.merge.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * What the mind learned is what it holds (ONTOLOGY P0).
 *
 * Two beliefs merged when they shared a category and half their tags, whatever
 * they said. Every fact learned about anyone carried `social`, `known-entity` and
 * `keid:<id>` (its subject is `about` now), so four facts about two people became
 * ONE, with four supporting episodes, and the other three were gone. In the logs of four real minds 429 of
 * 867 beliefs went that way; of the 231 that could be matched to what was said,
 * 2 were repeats.
 *
 * Three faults sat beside it:
 *   - belief ids start again at 0 in a woken mind, so what a conversation taught
 *     today was saved over what one taught yesterday;
 *   - the master writes its own copy of every belief (FN11/FN12: the entity and
 *     the deferred write mirror each other). When the store merged that belief the
 *     copy stayed in state for good, and a restart brought it back as a second
 *     belief with the confidence the model had typed, 85 included;
 *   - the repeat was judged by its own evidence alone, so a fact told twenty times
 *     never moved, and a firm belief FELL each time it was seen again.
 *
 * Everything here goes through the real integrator. The older test of this path
 * (known.entity.facet-writepath) stubs the merging step, which is how a green
 * suite never saw any of it.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { SemanticIntegrator, type Belief } from '#faculties/semantic.engine/integrator'
import { buildStateCommands } from '#faculties/executive.engine/commands'
import { DeferredEffectQueue } from '#faculties/executive.engine/deferred.effects'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import { DefaultStateManager } from '#core/state.manager'
import { createContext } from '#core/utils'
import { setCompletionSource, clearCompletionSource, type LLMCompletionRecord } from '#core/completion.recorder'
import { assembleMind } from '#stem/mind'
import { mintReferentId } from '#cognition/social.identity'

const ctx = createContext('sim', 'run', 42 )

type Learned   = NonNullable<ExecutiveOutputFull['knownEntityUpdates']>
type NewBelief = NonNullable<ExecutiveOutputFull['newBeliefs']>[ number ]

const told = ( statement: string, over: Partial<NewBelief> = {} ): NewBelief => ( {
  statement, category: 'world_fact', confidence: 0.7, evidence: 'single_observation', tags: [ 'site' ], ...over,
} )

const belief = ( statement: string, over: Partial<Belief> = {} ): Belief => ( {
  id: `b-${ statement }-${ over.lastUpdatedAt ?? 1 }`, statement, category: 'world_fact', confidence: 0.7,
  supportingEpisodes: 1, lastUpdatedAt: 1, tags: [ 'site' ], ...over,
} )

const facetSaid = ( payload: { newBeliefs?: NewBelief[]; knownEntityUpdates?: Learned } ) => ( {
  type: 'executive.facet.progress', version: 1, sourceEngine: 'executive-facet', salience: 0.6,
  payload: { facetId: 'f1', tick: 5, ...payload },
} as never )

const FOUR_FACTS: Learned = [
  { keid: 'web:42', name: 'Mara',  learned: [ 'studies coral reefs', 'lives by the sea', 'is allergic to nuts' ] },
  { keid: 'web:77', name: 'Tomas', learned: [ 'repairs accordions' ] },
]
const FOUR_HELD = [
  'web:42 is allergic to nuts', 'web:42 lives by the sea',
  'web:42 studies coral reefs', 'web:77 repairs accordions',
]
/** The same four once the mind has a record of both: filed under who they are. */
const FOUR_KNOWN = FOUR_HELD.map( f => f.replace( /^\S+/, at => mintReferentId( at ) ) ).sort()

const bySubject = ( si: SemanticIntegrator ) => si.getBeliefs()
  .filter( b => b.about )
  .map( b => `${ b.about!.join(' + ') } ${ b.statement }`).sort()

const held = ( si: SemanticIntegrator ) => si.getBeliefs().map( b => b.statement ).sort()

/**
 * The master's path as the orchestrator runs it: the cycle's commands commit, the
 * mirroring writes run on the NEXT tick once the commit is seen, and the store
 * persists after that. `sm` is what a snapshot would hold.
 */
function master( sm = new DefaultStateManager(), si = new SemanticIntegrator() ){
  const queue = new DeferredEffectQueue()
  let tick = 0
  const beat = async ( output?: Partial<ExecutiveOutputFull> ) => {
    tick++
    const snap = sm.snapshot()
    queue.flush( snap, tick )
    queue.markReactTick( tick )
    const all = []
    if( output ){
      const footprint = { tickObserved: tick, entityIds: [] } as never
      const { commands, effects } = buildStateCommands(
        { actions: [], reasoning: 'r', confidence: 0.6, ...output } as ExecutiveOutputFull,
        footprint, snap, { semanticIntegrator: si } as never, [] )
      queue.enqueue( tick, effects )
      all.push( commands )
    }
    const r = await si.react( 1000 as never, tick as never, snap, ctx )
    if( r.commands ) all.push( r.commands )
    for( const c of all ) sm.applyCommands( c )
  }
  const inState = () => sm.getEntitiesByType('belief')
  /** A new mind woken on the state this one left. */
  const restart = async () => { const woken = new SemanticIntegrator(); await woken.react( 1000 as never, ( tick + 1 ) as never, sm.snapshot(), ctx ); return woken }
  return { sm, si, beat, inState, restart }
}

/**
 * A whole assembled mind whose model answers with what `answers` says: its text goes
 * through the parser, the executive or a facet, the bus, the commit and the store.
 */
function wholeMind( id: string, answers: ( asked: string ) => Partial<ExecutiveOutputFull>, executiveInterval: number ){
  let asked = 0, quiet = false
  setCompletionSource( id, { nextCompletion: ( tick, systemPrompt, userMessage ) => {
    const { newBeliefs, knownEntityUpdates } = quiet ? {} : ( asked++, answers( userMessage ) )
    const reasoning = [ 'I take stock of what I know.',
      newBeliefs         ? `[BELIEFS]\n${ JSON.stringify( { newBeliefs } ) }\n[/BELIEFS]` : '',
      knownEntityUpdates ? `[KNOWN_ENTITIES]\n${ JSON.stringify( { knownEntityUpdates } ) }\n[/KNOWN_ENTITIES]` : '' ].join('\n')
    return { tick, systemPrompt, userMessage, inputTok: 0, outputTok: 0,
      text: JSON.stringify( { actions: [ { type: 'wait', reasoning: 'r', expectedOutcome: 'o' } ], reasoning, confidence: 0.6 } ) } as LLMCompletionRecord
  } } )
  const mind = assembleMind( id, {
    id, name: 'M', profile: null, identity: { prompt: 'probe', values: [ 'x' ], traits: {}, style: 'x' },
    anatomy: 'mind', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 0,
    randomSeed: 1, executiveInterval, testMode: true, clock: { fixedDeltaMs: 1000, startTime: 0 },
  } )
  const line = ( id: string, statement: unknown, confidence: unknown ) => `${ id } ${ statement } ${ ( confidence as number ).toFixed( 6 ) }`
  return {
    ...mind,
    asked:   () => asked,
    quiet:   () => { quiet = true },
    inMind:  () => mind.cognition.semanticIntegrator.getBeliefs().map( b => line( b.id, b.statement, b.confidence ) ).sort(),
    inState: () => [ ...mind.simulation.stateManager.snapshot().entities.values() ].filter( e => e.type === 'belief')
      .map( e => line( e.id, e.metadata!['statement'], e.metadata!['confidence'] ) ).sort(),
  }
}

afterEach( () => [ 'merge-facet', 'merge-master' ].forEach( clearCompletionSource ) )

// ─────────────────────────────────────────────────────────────

describe('four facts in, four held', () => {

  it('in a conversation: from what the model wrote, through a whole mind', async () => {
    const talk = 'Mara and Tomas are telling me about themselves.'
    let heard = 0
    const w = wholeMind('merge-facet', asked => ( asked.includes( talk ) ? ( heard++, { knownEntityUpdates: FOUR_FACTS } ) : {} ), 2 )
    await w.simulation.step( 8 )                       // a facet needs the executive to have run once
    const { handle } = w.cognition.executiveEngine.spawnFacet('conversation')
    handle!.setFocus( { title: 'Active Conversation', function: 'conversation', content: talk } )
    await handle!.report( { type: 'message', payload: { content: 'hello' } } as never )
    await w.simulation.step( 4 )
    expect( heard ).toBe( 1 )                          // the conversation, and no one else, was told
    expect( bySubject( w.cognition.semanticIntegrator ) ).toEqual( FOUR_KNOWN )
    for( const b of w.cognition.semanticIntegrator.getBeliefs().filter( b => b.about ) )
      expect( b.supportingEpisodes ).toBe( 1 )         // nobody's evidence was counted towards another's
    expect( w.inState() ).toEqual( w.inMind() )
  } )

  it('by the master: from what the model wrote, through a whole mind that says it all again', async () => {
    const w = wholeMind('merge-master', () => ( {
      knownEntityUpdates: FOUR_FACTS, newBeliefs: [ told('the north gate opens at six', { confidence: 85 } ) ],
    } ), 2 )
    await w.simulation.step( 24 )
    expect( w.asked() ).toBeGreaterThan( 2 )
    expect( bySubject( w.cognition.semanticIntegrator ) ).toEqual( FOUR_KNOWN )
    const gate = w.cognition.semanticIntegrator.getBeliefs().filter( b => b.statement.includes('north gate') )
    expect( gate ).toHaveLength( 1 )
    expect( gate[0]!.supportingEpisodes ).toBeGreaterThan( 1 )
    expect( gate[0]!.confidence ).toBeLessThanOrEqual( 0.97 )
    // Between a cycle's commit and the store's next pass its copies are in state, so settle first.
    w.quiet(); await w.simulation.step( 6 )
    expect( w.inState() ).toEqual( w.inMind() )
  } )

  it('by the master: in mind, in state, and after a restart', async () => {
    const m = master()
    await m.beat( { knownEntityUpdates: FOUR_FACTS } )
    await m.beat(); await m.beat()
    expect( bySubject( m.si ) ).toEqual( FOUR_HELD )
    expect( m.inState() ).toHaveLength( 4 )
    expect( bySubject( await m.restart() ) ).toEqual( FOUR_HELD )
  } )

  it('keeps the same fact about two people as two facts', () => {
    const si = new SemanticIntegrator()
    si.onCognitiveEvent( facetSaid( { knownEntityUpdates: [
      { keid: 'web:42', learned: [ 'is allergic to nuts' ] }, { keid: 'web:77', learned: [ 'is allergic to nuts' ] },
    ] } ) )
    expect( bySubject( si ) ).toEqual( [ 'web:42 is allergic to nuts', 'web:77 is allergic to nuts' ] )
  } )

  it('keeps a belief the model filed under nothing', () => {
    const si = new SemanticIntegrator()
    si.onCognitiveEvent( facetSaid( { newBeliefs: [ told('the bell is cracked', { tags: undefined } as never ), told('the crane is out of service') ] } ) )
    expect( held( si ) ).toEqual( [ 'the bell is cracked', 'the crane is out of service' ] )
  } )

  it('keeps ordinary beliefs that only share their tags', () => {
    const si = new SemanticIntegrator()
    si.onCognitiveEvent( facetSaid( { newBeliefs: [ told('the north gate opens at six'), told('the crane is out of service') ] } ) )
    expect( held( si ) ).toEqual( [ 'the crane is out of service', 'the north gate opens at six' ] )
  } )
} )

describe('two statements that differ are two beliefs, however alike the words', () => {
  // Word overlap called most of these the same; the first two scored 1.0.
  it.each( [
    [ 'is allergic to nuts',                   'is not allergic to nuts' ],
    [ 'Ines manages Mara',                     'Mara manages Ines' ],
    [ 'prefers morning meetings on Monday',    'prefers morning meetings on Friday' ],
    [ 'her daughter is called Ines',           'her son is called Ines' ],
    [ 'delivery D-9 is late',                  'delivery D-12 is late' ],
    [ 'the cold room is at -5',                'the cold room is at 5' ],
    [ 'the dose is 2.5 ml',                    'the dose is 25 ml' ],
    [ 'keep the load < 40',                    'keep the load > 40' ],
    [ 'I am effective at coding tasks',        'I am effective at planning tasks' ],
    [ 'I frequently encounter situations of type: goal', 'I frequently encounter situations of type: percept' ],
  ] )('%s | %s', ( a, b ) => {
    const si = new SemanticIntegrator()
    si.integrateExecutiveBelief( belief( a ) )
    si.integrateExecutiveBelief( belief( b ) )
    expect( held( si ) ).toEqual( [ a, b ].sort() )
  } )

  it('keeps one sentence filed under two categories as two', () => {
    const si = new SemanticIntegrator()
    si.integrateExecutiveBelief( belief('the gate sticks when it is cold') )
    si.integrateExecutiveBelief( belief('the gate sticks when it is cold', { id: 'other', category: 'causal_rule' } ) )
    expect( si.getBeliefs() ).toHaveLength( 2 )
  } )
} )

describe('the same thing said again reinforces', () => {

  it.each( [
    [ 'capitals',       'The North Gate opens at six' ],
    [ 'a full stop',    'the north gate opens at six.' ],
    [ 'a comma',        'the north gate, opens at six' ],
    [ 'spacing',        '  the north  gate opens at six\n' ],
  ] )('whatever the %s', ( _, again ) => {
    const si = new SemanticIntegrator()
    si.integrateExecutiveBelief( belief('the north gate opens at six') )
    si.integrateExecutiveBelief( belief( again, { id: 'again', lastUpdatedAt: 9 } ) )
    expect( si.getBeliefs() ).toHaveLength( 1 )
    expect( si.getBeliefs()[0] ).toMatchObject( { statement: 'the north gate opens at six', supportingEpisodes: 2, lastUpdatedAt: 9 } )
    expect( si.getBeliefs()[0]!.history!.at( -1 )!.cause ).toBe('reinforced')
  } )

  it('and keeps every tag it was filed under', () => {
    const si = new SemanticIntegrator()
    si.integrateExecutiveBelief( belief('the north gate opens at six', { tags: [ 'gate', 'site' ] } ) )
    si.integrateExecutiveBelief( belief('the north gate opens at six', { id: 'again', tags: [ 'opening-hours', 'gate' ] } ) )
    expect( si.getBeliefs() ).toHaveLength( 1 )
    expect( si.getBeliefs()[0]!.tags ).toEqual( [ 'gate', 'site', 'opening-hours' ] )
  } )

  const repeated = ( first: Partial<Belief>, again: Partial<Belief>, times = 1 ) => {
    const si = new SemanticIntegrator()
    const trail = [ ( si.integrateExecutiveBelief( belief('x', first ) ), si.getBeliefs()[0]!.confidence ) ]
    for( let i = 0; i < times; i++ ){
      si.integrateExecutiveBelief( belief('x', { id: `again-${ i }`, ...again } ) )
      trail.push( si.getBeliefs()[0]!.confidence )
    }
    return trail
  }

  it('rises towards what the mind says of it, never past', () => {
    const trail = repeated( { confidence: 0.7 }, { confidence: 0.7 }, 20 )
    expect( trail[0] ).toBeCloseTo( 0.60, 6 )           // one sighting supports 0.60
    expect( trail[1] ).toBeCloseTo( 0.65, 6 )
    for( let i = 1; i < trail.length; i++ ) expect( trail[ i ]! ).toBeGreaterThan( trail[ i - 1 ]! - 1e-9 )
    expect( trail.at( -1 )! ).toBeCloseTo( 0.70, 3 )
    expect( trail.at( -1 )! ).toBeLessThanOrEqual( 0.70 )
  } )

  it('does not lose ground when it is seen again and the mind is surer', () => {
    const [ before, after ] = repeated( { confidence: 0.9, supportingEpisodes: 8 }, { confidence: 0.95, supportingEpisodes: 1 } )
    expect( before ).toBeCloseTo( 0.82, 6 )
    expect( after ).toBeCloseTo( 0.82, 6 )              // was 0.71: judged as if this sighting were all there is
  } )

  it('does not lose ground when a review had raised it above its evidence', () => {
    const si = new SemanticIntegrator()
    si.restoreBeliefs( [ belief('x', { id: 'raised', confidence: 0.95 } ) ] )
    si.integrateExecutiveBelief( belief('x', { confidence: 0.95 } ) )
    expect( si.getBeliefs()[0]!.confidence ).toBeCloseTo( 0.95, 6 )
  } )

  it('is as fresh as the last time it was heard, whichever report lands last', () => {
    const si = new SemanticIntegrator()
    si.integrateExecutiveBelief( belief('x', { lastUpdatedAt: 900 } ) )
    si.integrateExecutiveBelief( belief('x', { id: 'late', lastUpdatedAt: 850 } ) )    // the master's write runs after its cycle
    expect( si.getBeliefs()[0]!.lastUpdatedAt ).toBe( 900 )
  } )

  it('a fact from a conversation is dated when it was learned', async () => {
    // A mind woken at tick 9,000 whose store has made no pass yet.
    const si = new SemanticIntegrator()
    await si.react( 1000 as never, 9_000 as never, new DefaultStateManager().snapshot(), ctx )
    const e = facetSaid( { newBeliefs: [ told('the bell is cracked') ], knownEntityUpdates: [ { keid: 'web:42', learned: [ 'studies coral reefs' ] } ] } ) as { payload: { tick: number } }
    e.payload.tick = 9_004
    si.onCognitiveEvent( e as never )
    expect( si.getBeliefs().map( b => b.lastUpdatedAt ) ).toEqual( [ 9_004, 9_004 ] )
  } )

  it('loses ground when the mind says it with doubt', () => {
    const [ before, after ] = repeated( { confidence: 0.9, supportingEpisodes: 8 }, { confidence: 0.3, supportingEpisodes: 1 } )
    expect( after! ).toBeLessThan( before! - 0.2 )
  } )

  it('is held to what all its evidence supports, and nothing is ever certain', () => {
    expect( repeated( { confidence: 1 }, { confidence: 1 }, 2 ).at( -1 )! ).toBeLessThanOrEqual( 0.72 )    // three sightings
    expect( repeated( { confidence: 1 }, { confidence: 1 }, 60 ).at( -1 )! ).toBeLessThanOrEqual( 0.97 )
  } )
} )

describe('one belief in mind is one belief in state', () => {

  it('a repeat by the master leaves no second copy, before or after a restart', async () => {
    const m = master()
    await m.beat( { newBeliefs: [ told('the north gate opens at six', { confidence: 0.8 } ) ] } )
    await m.beat(); await m.beat()
    await m.beat( { newBeliefs: [ told('The north gate opens at six.', { confidence: 85 } ) ] } )
    await m.beat(); await m.beat()
    expect( m.si.getBeliefs() ).toHaveLength( 1 )
    expect( m.inState().map( e => e.id ) ).toEqual( m.si.getBeliefs().map( b => b.id ) )
    const woken = await m.restart()
    expect( woken.getBeliefs().map( b => [ b.id, b.confidence, b.supportingEpisodes ] ) )
      .toEqual( m.si.getBeliefs().map( b => [ b.id, b.confidence, b.supportingEpisodes ] ) )
  } )

  it('asks for no deletion of a copy that was never written (a conversation writes none)', async () => {
    const si = new SemanticIntegrator()
    const sm = new DefaultStateManager()
    for( let i = 0; i < 2; i++ ) si.onCognitiveEvent( facetSaid( { newBeliefs: [ told('the north gate opens at six') ] } ) )
    expect( ( await si.react( 1000 as never, 1 as never, sm.snapshot(), ctx ) ).commands!.delete ).toEqual( [] )
  } )

  it('never deletes a belief it holds, though a repeat came under its id', async () => {
    const si = new SemanticIntegrator(), sm = new DefaultStateManager()
    si.restoreBeliefs( [ belief('the gate sticks', { id: 'one' } ), belief('the gate sticks', { id: 'two' } ) ] )
    sm.applyCommands( ( await si.react( 1000 as never, 3 as never, sm.snapshot(), ctx ) ).commands! )
    si.integrateExecutiveBelief( belief('the gate sticks', { id: 'two', lastUpdatedAt: 4 } ) )   // reinforces `one`
    const { commands } = await si.react( 1000 as never, 5 as never, sm.snapshot(), ctx )
    expect( commands!.delete ).toEqual( [] )
    sm.applyCommands( commands! )
    expect( sm.getEntitiesByType('belief').map( e => e.id ).sort() ).toEqual( [ 'one', 'two' ] )
  } )

  it('a day of facts is not written over the day before', async () => {
    const sm = new DefaultStateManager()
    let tick = 0
    const day = async ( fact?: string ) => {
      const si = new SemanticIntegrator()
      const beat = async () => sm.applyCommands( ( await si.react( 1000 as never, ++tick as never, sm.snapshot(), ctx ) ).commands! )
      await beat()
      if( fact ) si.onCognitiveEvent( facetSaid( { knownEntityUpdates: [ { keid: 'web:42', learned: [ fact ] } ] } ) )
      await beat()
      return si
    }
    await day('studies coral reefs'); await day('lives by the sea'); await day('is allergic to nuts')
    const si = await day()
    expect( held( si ) ).toEqual( [ 'is allergic to nuts', 'lives by the sea', 'studies coral reefs' ] )
    expect( new Set( si.getBeliefs().map( b => b.id ) ).size ).toBe( 3 )
    expect( sm.getEntitiesByType('belief') ).toHaveLength( 3 )
  } )

  it('the master forming a belief under an id already held writes over neither', async () => {
    const m = master()
    m.si.restoreBeliefs( [ belief('the crane is out of service', { id: 'belief-executive-1-0' } ) ] )   // from an artifact: its ticks start again
    await m.beat( { newBeliefs: [ told('the north gate opens at six') ] } )
    await m.beat(); await m.beat()
    expect( held( m.si ) ).toEqual( [ 'the crane is out of service', 'the north gate opens at six' ] )
    expect( m.inState().map( e => e.metadata!['statement'] ).sort() ).toEqual( held( m.si ) )
    expect( held( await m.restart() ) ).toEqual( held( m.si ) )
  } )

  it('logs a belief as merged only when it was', () => {
    const si = new SemanticIntegrator(), log: Array<Record<string, unknown>> = []
    si.attachSessionLogger( { write: ( e: Record<string, unknown> ) => { log.push( e ) } } as never )
    si.integrateExecutiveBelief( belief('a', { id: 'x' } ) )
    si.integrateExecutiveBelief( belief('b', { id: 'x' } ) )      // same id, another belief
    si.integrateExecutiveBelief( belief('a', { id: 'y' } ) )
    expect( log.map( e => [ e['id'], e['merged'] ] ) ).toEqual( [ [ 'x', false ], [ 'x~2', false ], [ 'x', true ] ] )
  } )

  it('takes in a copy left by an older version at what its evidence supports', async () => {
    const sm = new DefaultStateManager()
    sm.applyCommands( { set: [
      // The master's own copy: no history, no last-update, the model's number as typed.
      { id: 'copy', type: 'belief', metadata: { statement: 'the gate sticks', category: 'world_fact', confidence: 85, supportingEpisodes: 1, tags: [] } },
      // The store's: as it was, though it stands above its evidence (a review raised it).
      { id: 'own',  type: 'belief', metadata: { statement: 'the crane is out', category: 'world_fact', confidence: 0.95, supportingEpisodes: 1, lastUpdatedAt: 3, tags: [], history: [] } },
      { id: 'bad',  type: 'belief', metadata: { statement: 'the bell is cracked', category: 'world_fact', confidence: 40, supportingEpisodes: 1, lastUpdatedAt: 3, tags: [], history: [] } },
    ] } )
    const si = new SemanticIntegrator()
    await si.react( 1000 as never, 4 as never, sm.snapshot(), ctx )
    expect( Object.fromEntries( si.getBeliefs().map( b => [ b.id, b.confidence ] ) ) ).toEqual( { copy: 0.60, own: 0.95, bad: 1 } )
  } )
} )
