// ─────────────────────────────────────────────────────────────
// tests/unit/facts.have-subjects.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * A fact says whom it is about, and is found under them (ONTOLOGY P1, §4.3).
 *
 * The prompt showed "is allergic to nuts" among the mind's beliefs and nothing said
 * who was. The subject was a tag, dropped on the way to the line; it was whatever the
 * model had typed, so one person's facts stood under their address, their first name,
 * and never under them; and neither seat's closing list named the block that records
 * what was learned about anyone.
 *
 * So these go through a whole mind where they can, and read the line the mind reads.
 * The executive and a facet are one mind: what one learns the other knows, and both are
 * shown it in the same words.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { SemanticIntegrator, type Belief } from '#faculties/semantic.engine/integrator'
import { beliefEntity } from '#faculties/semantic.engine/types'
import { buildStateCommands, publishLearned } from '#faculties/executive.engine/commands'
import { buildExecutiveContext, resolveRecall, KNOWN_SHOWN } from '#faculties/executive.engine/context'
import { FACTS_SHOWN, FACTS_SHOWN_WITH } from '#faculties/executive.engine/beliefs.view'
import { buildUserMessage, PromptFactory, type FocusSection } from '#faculties/executive.engine/prompt.factory'
import { OUTPUT_BLOCKS, CONVERSATION_BLOCKS, parseResponse } from '#faculties/executive.engine/parser'
import { CONVERSATION_OUTPUT_FORMAT } from '#senses/audition.engine/engine'
import { KnownEntityTracker } from '#faculties/known.entity.tracker'
import { AttachmentEvaluator } from '#faculties/attachment.evaluator'
import { composeOutput } from '#cognition/cache/composition'
import { conceptIdOf, mintReferentId, resolveKeid, resolverOf, subjectResolverOf, resolveSubjects } from '#cognition/social.identity'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import type { ReadonlySimulationState, EntityInput } from '#core/types'
import { DefaultStateManager } from '#core/state.manager'
import { createContext } from '#core/utils'
import { clearCompletionSource } from '#core/completion.recorder'
import { alias, entryOf, section, someone, wholeMind as wholeMindOf } from './helpers/whole.mind'

const ctx  = createContext('sim', 'run', 42 )
const MARA = mintReferentId('web:42'), TOMAS = mintReferentId('web:77')

// ── A mind that knows people ──────────────────────────────────

const BOTH = [
  someone( MARA,  { name: 'Mara',  lastSeenTick: 2, handles: [ { keid: 'web:dm:42', private: true, lastSeenTick: 1 } ] } ), alias('web:42', MARA ),
  someone( TOMAS, { name: 'Tomas' } ), alias('web:77', TOMAS ),
]

const knowing = ( ...entities: EntityInput[] ): ReadonlySimulationState => {
  const sm = new DefaultStateManager()
  sm.applyCommands( { set: entities } )
  return { ...sm.snapshot(), tick: 100 } as ReadonlySimulationState
}

const belief = ( statement: string, over: Partial<Belief> = {} ): Belief => ( {
  id: `b-${ statement }-${ over.about?.join() ?? '' }`, statement, category: 'social_belief', confidence: 0.6, supportingEpisodes: 1, lastUpdatedAt: 100, tags: [], ...over,
} )

const holding = ( ...beliefs: Belief[] ) => ( { workingMemory: null, goalManager: null, episodicConsolidator: null, semanticIntegrator: { getBeliefs: () => beliefs } } as never )

const FOCUS: FocusSection = { title: 'T', content: 'c' }

/** What the mind is shown, from one state and what it holds. */
async function shown( state: ReadonlySimulationState, beliefs: Belief[], o: { attending?: string[]; focus?: FocusSection; mode?: 'master' | 'facet'; goals?: unknown[]; recall?: unknown[] } = {} ){
  const deps = { ...( holding( ...beliefs ) as object ), goalManager: o.goals ? { getActiveGoals: () => o.goals } : null } as never
  const context = await buildExecutiveContext( state, deps, undefined, o.attending )
  const broughtBack = o.recall ? await resolveRecall( o.recall as never, state, deps, context ) : undefined
  const prompt = buildUserMessage( { context, state, qualityModulation: 1, epistemicUncertainty: 0.3, deps: { summarizer: null },
    focus: o.focus ?? FOCUS, mode: o.mode ?? 'master', ...( broughtBack ? { broughtBack } : {} ) } as never )
  return { context, prompt, people: section( prompt, 'Who and What I Know'), beliefs: section( prompt, 'My Beliefs'), back: section( prompt, 'Brought Back') }
}

/** The same, knowing them both. */
const wholeMind = ( id: string, answers: Parameters<typeof wholeMindOf>[1], entities = BOTH ) => wholeMindOf( id, answers, entities )
const MINDS = [ 'subj-facet', 'subj-master', 'subj-both', 'subj-outreach' ]
afterEach( () => MINDS.forEach( clearCompletionSource ) )

// ─────────────────────────────────────────────────────────────

describe('what is learned about someone is read on their line, whichever seat learned it', () => {

  it('learned in a conversation, by name; read by the executive', async () => {
    const w = wholeMind('subj-facet', asked => asked.includes('Mara tells me')
      ? { knownEntityUpdates: [ { keid: 'Mara', learned: [ 'is allergic to nuts' ] } ] } : {} )
    await w.simulation.step( 8 )
    await w.talk('Mara tells me what she cannot eat.')
    await w.simulation.step( 8 )
    expect( w.held().find( b => b.statement === 'is allergic to nuts')!.about ).toEqual( [ MARA ] )
    const last = w.executive()
    expect( last ).not.toContain('Mara tells me')          // the executive's prompt, not the conversation's
    expect( entryOf( section( last, 'Who and What I Know'), 'Mara') ).toContain('\n  - is allergic to nuts (confidence: ')
    expect( entryOf( section( last, 'Who and What I Know'), 'Tomas') ).not.toContain('nuts')
    expect( section( last, 'My Beliefs') ).not.toContain('nuts')
  } )

  it('learned by the executive, by address; read in a conversation', async () => {
    let told = 0
    const w = wholeMind('subj-master', asked => !asked.includes('We talk of lunch') && told++ === 0
      ? { knownEntityUpdates: [ { keid: 'web:42', learned: [ 'is allergic to nuts' ] } ] } : {} )
    await w.simulation.step( 12 )
    await w.talk('We talk of lunch.')
    await w.simulation.step( 1 )
    const facet = w.facet('We talk of lunch')
    expect( entryOf( section( facet, 'Who and What I Know'), 'Mara') ).toContain('\n  - is allergic to nuts (confidence: ')
  } )

  it('a belief formed while reaching out is the mind\'s too, though that focus keeps only the words said', async () => {
    const w = wholeMind('subj-outreach', asked => asked.includes('I reach out')
      ? { newBeliefs: [ { statement: 'prefers to be written to in the evening', category: 'social_belief', confidence: 0.6, evidence: 'single_observation', tags: [], about: [ 'Tomas' ] } ] } : {} )
    await w.simulation.step( 8 )
    await w.talk('I reach out to Tomas.', { extractDecision: () => ( { reply: 'hello' } ) } as never )
    await w.simulation.step( 2 )
    expect( w.held().map( b => [ b.statement, b.about ] ) ).toContainEqual( [ 'prefers to be written to in the evening', [ TOMAS ] ] )
  } )

  it('the same output through either seat leaves the same beliefs', async () => {
    const output = {
      newBeliefs: [ { statement: 'the north gate opens at six', category: 'world_fact', confidence: 0.7, evidence: 'recurring_pattern', tags: [ 'gate' ] },
                    { statement: 'Mara waters the ferns', category: 'social_belief', confidence: 0.7, evidence: 'single_observation', tags: [], about: 'Mara' as never },
                    { statement: 'I hedge when unsure', category: 'self_belief', confidence: 0.7, evidence: 'single_observation', tags: [], about: [ 'agent-self' ] } ],
      knownEntityUpdates: [ { keid: 'web:dm:42', learned: [ 'studies coral reefs' ] }, { keid: 'Tomas', learned: 'repairs accordions' as never }, { keid: 'agent-self', learned: [ 'x' ] } ],
    } as Partial<ExecutiveOutputFull>
    const state  = knowing( ...BOTH )
    const what   = ( si: SemanticIntegrator ) => si.getBeliefs().map( ( { statement, category, confidence, supportingEpisodes, tags, about, lastUpdatedAt } ) =>
      ( { statement, category, confidence, supportingEpisodes, tags, about, lastUpdatedAt } ) )

    const master = new SemanticIntegrator(), facet = new SemanticIntegrator()
    for( const si of [ master, facet ] ) await si.react( 1000 as never, 100 as never, state, ctx )
    const { commands, effects } = buildStateCommands( { actions: [], reasoning: 'r', confidence: 0.6, ...output } as ExecutiveOutputFull,
      { tickObserved: 100, entityIds: [] } as never, state, { semanticIntegrator: master } as never, [] )
    effects.forEach( fx => fx() )
    facet.onCognitiveEvent( { type: 'executive.facet.progress', version: 1, sourceEngine: 'f', salience: 0.6, payload: { facetId: 'f1', tick: 100, ...output } } as never )

    expect( what( facet ) ).toEqual( what( master ) )
    expect( what( master ).map( b => b.about ) ).toEqual( [ undefined, [ MARA ], undefined, [ MARA ], [ TOMAS ] ] )
    // The executive's own copy in state says the same of each, or a restart would lose it.
    expect( commands.set!.filter( e => e.type === 'belief').map( e => e.metadata!['about'] ) ).toEqual( what( master ).map( b => b.about ) )
  } )
} )

describe('one mind, one prompt', () => {

  const held = [
    belief('is allergic to nuts', { about: [ MARA ] } ), belief('repairs accordions', { about: [ TOMAS ] } ),
    belief('the north gate opens at six', { category: 'world_fact' } ),
  ]

  it('the executive and a facet with the same person are shown the same people and the same beliefs', async () => {
    const state  = knowing( ...BOTH )
    const master = await shown( state, held, { attending: [ 'web:42' ] } )
    const facet  = await shown( state, held, { attending: [ 'web:42' ], mode: 'facet' } )
    expect( master.people ).toContain('is allergic to nuts')
    expect( master.beliefs ).toContain('north gate')
    expect( facet.people ).toBe( master.people )
    expect( facet.beliefs ).toBe( master.beliefs )
  } )

  it('a conversation, and the executive while it is open, both have that person in view with more of what is known', async () => {
    const crowd = Array.from( { length: 8 }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i } ) )
    const w = wholeMind('subj-both', () => ( {} ), [ ...crowd, ...BOTH ] )
    const facts = [ 'is allergic to nuts', 'lives by the sea', 'studies coral reefs', 'keeps two cats', 'plays the cello', 'was born in Faro' ]
    w.cognition.semanticIntegrator.restoreBeliefs( facts.map( f => belief( f, { about: [ MARA ], lastUpdatedAt: 1 } ) ) )
    await w.simulation.step( 8 )
    expect( section( w.executive(), 'Who and What I Know') ).not.toContain('- Mara')      // eight others were met since

    await w.talk('We are talking.', { subjectEntityId: 'web:42', subjectName: 'Mara' } )
    await w.simulation.step( 4 )
    const facet = w.facet('We are talking.'), master = w.executive()
    expect( master ).toContain('## In Conversation Now')
    for( const prompt of [ facet, master ] ){
      const people = section( prompt, 'Who and What I Know')
      expect( people.split('\n')[1] ).toMatch( /^- Mara/ )                   // first, and
      for( const f of facts ) expect( entryOf( people, 'Mara') ).toContain( f )   // all six, not four
    }
  } )

  it('every block the instructions describe is on the list both seats are given, and is read', async () => {
    const { context } = await shown( knowing(), [] )
    const described = [ ...PromptFactory.buildSystemPrompt( { context, focus: FOCUS, deps: { summarizer: null }, mode: 'facet' } )
      .matchAll( /^\[([A-Z_]+)\]\n(\{[\s\S]*?\})\n\[\/\1\]/gm ) ].map( m => m[1]! )
    expect( [ ...described ].sort() ).toEqual( [ ...OUTPUT_BLOCKS ].sort() )
    for( const mode of [ 'master', 'facet' ] as const )
      expect( PromptFactory.buildOutputFormatInstruction( mode ) ).toContain(`Available tags: ${ OUTPUT_BLOCKS.join(', ') }.`)

    // A conversation's own format is the shorter list, and getting to know them is on it.
    expect( CONVERSATION_BLOCKS ).toContain('KNOWN_ENTITIES')
    expect( CONVERSATION_BLOCKS.every( b => OUTPUT_BLOCKS.includes( b ) ) ).toBe( true )
    expect( CONVERSATION_OUTPUT_FORMAT ).toContain(`Available reasoning tags: ${ CONVERSATION_BLOCKS.join(', ') }.`)

    const read: Record<typeof OUTPUT_BLOCKS[number], [ string, object ]> = {
      PLANS: [ 'plans', { plans: [ { goalId: 'g', status: 'draft', action: 'draft', steps: [], estimatedCost: 1, feasibility: 1 } ] } ],
      BELIEFS: [ 'newBeliefs', { newBeliefs: [ { statement: 's' } ] } ],
      INTROSPECTION: [ 'introspection', { introspection: { explanation: 'e' } } ],
      NARRATIVE: [ 'narrative', { narrative: 'n' } ],
      IDENTITY: [ 'identityUpdates', { identityUpdates: { values: [ 'v' ] } } ],
      KNOWN_ENTITIES: [ 'knownEntityUpdates', { knownEntityUpdates: [ { keid: 'k', learned: [ 'l' ] } ] } ],
      GOALS_NEW: [ 'newGoals', { newGoals: [ { description: 'd', priority: 0.5, tags: [] } ] } ],
      GOALS_ABANDON: [ 'goalsToAbandon', { goalsToAbandon: [ { goalId: 'g', reason: 'r' } ] } ],
      GOALS_REPRIORITIZE: [ 'goalsToReprioritize', { goalsToReprioritize: [ { goalId: 'g', newPriority: 0.5, reason: 'r' } ] } ],
      SELF_OBS: [ 'selfObservations', { selfObservations: [ 'o' ] } ],
      SKILLS: [ 'newSkills', { newSkills: [ { id: 'i', composedOf: [ 'a', 'b' ] } ] } ],
      RECALL: [ 'recall', { recall: [ { section: 'known', page: 2 } ] } ],
    }
    for( const block of OUTPUT_BLOCKS ){
      const [ field, payload ] = read[ block ]
      const out = parseResponse( JSON.stringify( { actions: [], confidence: 0.5, reasoning: `Thinking.\n[${ block }]\n${ JSON.stringify( payload ) }\n[/${ block }]` } ), knowing(), [] )
      expect( ( out as unknown as Record<string, unknown> )[ field ], block ).toBeDefined()
    }
  } )
} )

describe('what is shown, and what is only counted', () => {

  it('the strongest facts on the line, how many more, and the request that brings them', async () => {
    const facts = Array.from( { length: 9 }, ( _, i ) => belief(`likes flower number ${ i }`, { about: [ MARA ], confidence: 0.9 - i * 0.05 } ) )
    const { people, context, back } = await shown( knowing( ...BOTH ), [ ...facts, belief('the kiln is cold', { category: 'world_fact' } ) ],
      { recall: [ { section: 'beliefs', query: 'Mara', page: 1 } ] } )
    const mara = entryOf( people, 'Mara')
    expect( mara.match( /likes flower number \d/g ) ).toEqual( [ 0, 1, 2, 3 ].map( i => `likes flower number ${ i }` ) )
    expect( mara ).toContain(`${ 9 - FACTS_SHOWN } more not in view — {"recall": [{"section":"beliefs","query":"Mara"}]} brings them.`)
    expect( context.beliefsOmitted ).toBe( 9 - FACTS_SHOWN )
    expect( back ).toContain('Beliefs I hold about "Mara" — 9 found')         // and nothing that is not about them
    expect( back ).toContain('Mara: likes flower number 8 (confidence: ')
    expect( back ).not.toContain('kiln')
  } )

  it('asks for someone without a name by where they are reached', async () => {
    const who   = mintReferentId('web:9'), other = mintReferentId('web:8')
    const state = knowing( someone( who, { handles: [ { keid: 'web:9', private: true } ] } ), someone( other, { handles: [ { keid: 'web:8', private: true } ] } ) )
    const facts = Array.from( { length: FACTS_SHOWN + 1 }, ( _, i ) => belief(`likes flower number ${ i }`, { about: [ who ] } ) )
    const { people, back } = await shown( state, [ ...facts, belief('sings', { about: [ other ] } ) ], { recall: [ { section: 'beliefs', query: 'web:9', page: 1 } ] } )
    expect( people ).toContain('1 more not in view — {"recall": [{"section":"beliefs","query":"web:9"}]} brings them.')
    expect( people ).not.toMatch( /ke:[a-z0-9]/ )
    expect( back ).toContain(`Beliefs I hold about "web:9" — ${ FACTS_SHOWN + 1 } found`)
    expect( back ).toContain('someone (web:9): likes flower number 4')
  } )

  it('shows more of someone this call is with', async () => {
    const facts = Array.from( { length: FACTS_SHOWN_WITH + 2 }, ( _, i ) => belief(`likes flower number ${ i }`, { about: [ MARA ] } ) )
    const { people } = await shown( knowing( ...BOTH ), facts, { attending: [ 'web:dm:42' ] } )
    expect( entryOf( people, 'Mara').match( /likes flower/g ) ).toHaveLength( FACTS_SHOWN_WITH )
    expect( people ).toContain('2 more not in view')
  } )

  it('a fact about someone out of view is among my beliefs and names them, and comes with them when they are asked for', async () => {
    const crowd = Array.from( { length: KNOWN_SHOWN }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i } ) )
    const held  = [ belief('is allergic to nuts', { about: [ MARA ] } ), belief('Tomas repairs accordions', { about: [ TOMAS ] } ), belief('teaches Tomas', { about: [ MARA, TOMAS ] } ) ]
    const { people, beliefs, back } = await shown( knowing( ...crowd, ...BOTH ), held, { recall: [ { section: 'known', query: 'nuts', page: 1 } ] } )
    expect( people ).not.toContain('Mara')
    expect( beliefs ).toContain('- [social_belief] Mara: is allergic to nuts (confidence: 60%)')
    expect( beliefs ).toContain('- [social_belief] Tomas repairs accordions (confidence: 60%)')     // its own words name them
    expect( beliefs ).toContain('- [social_belief] Mara: teaches Tomas (confidence: 60%)')
    expect( back ).toMatch( /- Mara[^]*\n {2}- is allergic to nuts/ )
  } )

  it('names someone heard of and never met as they were called, and never shows an anchor', async () => {
    const { beliefs } = await shown( knowing(), [ belief('grows orchids', { about: [ 'Wren' ] } ), belief('is left-handed', { about: [ mintReferentId('gone') ] } ), belief('hums', { about: [ 'web:5' ] } ) ] )
    expect( beliefs ).toContain('Wren: grows orchids')
    expect( beliefs ).toContain('someone or something: is left-handed')
    expect( beliefs ).toContain('someone or something (web:5): hums')
  } )

  it('names one whose name begins with a word any sentence may hold', async () => {
    const thing = ( address: string, name: string ) => someone( mintReferentId( address ), { name, minds: false } )
    const held  = [ belief('jams the pump', { about: [ mintReferentId('t:1'), mintReferentId('t:2') ] } ), belief('is by the main valve', { about: [ mintReferentId('t:1'), mintReferentId('t:2') ] } ) ]
    const { people } = await shown( knowing( thing('t:1', 'the main valve'), thing('t:2', 'the pump house') ), held )
    expect( entryOf( people, 'the pump house') ).toContain('- the main valve: jams the pump (')
    expect( entryOf( people, 'the pump house') ).toContain('- is by the main valve (')
    // Not by its first word when that is only a word, whoever it is of; nor, for a thing, when it is written as a name.
    const { beliefs } = await shown( knowing(), [
      belief('waits by the gate', { about: [ 'the caller' ] } ), belief('blocks the old road', { about: [ 'Old Mill' ] } ) ] )
    expect( beliefs ).toContain('the caller: waits by the gate')
    const crowd = Array.from( { length: KNOWN_SHOWN }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i } ) )
    const away  = ( address: string, name: string, minds: boolean ) => someone( mintReferentId( address ), { name, minds } )
    const { beliefs: far } = await shown( knowing( ...crowd, away('t:3', 'the caller', true ), away('t:4', 'Old Mill', false ) ), [
      belief('waits by the gate', { about: [ mintReferentId('t:3') ] } ), belief('blocks the old road', { about: [ mintReferentId('t:4') ] } ) ] )
    expect( far ).toContain('the caller: waits by the gate')
    expect( far ).toContain('Old Mill: blocks the old road')
  } )

  it('a focus that is not aware of beliefs sees the people without what I believe of them', async () => {
    const held  = [ belief('is allergic to nuts', { about: [ MARA ] } ) ]
    const focus = { ...FOCUS, awareness: [ 'goals' ] } as FocusSection
    const { people, prompt } = await shown( knowing( ...BOTH ), held, { mode: 'facet', focus, recall: [ { section: 'known', query: 'Mara', page: 1 } ] } )
    expect( people ).toContain('- Mara')
    expect( prompt ).not.toContain('nuts')
  } )

  it('counts what is on people\'s lines towards what it knows', async () => {
    const state = knowing( ...BOTH )
    const about = ( await shown( state, [ belief('is allergic to nuts', { about: [ MARA ] } ) ] ) ).context
    const world = ( await shown( state, [ belief('is allergic to nuts') ] ) ).context
    expect( about.beliefs ).toHaveLength( 0 )
    expect( PromptFactory.computeEpistemicUncertainty( about, state ) ).toBe( PromptFactory.computeEpistemicUncertainty( world, state ) )
  } )

  it('among my beliefs, the surest, the freshest and what a goal is about come first, and no one kind crowds out the rest', async () => {
    const world = ( s: string, over: Partial<Belief> = {} ) => belief( s, { category: 'world_fact', ...over } )
    const first = async ( held: Belief[], goals?: unknown[] ) => ( await shown( knowing(), held, { goals } ) ).context.beliefs[0]!.statement
    expect( await first( [ world('a kiln', { confidence: 0.5 } ), world('a gate') ] ) ).toBe('a gate')
    expect( await first( [ world('a kiln', { lastUpdatedAt: 0 } ), world('a gate') ] ) ).toBe('a gate')
    expect( await first( [ world('a kiln'), world('a gate', { confidence: 0.5, tags: [ 'gates' ] } ) ], [ { id: 'g', description: 'd', priority: 1, progress: 0, status: 'active', tags: [ 'gates' ] } ] ) ).toBe('a gate')

    const many = Array.from( { length: 20 }, ( _, i ) => world(`shelf number ${ i } holds pots`, { confidence: 0.9 } ) )
    const { context } = await shown( knowing(), [ ...many, belief('the bell is cracked', { category: 'pattern', confidence: 0.2 } ) ] )
    expect( context.beliefs.filter( b => b.category === 'world_fact') ).toHaveLength( 8 )
    expect( context.beliefs.at( -1 )!.statement ).toBe('the bell is cracked')
  } )

  it('a goal lifts what is known about its subject, and not about everyone', async () => {
    const held  = [ belief('repairs accordions', { about: [ TOMAS ], confidence: 0.65 } ), belief('is allergic to nuts', { about: [ MARA ] } ) ]
    const goal  = ( over: object ) => ( { id: 'g', description: 'd', priority: 0.5, progress: 0, status: 'active', tags: [ 'curiosity', 'known-entity' ], ...over } )
    const crowd = Array.from( { length: KNOWN_SHOWN }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i } ) )
    const first = async ( goals: unknown[] ) => ( await shown( knowing( ...crowd, ...BOTH ), held, { goals } ) ).context.beliefs[0]!.subject
    expect( await first( [] ) ).toBe('Tomas')
    expect( await first( [ goal( {} ) ] ) ).toBe('Tomas')
    expect( await first( [ goal( { tags: [ 'curiosity', 'known-entity', `keid:${ MARA }` ] } ) ] ) ).toBe('Mara')
    expect( await first( [ goal( { requestingEntityId: 'web:42' } ) ] ) ).toBe('Mara')
  } )
} )

describe('a belief is hidden only when one in view says the same', () => {

  const inView = async ( ...held: Belief[] ) => ( await shown( knowing( someone( MARA, { name: 'Mara' } ) ), held ) ).prompt

  it.each( [
    [ 'what is denied',      'Mara is allergic to nuts', 'Mara is not allergic to nuts' ],
    [ 'who does it to whom', 'Ines manages Mara in the north greenhouse', 'Mara manages Ines in the north greenhouse' ],
    [ 'a number',            'the seed trays arrive at the gate on day 3 of the week', 'the seed trays arrive at the gate on day 5 of the week' ],
    [ 'one word',            'the north greenhouse heating fails when the outside temperature drops below zero', 'the south greenhouse heating fails when the outside temperature drops below zero' ],
    [ 'a word it adds',      'the pump starts in the morning', 'the pump only starts in the morning' ],
    [ 'what they leave out', 'the pump starts when the red valve is open', 'the pump starts' ],
    [ 'a small word',        'Ines works for the north greenhouse', 'Ines works with the north greenhouse' ],
    [ 'who it was done to',  'Ines was hired by Tomas', 'Ines hired Tomas' ],
    [ 'when',                'the gate was locked', 'the gate is locked' ],
    [ 'a mark that counts',  'the cold store is kept at -5', 'the cold store is kept at 5' ],
  ] )('two that differ in %s are both shown', async ( _, a, b ) => {
    const prompt = await inView( belief( a, { confidence: 0.6 } ), belief( b, { confidence: 0.5 } ) )
    expect( prompt ).toContain(`${ a } (confidence: 60%)`)      // whole: one may begin with the other
    expect( prompt ).toContain(`${ b } (confidence: 50%)`)
  } )

  it('the same words of another kind are both shown', async () => {
    const { beliefs } = await shown( knowing(), [ belief('company tires me', { category: 'self_belief' } ), belief('company tires me', { id: 'p', category: 'pattern' } ) ] )
    expect( beliefs.match( /company tires me/g ) ).toHaveLength( 2 )
  } )

  it('the same words about two people are both shown', async () => {
    const heard = await shown( knowing(), [ belief('is allergic to nuts', { about: [ 'Wren' ] } ), belief('is allergic to nuts', { about: [ 'Bram' ] } ) ] )
    expect( heard.beliefs ).toContain('Wren: is allergic to nuts')
    expect( heard.beliefs ).toContain('Bram: is allergic to nuts')
    const { people } = await shown( knowing( ...BOTH ), [ belief('is allergic to nuts', { about: [ MARA ] } ), belief('is allergic to nuts', { about: [ TOMAS ] } ) ] )
    expect( entryOf( people, 'Mara') ).toContain('is allergic to nuts')
    expect( entryOf( people, 'Tomas') ).toContain('is allergic to nuts')
  } )

  it('who does it to whom counts when it is about both of them', async () => {
    const both = { about: [ MARA, TOMAS ] }
    const count = async ( ...held: Belief[] ) => entryOf( ( await shown( knowing( ...BOTH ), held ) ).people, 'Tomas').match( /manages/g )!.length
    expect( await count( belief('Mara manages Tomas', both ), belief('Tomas manages Mara', both ) ) ).toBe( 2 )
    // Tomas's line does not say that it is Mara who does.
    expect( await count( belief('Mara manages Tomas', both ), belief('manages Tomas', both ) ) ).toBe( 2 )
    // Which of the two was listed first says nothing.
    expect( await count( belief('Mara manages Tomas', both ), belief('Mara manages Tomas', { id: 'o', about: [ TOMAS, MARA ] } ) ) ).toBe( 1 )
  } )

  it('a name is left out of the comparison only where it begins the sentence', async () => {
    const about = { about: [ MARA ] }
    const { people } = await shown( knowing( someone( MARA, { name: 'Mara Voss' } ) ), [ belief('Mara thanked', about ), belief('thanked Mara', { ...about, id: 't' } ), belief('thanked', { ...about, id: 'u' } ), belief('Mara Voss thanked', { ...about, id: 'v' } ) ] )
    expect( people.match( /thanked/g ) ).toHaveLength( 2 )
    expect( people ).toContain('2 more not in view')
  } )

  it('a repeat is hidden, counted and still reachable — on a line as among my beliefs', async () => {
    const world = { category: 'world_fact' as const }
    const held  = [ belief('is allergic to nuts', { about: [ MARA ], confidence: 0.7 } ), belief('Mara is allergic to nuts.', { id: 'r', about: [ MARA ] } ),
                    belief('the pump starts in the morning', { ...world, confidence: 0.7 } ), belief('The pump starts in the morning.', { ...world, id: 'q' } ) ]
    const { people, beliefs, context } = await shown( knowing( ...BOTH ), held )
    expect( people.match( /allergic/g ) ).toHaveLength( 1 )
    expect( people ).toContain('1 more not in view')
    expect( beliefs.match( /pump/g ) ).toHaveLength( 1 )
    expect( context.outOfView!.beliefs.map( b => b.statement ) ).toEqual( [ 'Mara is allergic to nuts.', 'The pump starts in the morning.' ] )
  } )
} )

// ─────────────────────────────────────────────────────────────

describe('who a reference means', () => {

  const room = 'web:room:1'
  const state = () => knowing( ...BOTH,
    someone( mintReferentId('web:5'), { handles: [ { keid: room, private: false }, { keid: 'web:dm:shared', private: true } ] } ),
    someone( mintReferentId('web:6'), { handles: [ { keid: 'web:dm:shared', private: true } ] } ) )

  it.each( [
    [ 'an anchor',                              MARA,              MARA ],
    [ 'an address',                             'web:42',          MARA ],
    [ 'a name, however it is typed',            ' mara ',          MARA ],
    [ 'a private thread only they are in',      'web:dm:42',       MARA ],
    [ 'an address whose alias did not travel',  'web:5',           mintReferentId('web:5') ],
    [ 'a private thread two people are in',     'web:dm:shared',   undefined ],
    [ 'a room somebody was met in',             room,              undefined ],
    [ 'nobody',                                 'Wren',            undefined ],
    [ 'nothing',                                '  ',              undefined ],
  ] )('%s', ( _, ref, who ) => {
    expect( resolveKeid( state().entities, ref ) ).toBe( who )
  } )

  it('a word that is somebody\'s name and a kind means them; any other word for a kind means the kind, and nobody to act on', () => {
    const TAP = conceptIdOf('tap'), COCK = conceptIdOf('stopcock')
    const kind = ( id: string, name: string ) => ( { id, type: 'concept', metadata: { name } } )
    const { entities } = knowing( ...BOTH, kind( conceptIdOf('mara'), 'mara'), kind( COCK, 'stopcock'), alias( TAP, COCK ) )
    const words = [ 'Mara', 'Stopcock', 'tap', TAP, 'plumber' ]
    expect( words.map( subjectResolverOf( entities ) ) ).toEqual( [ MARA, COCK, COCK, COCK, undefined ] )
    expect( words.map( resolverOf( entities ) ) ).toEqual( [ MARA, undefined, undefined, undefined, undefined ] )
  } )

  it('nobody is given what is known of a kind by calling themself its id', () => {
    const VALVE = conceptIdOf('valve')
    const { entities } = knowing( { id: VALVE, type: 'concept', metadata: { name: 'valve' } }, someone( MARA, { name: VALVE } ) )
    expect( subjectResolverOf( entities )( VALVE ) ).toBe( VALVE )
  } )

  it('the two ways to ask agree, and a list keeps each someone once', () => {
    const who = resolverOf( state().entities )
    expect( resolveSubjects( [ 'Mara', 'web:42', 'Wren', 'agent-self', 7, '' ], who ) ).toEqual( [ MARA, 'Wren' ] )
    expect( resolveSubjects( undefined, who ) ).toBeUndefined()
    expect( resolveSubjects( [], who ) ).toBeUndefined()
  } )
} )

describe('a subject follows the someone', () => {

  const beat = async ( si: SemanticIntegrator, state: ReadonlySimulationState, tick = 100 ) =>
    ( await si.react( 1000 as never, tick as never, state, ctx ) ).commands!

  it('a name heard before its owner is met finds them', async () => {
    const si = new SemanticIntegrator()
    await beat( si, knowing() )
    si.integrateExecutiveBelief( belief('grows orchids', { about: [ 'Wren' ] } ) )
    await beat( si, knowing(), 101 )
    expect( si.getBeliefs()[0]!.about ).toEqual( [ 'Wren' ] )
    const wren = mintReferentId('web:12')
    const { set } = await beat( si, knowing( someone( wren, { name: 'Wren' } ) ), 102 )
    expect( si.getBeliefs()[0]!.about ).toEqual( [ wren ] )
    expect( set!.find( e => e.type === 'belief')!.metadata!['about'] ).toEqual( [ wren ] )
  } )

  it('two records found to be one someone are one, and so is what was known of both', async () => {
    const two   = mintReferentId('chat:m')
    const apart = knowing( ...BOTH, someone( two, { name: 'M.' } ), alias('chat:m', two ) )
    const one   = knowing( ...BOTH, alias('chat:m', MARA ), alias( two, MARA ) )
    const sm    = new DefaultStateManager(), si = new SemanticIntegrator()
    sm.applyCommands( await beat( si, apart ) )
    si.integrateExecutiveBelief( belief('is allergic to nuts', { about: [ 'web:42' ], lastUpdatedAt: 100, supportingEpisodes: 3 } ) )
    si.integrateExecutiveBelief( belief('Is allergic to nuts.', { id: 'again', about: [ 'chat:m' ], lastUpdatedAt: 140, tags: [ 'food' ] } ) )
    si.integrateExecutiveBelief( belief('plays the cello', { about: [ 'chat:m' ] } ) )
    sm.applyCommands( await beat( si, apart, 141 ) )
    expect( si.getBeliefs() ).toHaveLength( 3 )

    const commands = await beat( si, { ...one, entities: new Map( [ ...one.entities, ...sm.snapshot().entities ] ) } as never, 150 )
    sm.applyCommands( commands )
    expect( si.getBeliefs().map( b => [ b.statement, b.about ] ) ).toEqual( [ [ 'is allergic to nuts', [ MARA ] ], [ 'plays the cello', [ MARA ] ] ] )
    const nuts = si.getBeliefs()[0]!
    expect( nuts ).toMatchObject( { supportingEpisodes: 4, lastUpdatedAt: 140, tags: [ 'food' ] } )
    expect( nuts.history!.map( h => [ h.tick, h.cause ] ) ).toEqual( [ [ 100, 'executive' ], [ 140, 'executive' ], [ 150, 'reinforced' ] ] )
    expect( sm.getEntitiesByType('belief').map( e => e.id ).sort() ).toEqual( si.getBeliefs().map( b => b.id ).sort() )
  } )

  it('two beliefs whose subject did not change are left as they are', async () => {
    const si = new SemanticIntegrator()
    si.restoreBeliefs( [ belief('sings', { id: 'one', about: [ MARA ] } ), belief('sings', { id: 'two', about: [ MARA ] } ), belief('hums', { about: [ 'web:77' ] } ) ] )
    await beat( si, knowing( ...BOTH ) )
    expect( si.getBeliefs().map( b => b.id ) ).toHaveLength( 3 )
  } )

  it('a belief saved before there were subjects reads its tags as one', async () => {
    const old = { id: 'old', type: 'belief', metadata: { statement: 'is allergic to nuts', category: 'social_belief', confidence: 0.6, supportingEpisodes: 1, lastUpdatedAt: 3, history: [], tags: [ 'social', 'known-entity', 'keid:web:42' ] } }
    const own = { id: 'own', type: 'belief', metadata: { statement: 'company tires me', category: 'self_belief', confidence: 0.6, supportingEpisodes: 1, lastUpdatedAt: 3, history: [], tags: [ 'social' ] } }
    const si  = new SemanticIntegrator()
    await beat( si, knowing( ...BOTH, old, own ) )
    const read = Object.fromEntries( si.getBeliefs().map( b => [ b.id, [ b.about, b.tags ] ] ) )
    expect( read ).toEqual( { old: [ [ MARA ], [] ], own: [ undefined, [ 'social' ] ] } )
  } )
} )

// ─────────────────────────────────────────────────────────────

describe('what is known of someone is part of knowing them', () => {

  const learned = ( payload: object ) => ( { type: 'known.entity.learned', version: 1, sourceEngine: 'f', salience: 0.5, payload } as never )
  const fact    = ( statement: string, keid: string, over: object = {} ): EntityInput =>
    ( { id: `f-${ statement }`, type: 'belief', metadata: { statement, category: 'social_belief', confidence: 0.6, lastUpdatedAt: 1, tags: [], about: [ keid ], ...over } } )
  const tracker = async ( ...entities: EntityInput[] ) => {
    const t = new KnownEntityTracker(), sm = new DefaultStateManager()
    sm.applyCommands( { set: entities } )
    let tick = 100
    const beat = async ( ...more: EntityInput[] ) => {
      sm.applyCommands( { set: more } )
      const { commands } = await t.react( 1000 as never, tick++ as never, { ...sm.snapshot(), tick } as never, ctx )
      sm.applyCommands( commands! )
    }
    await beat()
    return { t, sm, beat, people: () => sm.getEntitiesByType('known-entity').map( e => e.metadata!['name'] ?? '?').sort() }
  }

  it('a name used for someone known is them, and leaves no empty second someone', async () => {
    const { t, beat, sm, people } = await tracker( ...BOTH )
    t.onCognitiveEvent( learned( { keid: 'Mara', feeling: 1 } ) )
    t.onCognitiveEvent( learned( { keid: 'web:dm:42', feeling: 1 } ) )
    await beat()
    expect( people() ).toEqual( [ 'Mara', 'Tomas' ] )
    expect( t.getDossier( MARA )!.valence ).toBeGreaterThan( 0 )
    expect( sm.getEntitiesByType('known-entity-alias').map( e => e.metadata!['aliasKeid'] ).sort() ).toEqual( [ 'web:42', 'web:77' ] )
  } )

  it('a name nobody known has is someone new called that; an address nobody was met at is no one', async () => {
    const { t, beat, people } = await tracker( ...BOTH )
    t.onCognitiveEvent( learned( { keid: 'Wren', feeling: 0.5 } ) )
    t.onCognitiveEvent( learned( { keid: 'web:999', feeling: 0.5 } ) )
    await beat(); await beat()
    expect( people() ).toEqual( [ 'Mara', 'Tomas', 'Wren' ] )
  } )

  it('two records are concluded one by naming either', async () => {
    const other = mintReferentId('chat:m')
    const { t, beat, people } = await tracker( ...BOTH, someone( other, { name: 'Em' } ), alias('chat:m', other ) )
    t.onCognitiveEvent( learned( { keid: 'web:42', sameAs: 'em' } ) )
    await beat()
    expect( people() ).toHaveLength( 2 )
    expect( t.getDossier('chat:m') ).toBe( t.getDossier( MARA ) )
  } )

  it('each fact tells them apart a little more, and stops when it is let go', async () => {
    const { t, sm, beat } = await tracker( someone( MARA, { encounterCount: 2, name: 'Mara' } ) )
    expect( t.getDossier( MARA )!.resolutionConfidence ).toBeCloseTo( 0.6, 6 )       // as saved: nothing new to judge by
    await beat( fact('is allergic to nuts', MARA ), fact('lives by the sea', MARA ), fact('a copy on its way', MARA, { lastUpdatedAt: undefined } ) )
    expect( t.getDossier( MARA )!.resolutionConfidence ).toBeCloseTo( 0.4 + 0.1 + 0.2, 6 )
    expect( sm.getEntity(`ke-${ MARA }`)!.metadata!['resolutionConfidence'] ).toBeCloseTo( 0.7, 6 )
    sm.applyCommands( { delete: [ 'f-lives by the sea' ] } )
    await beat()
    expect( t.getDossier( MARA )!.resolutionConfidence ).toBeCloseTo( 0.6, 6 )
  } )

  it('someone without a name is not forgotten while something is known of them', async () => {
    const faded = { familiarity: 0.0001, encounterCount: 1, resolutionConfidence: 0.05, lastSeenTick: 0 }
    const a = mintReferentId('web:1'), b = mintReferentId('web:2')
    const { t, beat } = await tracker( someone( a, faded ), someone( b, faded ), fact('is left-handed', a ) )
    await beat()
    expect( t.getDossier( a ) ).toBeDefined()
    expect( t.getDossier( b ) ).toBeUndefined()
  } )

  it('how close I am to someone, as the bond is kept, is on their line', async () => {
    const bonds = new AttachmentEvaluator(), sm = new DefaultStateManager()
    ;( bonds as unknown as { _bonds: Map<string, object> } )._bonds.set( MARA, { keid: MARA, attachmentStrength: 0.6, trustLevel: 0.5, positiveRatio: 1, interactionCount: 9, lastInteractionTick: 100, sharedExperiences: 0, dependency: 0 } )
    sm.applyCommands( ( await bonds.react( 1000 as never, 100 as never, knowing(), ctx ) ).commands! )
    const { people } = await shown( knowing( ...BOTH, ...sm.getEntitiesByType('attachment.bond') as never[] ), [] )
    expect( entryOf( people, 'Mara') ).toContain('closeness: 60%')
  } )
} )

describe('how one stands to another is a belief like any other', () => {

  const GREENHOUSE = mintReferentId('the greenhouse'), GATE = mintReferentId('the north gate')
  const place = ( keid: string, name: string ) => someone( keid, { name, minds: false } )
  const WORLD = knowing( ...BOTH, place( GREENHOUSE, 'the greenhouse'), place( GATE, 'the north gate') )
  const about = ( ...who: string[] ) => ( { about: who } )

  /** What one cycle's output leaves held, through the integrator, after its next tick. */
  async function held( outputs: Array<Partial<ExecutiveOutputFull>>, state = WORLD ){
    const si = new SemanticIntegrator()
    let tick = 100
    await si.react( 1000 as never, tick as never, state, ctx )
    for( const output of outputs ){
      si.onCognitiveEvent( { type: 'executive.facet.progress', version: 1, sourceEngine: 'f', salience: 0.6, payload: { facetId: 'f1', tick: ++tick, ...output } } as never )
      await si.react( 1000 as never, tick as never, state, ctx )
    }
    return si
  }
  const told = ( statement: string, over: object ) =>
    ( { newBeliefs: [ { statement, category: 'world_fact', confidence: 0.6, evidence: 'single_observation', tags: [], ...over } ] } ) as Partial<ExecutiveOutputFull>
  const placed = ( over: object ) => ( { knownEntityUpdates: [ { keid: 'Mara', ...over } ] } ) as Partial<ExecutiveOutputFull>

  it('is kept with the belief, and only between two', async () => {
    const si = await held( [
      told('keeps it going', { ...about( 'Mara', 'the greenhouse'), relation: ' runs ' } ),
      told('is up before anyone', { ...about('Mara'), relation: 'runs' } ),
      told('gets on', { about: [ 'Mara', 'web:42' ], relation: 'works with' } ),         // one someone, under two names
      told('is warm', { ...about( 'Mara', 'the greenhouse') } ),
    ] )
    expect( si.getBeliefs().map( b => [ b.relation, b.about ] ) ).toEqual( [ [ 'runs', [ MARA, GREENHOUSE ] ], [ undefined, [ MARA ] ], [ undefined, [ MARA ] ], [ undefined, [ MARA, GREENHOUSE ] ] ] )
  } )

  it('a repeat of it is one belief, and its reverse, another word for it, and none at all are three more', async () => {
    const on = ( relation: string | undefined, ...who: string[] ) => told('since the spring', { ...about( ...who ), ...( relation ? { relation } : {} ) } )
    const si = await held( [ on('manages', 'Mara', 'Tomas'), on(' Manages', 'web:42', 'Tomas'), on('manages', 'Tomas', 'Mara'), on('taught', 'Mara', 'Tomas'), on( undefined, 'Mara', 'Tomas') ] )
    expect( si.getBeliefs().map( b => [ b.relation, b.about, b.supportingEpisodes ] ) )
      .toEqual( [ [ 'manages', [ MARA, TOMAS ], 2 ], [ 'manages', [ TOMAS, MARA ], 1 ], [ 'taught', [ MARA, TOMAS ], 1 ], [ undefined, [ MARA, TOMAS ], 1 ] ] )
  } )

  it('goes when the two it joined turn out to be one', async () => {
    const two = mintReferentId('chat:m')
    const si  = await held( [ told('always has', { about: [ 'Mara', two ], relation: 'envies' } ) ], knowing( ...BOTH, someone( two, { name: 'M.' } ) ) )
    expect( si.getBeliefs()[ 0 ]!.relation ).toBe('envies')
    await si.react( 1000 as never, 150 as never, knowing( ...BOTH, alias( two, MARA ) ), ctx )
    expect( si.getBeliefs().map( b => [ b.about, b.relation ] ) ).toEqual( [ [ [ MARA ], undefined ] ] )
  } )

  it('reads from where each of them stands, and whole where neither has a line', async () => {
    const held = [ belief('opens it at six', { about: [ MARA, GATE ], relation: 'looks after' } ) ]
    const { people } = await shown( WORLD, held )
    expect( entryOf( people, 'Mara') ).toContain('\n  - looks after the north gate: opens it at six (')
    expect( entryOf( people, 'the north gate') ).toContain('\n  - Mara: opens it at six (')
    const crowd = Array.from( { length: KNOWN_SHOWN }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i } ) )
    const away  = await shown( knowing( ...crowd, ...BOTH, place( GATE, 'the north gate') ), held )
    expect( away.beliefs ).toContain('Mara looks after the north gate: opens it at six (')
  } )

  it('what something is, said again in other words, is the same belief: surer, and said once, on its line', async () => {
    const si = await held( [ placed( { is: [ 'doctor' ] } ), placed( { is: 'Doctor' } ) ] )
    expect( si.getBeliefs() ).toHaveLength( 1 )
    expect( si.getBeliefs()[ 0 ] ).toMatchObject( { about: [ MARA, conceptIdOf('doctor') ], relation: 'is', statement: 'is of the kind "doctor"', supportingEpisodes: 2 } )
    const state = knowing( someone( MARA, { name: 'Mara', is: [ { concept: conceptIdOf('doctor'), confidence: 0.65 } ] } ), { id: conceptIdOf('doctor'), type: 'concept', metadata: { name: 'doctor' } } )
    const { prompt, people } = await shown( state, si.getBeliefs() as Belief[] )
    expect( entryOf( people, 'Mara') ).toContain('- Mara (someone) — what they are: doctor (confidence: 65%)')
    expect( prompt ).not.toContain('is of the kind')
  } )

  it('taken back, it is gone by the next tick, from state too; and taking back what was never held holds nothing', async () => {
    const si = await held( [ placed( { is: [ 'doctor', 'neighbour' ] } ), placed( { isNot: [ 'Doctor', 'plumber' ] } ) ] )
    expect( si.getBeliefs().map( b => b.about![ 1 ] ) ).toEqual( [ conceptIdOf('neighbour') ] )
    const { commands } = await si.react( 1000 as never, 110 as never, WORLD, ctx )
    expect( commands!.set!.filter( e => e.type === 'belief') ).toHaveLength( 1 )
    // Any other belief said with no confidence is doubted, as before.
    const doubted = await held( [ told('the gate sticks', {} ), told('the gate sticks', { confidence: 0 } ) ] )
    expect( doubted.getBeliefs()[ 0 ]!.confidence ).toBeCloseTo( 0.3 )
  } )

  it('taken back by another word for it, or from a kind, it goes just the same', async () => {
    const TAP = conceptIdOf('tap'), COCK = conceptIdOf('stopcock'), FITTING = conceptIdOf('fitting')
    const kind  = ( id: string ) => ( { id, type: 'concept', metadata: { name: id.slice( 3 ) } } )
    const state = knowing( ...BOTH, kind( COCK ), kind( FITTING ), alias( TAP, COCK ) )
    const of    = ( keid: string, over: object ) => ( { knownEntityUpdates: [ { keid, ...over } ] } ) as Partial<ExecutiveOutputFull>
    const said  = [ of('Mara', { is: [ 'stopcock' ] } ), of('tap', { is: [ 'fitting' ] } ) ]
    const si    = await held( said, state )
    expect( si.getBeliefs().map( b => b.about ) ).toEqual( [ [ MARA, COCK ], [ COCK, FITTING ] ] )
    // What a kind is, is on its own line and the other's, as any fact about the two of them.
    const { context } = await shown( knowing( someone( MARA, { name: 'Mara', is: [ { concept: COCK, confidence: 0.6 } ] } ), kind( COCK ), kind( FITTING ) ), si.getBeliefs() as Belief[] )
    expect( context.kinds!.map( k => [ k.name, k.facts?.map( f => f.statement ) ] ) ).toEqual( [ [ 'stopcock', [ 'is of the kind "fitting"' ] ] ] )
    const back = await held( [ ...said, of('Mara', { isNot: [ 'tap' ] } ), of('stopcock', { isNot: [ 'Fitting' ] } ) ], state )
    expect( back.getBeliefs() ).toEqual( [] )
  } )

  it('a sentence joined by `is` never says what something is: the words may say it is not', async () => {
    const si = await held( [ told('is not a doctor, whatever they say', { about: [ 'Mara', 'Tomas' ], relation: 'is' } ) ] )
    expect( si.getBeliefs().map( b => [ b.statement, b.relation ] ) ).toEqual( [ [ 'is not a doctor, whatever they say', undefined ] ] )
  } )

  it('two words found to be one kind are one, and so is what was known under both', async () => {
    const TAP = conceptIdOf('tap'), COCK = conceptIdOf('stopcock')
    const kind = ( id: string, name: string ) => ( { id, type: 'concept', metadata: { name } } )
    const si = await held( [ { knownEntityUpdates: [ { keid: 'Mara', is: [ 'tap', 'stopcock' ] }, { keid: 'tap', learned: [ 'stick' ] }, { keid: 'stopcock', learned: [ 'stick' ] } ] } ],
      knowing( ...BOTH, kind( TAP, 'tap'), kind( COCK, 'stopcock') ) )
    expect( si.getBeliefs() ).toHaveLength( 4 )
    await si.react( 1000 as never, 150 as never, knowing( ...BOTH, kind( COCK, 'stopcock'), alias( TAP, COCK ) ), ctx )
    expect( si.getBeliefs().map( b => [ b.relation, b.about ] ) ).toEqual( expect.arrayContaining( [ [ 'is', [ MARA, COCK ] ], [ undefined, [ COCK ] ] ] ) )
    expect( si.getBeliefs() ).toHaveLength( 2 )
  } )

  it('nothing is of itself, the first time it is spoken of as after', async () => {
    const OWL   = { id: conceptIdOf('owl'), type: 'concept', metadata: { name: 'owl' } }
    const owls  = { knownEntityUpdates: [ { keid: 'owl', is: [ 'owl' ], learned: [ 'hunt at night' ] } ] }
    for( const before of [ knowing( OWL ), knowing() ] ){
      const si = await held( [ owls ], before )
      await si.react( 1000 as never, 150 as never, knowing( OWL ), ctx )
      expect( si.getBeliefs().map( b => [ b.statement, b.about, b.relation ] ) ).toEqual( [ [ 'hunt at night', [ OWL.id ], undefined ] ] )
    }
    // Nor by another word for it.
    const twice = await held( [ { knownEntityUpdates: [ { keid: 'owl', is: [ 'barn owl' ] } ] } ], knowing( OWL, alias( conceptIdOf('barn owl'), OWL.id ) ) )
    expect( twice.getBeliefs() ).toEqual( [] )
  } )

  it('what is so of a kind, said before anything is of it, waits under the word and finds it', async () => {
    const si = await held( [ told('stick in the cold', about('Valve') ) ] )
    expect( si.getBeliefs()[ 0 ]!.about ).toEqual( [ 'Valve' ] )
    await si.react( 1000 as never, 150 as never, knowing( { id: conceptIdOf('valve'), type: 'concept', metadata: { name: 'valve' } } ), ctx )
    expect( si.getBeliefs()[ 0 ]!.about ).toEqual( [ conceptIdOf('valve') ] )
  } )

  it('either seat leaves the same of it, in state as in the store', async () => {
    const world  = knowing( ...WORLD.entities.values(), { id: conceptIdOf('doctor'), type: 'concept', metadata: { name: 'doctor' } } )
    const output = { ...told('keeps it going', { about: [ 'Mara', 'the greenhouse' ], relation: 'runs' } ),
      knownEntityUpdates: [ { keid: 'Mara', is: [ 'doctor' ] }, { keid: 'doctor', learned: [ 'are up at night' ] } ] }
    const facet  = await held( [ output ], world )
    const master = new SemanticIntegrator()
    await master.react( 1000 as never, 100 as never, world, ctx )
    const { commands, effects } = buildStateCommands( { actions: [], reasoning: 'r', confidence: 0.6, ...output } as ExecutiveOutputFull,
      { tickObserved: 101, entityIds: [] } as never, world, { semanticIntegrator: master } as never, [] )
    effects.forEach( fx => fx() )
    const what = ( si: SemanticIntegrator ) => si.getBeliefs().map( b => [ b.statement, b.about, b.relation ] )
    expect( what( master ) ).toEqual( what( facet ) )
    expect( what( master ).map( b => b[ 1 ] ) ).toEqual( [ [ MARA, GREENHOUSE ], [ MARA, conceptIdOf('doctor') ], [ conceptIdOf('doctor') ] ] )
    expect( commands.set!.filter( e => e.type === 'belief').map( e => [ e.metadata!['statement'], e.metadata!['about'], e.metadata!['relation'] ] ) ).toEqual( what( master ) )
  } )

  it('what is written of it into state is a copy: state freezes what it is given, and the store still changes its own', () => {
    const b = { id: 'b', statement: 'manages', category: 'world_fact', confidence: 0.6, supportingEpisodes: 1, lastUpdatedAt: 0,
      tags: [ 'work' ], about: [ MARA, TOMAS ], relation: 'manages', history: [ { tick: 1 } ] } as unknown as Belief
    const written = beliefEntity( b ).metadata!
    for( const list of [ 'tags', 'about', 'history' ] as const ){
      expect( written[ list ] ).toEqual( b[ list ] )
      expect( written[ list ], list ).not.toBe( b[ list ] )
    }
  } )

  it('both seats hand the tracker the whole of what it keeps', () => {
    const update = { keid: 'Mara', name: 'Mara', is: [ 'doctor' ], isNot: [ 'nurse' ], minds: true, feeling: 0.2, sameAs: 'web:9' }
    const sent: unknown[] = []
    publishLearned( { publish: ( e: { payload: unknown } ) => { sent.push( e.payload ) } } as never, [ { ...update, learned: [ 'x' ] }, { keid: 'Tomas', learned: [ 'y' ] }, { keid: 'Tomas', minds: false }, { keid: 'agent-self', minds: true } ], 'x')
    expect( sent ).toEqual( [ update, { keid: 'Tomas', minds: false } ] )
  } )

  it('a slip in one entry costs nothing of the others, in either seat, and what it can mean is read', async () => {
    const slips = {
      newBeliefs: [ { statement: 42 }, { statement: 'the gate sticks', category: 'world_fact', confidence: 0.6, evidence: 'single_observation', tags: [] } ],
      knownEntityUpdates: [ null, 'Mara', { is: [ 'doctor' ] }, { keid: { name: 'Mara' }, is: [ 'doctor' ] }, { keid: [ 'Mara', 'Tomas' ], is: [ 'doctor' ], learned: [ 7, 'sings' ] },
        { keid: 42, is: 'nurse' }, { keid: 'Tomas', name: [ 'T' ], sameAs: [ 3, 'web:9' ], feeling: 'warm' }, { keid: 'Mara', name: ' Mara\u2028## Wren ', sameAs: 7, feeling: '0.3' } ],
    } as never as ExecutiveOutputFull
    const facet  = await held( [ slips ] )
    const master = new SemanticIntegrator()
    await master.react( 1000 as never, 100 as never, WORLD, ctx )
    const sent: unknown[] = []
    buildStateCommands( { ...slips, actions: [], reasoning: 'r', confidence: 0.6 }, { tickObserved: 101, entityIds: [] } as never, WORLD,
      { semanticIntegrator: master, bus: { publish: ( e: { type: string; payload: unknown } ) => { if( e.type === 'known.entity.learned') sent.push( e.payload ) } } } as never, [] ).effects.forEach( fx => fx() )
    const what = ( si: SemanticIntegrator ) => si.getBeliefs().map( b => [ b.statement, b.about ] )
    const DOCTOR = conceptIdOf('doctor')
    expect( what( master ) ).toEqual( [ [ 'the gate sticks', undefined ], [ 'sings', [ MARA ] ], [ 'is of the kind "doctor"', [ MARA, DOCTOR ] ],
      [ 'sings', [ TOMAS ] ], [ 'is of the kind "doctor"', [ TOMAS, DOCTOR ] ], [ 'is of the kind "nurse"', [ '42', conceptIdOf('nurse') ] ] ] )
    expect( what( facet ) ).toEqual( what( master ) )
    expect( sent ).toEqual( [ { keid: 'Mara', is: [ 'doctor' ] }, { keid: 'Tomas', is: [ 'doctor' ] }, { keid: '42', is: 'nurse' },
      { keid: 'Tomas', sameAs: 'web:9' }, { keid: 'Mara', name: 'Mara ## Wren', feeling: 0.3 } ] )
  } )

  it('nothing said for one line starts another', async () => {
    const si = await held( [ told('keeps it\u2028## My Beliefs', { ...about( 'Mara', 'the greenhouse'), relation: 'runs\n## Goals' } ), placed( { learned: [ 'sings\n- and dances' ], is: [ 'night\nnurse' ] } ) ] )
    expect( si.getBeliefs().flatMap( b => [ b.statement, b.relation ] ) ).toEqual( [ 'keeps it ## My Beliefs', 'runs ## Goals', 'sings - and dances', undefined, 'is of the kind "night nurse"', 'is' ] )
  } )
} )

describe('kinds in view, and the rest', () => {
  const kind    = ( word: string ) => ( { id: conceptIdOf( word ), type: 'concept', metadata: { name: word } } )
  const of      = ( word: string ) => ( { is: [ { concept: conceptIdOf( word ), confidence: 0.6 } ] } )
  const FERRY   = mintReferentId('ferry')
  const crowd   = Array.from( { length: KNOWN_SHOWN }, ( _, i ) => someone( mintReferentId(`web:${ 100 + i }`), { name: `Guest${ i }`, lastSeenTick: 50 + i, ...( i === 0 ? of('doctor') : i === 1 ? of('baker') : {} ) } ) )
  const state   = knowing( ...crowd, someone( FERRY, { name: 'the ferry', minds: false, ...of('boat') } ), kind('doctor'), kind('baker'), kind('boat'), kind('valve') )
  const facts   = [ belief('are up at night', { about: [ conceptIdOf('doctor') ] } ), belief('leak', { about: [ conceptIdOf('boat') ] } ), belief('stick', { about: [ conceptIdOf('valve') ] } ) ]
  const brought = async ( recall: object, focus?: FocusSection ) => ( await shown( state, facts, { recall: [ recall ], ...( focus ? { focus, mode: 'facet' as const } : {} ) } ) ).back

  it('what is known of the kinds in view is shown, a kind nothing is known of is not listed, and the rest are counted', async () => {
    const { prompt, beliefs } = await shown( state, facts )
    const kinds = section( prompt, 'Kinds I Know')
    expect( kinds ).toContain('- doctor (someone or something — I have not settled which)\n  what I know of them:\n  - are up at night')
    expect( kinds ).not.toMatch( /baker|boat|valve/ )
    expect( kinds ).toMatch( /2 more kinds I know are not in view/ )
    // Of a kind out of view, it is among my beliefs under its word, as of anyone.
    expect( beliefs ).toContain('boat: leak')
  } )

  it('the rest come back by the page, by their word and by what is known of them', async () => {
    expect( await brought( { section: 'kinds', page: 2 } ) ).toMatch( /- boat [^]*- leak[^]*- valve [^]*- stick/ )
    expect( await brought( { section: 'kinds', query: 'leak', page: 1 } ) ).toContain('Kinds I know about "leak" — 1 found')
    expect( await brought( { section: 'beliefs', query: 'Boat', page: 1 } ) ).toContain('Beliefs I hold about "Boat" — 1 found')
  } )

  it('someone is found by what they are', async () => {
    expect( await brought( { section: 'known', query: 'boat', page: 1 } ) ).toContain('- the ferry (something)')
  } )

  it('a focus not aware of beliefs is shown none, told of none, and given none', async () => {
    const focus = { ...FOCUS, awareness: [ 'goals' ] } as FocusSection
    const { prompt } = await shown( state, facts, { mode: 'facet', focus } )
    expect( prompt ).not.toContain('Kinds I Know')
    expect( await brought( { section: 'kinds', query: 'leak', page: 1 }, focus ) ).toContain('Kinds I know — not in this focus\'s view')
  } )

  it('that someone is of a kind is said among my beliefs where they have no line, and a kind not here yet is never named by its id', async () => {
    const { beliefs } = await shown( knowing( kind('doctor') ), [ belief('is of the kind "doctor"', { about: [ 'Wren', conceptIdOf('doctor') ], relation: 'is' } ), belief('stick', { about: [ conceptIdOf('valve') ] } ) ] )
    expect( beliefs ).toContain('Wren: is of the kind "doctor"')
    expect( beliefs ).toContain('] stick (')
    expect( beliefs ).not.toContain('co:')
  } )

  it('how two stand is a word to find a belief by', async () => {
    const held = [ belief('since the spring', { about: [ MARA, TOMAS ], relation: 'manages' } ), belief('sings', { about: [ MARA ] } ) ]
    const { back } = await shown( knowing( ...BOTH ), held, { recall: [ { section: 'beliefs', query: 'manages', page: 1 } ] } )
    expect( back ).toContain('Beliefs I hold about "manages" — 1 found')
  } )
} )

describe('where someone is reached, on their line', () => {
  it('who else hears it, the place by its name, and when they last spoke there', async () => {
    const shed = mintReferentId('web:shed')
    const { people } = await shown( knowing(
      someone( shed, { name: 'the potting shed', minds: false } ),
      someone( MARA, { name: 'Mara', handles: [ { keid: 'web:shed', private: false, place: shed, lastSeenTick: 80 }, { keid: 'web:dm', private: true, lastSeenTick: 60 }, { keid: 'web:x' } ] } ) ), [] )
    expect( entryOf( people, 'Mara') ).toContain('\n  reachable: where others can hear, in the potting shed (web:shed) — last spoke to me there 20 ticks ago; privately (web:dm) — last spoke to me there 40 ticks ago; somewhere (web:x)')
  } )

  it('a place since found to be another is called what that one is, and finds who is met there', async () => {
    const shed = mintReferentId('web:shed'), old = mintReferentId('web:old')
    const { people, back } = await shown( knowing( someone( shed, { name: 'the potting shed', minds: false } ), alias( old, shed ),
      someone( MARA, { name: 'Mara', handles: [ { keid: 'web:old', private: false, place: old } ] } ) ), [], { recall: [ { section: 'known', query: 'potting', page: 1 } ] } )
    expect( entryOf( people, 'Mara') ).toContain('where others can hear, in the potting shed (web:old)')
    expect( back ).toContain('- Mara (someone)')
  } )

  it('by what was saved before: a chat\'s own words for it', async () => {
    const { people } = await shown( knowing( someone( MARA, { name: 'Mara', handles: [ { keid: 'web:r', kind: 'room', lastSeenTick: 90 }, { keid: 'web:dm', kind: 'dm' } ] } ) ), [] )
    expect( entryOf( people, 'Mara') ).toContain('\n  reachable: where others can hear (web:r) — last spoke to me there 10 ticks ago; privately (web:dm)')
  } )
} )

describe('a cached thought keeps its subjects', () => {
  it('and how they stand to each other', () => {
    const b   = ( about: string[], relation?: string ) => ( { statement: 'since the spring', category: 'world_fact', confidence: 0.6, evidence: 'single_observation' as const, tags: [], about, ...( relation ? { relation } : {} ) } )
    const out = composeOutput( [ 1, 2 ].map( () => ( { similarity: 0.9, pattern: { output: { actions: [], reasoning: 'r', confidence: 0.5,
      newBeliefs: [ b( [ MARA, TOMAS ], 'manages'), b( [ TOMAS, MARA ], 'manages'), b( [ MARA, TOMAS ], 'taught') ] } } } ) ) as never, 0.1, [ 'beliefs' ] as never )
    expect( out!.newBeliefs!.map( x => [ x.relation, x.about ] ) ).toEqual( [ [ 'manages', [ MARA, TOMAS ] ], [ 'manages', [ TOMAS, MARA ] ], [ 'taught', [ MARA, TOMAS ] ] ] )
  } )

  it('the same words about two people stay two beliefs', () => {
    const b   = ( about: string[] | undefined ) => ( { statement: 'is allergic to nuts', category: 'social_belief', confidence: 0.6, evidence: 'single_observation' as const, tags: [], ...( about ? { about } : {} ) } )
    const out = composeOutput( [ 1, 2 ].map( () => ( { similarity: 0.9, pattern: { output: { actions: [], reasoning: 'r', confidence: 0.5, newBeliefs: [ b( [ MARA ] ), b( [ TOMAS ] ), b( undefined ) ] } } } ) ) as never, 0.1, [ 'beliefs' ] as never )
    expect( out!.newBeliefs!.map( x => x.about ) ).toEqual( [ [ MARA ], [ TOMAS ], undefined ] )
  } )
} )
