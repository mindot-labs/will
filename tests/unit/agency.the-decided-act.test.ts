// ─────────────────────────────────────────────────────────────
// tests/unit/agency.the-decided-act.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * A decided act becomes the act decided — or the mind is told what came of it.
 *
 * Found live (`.TODO/THE_DECIDED_ACT.md`): a COO on DeepSeek decided `check-time`
 * fourteen times and it never reached the clock; a plan step went out as seven
 * GitHub reads with no owner or repo; a facet wrote a full report while choosing
 * to reach out and the words were dropped; a second outreach was turned away and
 * never asked again; and the record of not sending said nothing of what was not
 * sent, so the mind wrote the report off as delivered.
 */

import { describe, it, expect } from 'vitest'
import type { ReadonlySimulationState, SimulationContext, EntityInput, StateCommands } from '#core/types'
import { buildStateCommands, type CommandDependencies } from '#faculties/executive.engine/commands'
import { buildExecutiveContext, extractAbilities } from '#faculties/executive.engine/context'
import { buildUserMessage } from '#faculties/executive.engine/prompt.factory'
import { actionRecordEntity } from '#faculties/executive.engine/action.record'
import type { ExecutiveContext, ExecutiveOutputFull } from '#faculties/executive.engine/types'
import { GenerativeModel } from '#cognition/generative.model'
import { PlanningEngine } from '#cognition/faculties/planning.engine/engine'
import { createTestBus } from '#cognition/bus'
import { AffordanceSynthesizer } from '#agency/engines/affordance.synthesizer'
import { DeliberationEngine, type DeliberationFacetProvider } from '#agency/engines/deliberation.engine'
import { MotorSchemaExecutor, AWAIT_TIMEOUT } from '#agency/engines/motor.schema.executor'
import type { OutreachAuthor, OutreachResult } from '#agency/engines/motor.schema.executor'
import { SchemaRepertoire } from '#agency/schemas/repertoire'
import { externalSchemas } from '#agency/schemas/external'
import { missingRequired } from '#agency/types'
import { INNATE_SCHEMAS } from '#agency/schemas/innate'
import { parseResponse } from '#faculties/executive.engine/parser'
import { enact } from '#agency/execution.primitives'

const CTX = {} as unknown as SimulationContext
type Mut = { tick: number; time: number; entities: Map<string, any>; metrics: Map<string, number> }
const fresh  = (): Mut => ( { tick: 1, time: 1000, entities: new Map(), metrics: new Map( [ [ 'energy.level', 80 ] ] ) } )
const frozen = ( s: Mut ) => s as unknown as ReadonlySimulationState
const apply  = ( s: Mut, c?: StateCommands ) => {
  for( const e of c?.set ?? [] ) s.entities.set( e.id, { createdAt: 0, updatedAt: 0, ...e } )
  for( const id of c?.delete ?? [] ) s.entities.delete( id )
}
const known = ( s: Mut, keid: string, name: string ) =>
  s.entities.set(`ke-${ keid }`, { id: `ke-${ keid }`, type: 'known-entity', metadata: { keid, name, minds: true } } )

// ── 1. a stance the mind names is willed ─────────────────────

describe('a stance the mind names is willed, as an ability is', () => {
  it('check-time becomes an intent toward nothing — and is not reported as unknown', () => {
    const out = decide( fresh(), { type: 'check-time', reasoning: 'r', expectedOutcome: '' } )
    const intent = out.set!.find( e => e.type === 'ideomotor.intent')
    expect( intent?.metadata?.['schema'] ).toBe('check-time')
    expect( intent?.metadata?.['targetEntityId'] ).toBeUndefined()
    expect( out.set!.some( e => e.type === 'action.unresolved') ).toBe( false )
  } )

  it('a stance that acts on something needs the thing — willed toward nothing, she is told', () => {
    const blind = decide( fresh(), { type: 'inspect', reasoning: 'r', expectedOutcome: '' } )
    expect( blind.set!.some( e => e.type === 'ideomotor.intent') ).toBe( false )
    expect( blind.set!.some( e => e.type === 'action.untargeted') ).toBe( true )

    const s = fresh(); known( s, 'ke:pr', 'PR 225' )
    const aimed = decide( s, { type: 'inspect', target: 'PR 225', reasoning: 'r', expectedOutcome: '' } )
    expect( aimed.set!.find( e => e.type === 'ideomotor.intent')?.metadata?.['targetEntityId'] ).toBe('ke:pr')
  } )

  it('an invented name is still reported', () => {
    const out = decide( fresh(), { type: 'query', reasoning: 'r', expectedOutcome: '' } )
    expect( out.set!.find( e => e.type === 'action.unresolved')?.metadata?.['names'] ).toEqual( [ 'query' ] )
  } )
} )

// ── 2. a plan step carries its args; an act without them is not offered ──

const READ = externalSchemas( [ { name: 'list_commits', description: 'List commits.', requires: [ 'owner', 'repo' ] } ] )[ 0 ]!

describe('a plan step carries what its act needs', () => {
  const STEP = { action: 'list_commits', args: { owner: 'mindot-labs', repo: 'will' },
    description: 'read', expectedOutcome: 'commits', prerequisites: [], estimatedDuration: 3 }

  it('kept on the plan, and projected onto the prior the field weighs', async () => {
    const engine = planner( 'execute', [ STEP ] )
    const res = await engine.react( 0 as never, 1 as never, frozen( fresh() ), CTX )
    expect( engine.getPlan('goal-1')!.steps[ 0 ]!.args ).toEqual( STEP.args )
    const prior = res.commands!.set!.find( e => e.type === 'plan.prior')
    expect( prior?.metadata?.['parameters'] ).toEqual( STEP.args )
  } )

  it('kept through a revision, too', async () => {
    const engine = planner( 'execute', [ { ...STEP, args: undefined } ] )
    await engine.react( 0 as never, 1 as never, frozen( fresh() ), CTX )
    engine.attachExecutiveEngine( stub( 'revise', [ STEP ] ) )
    await engine.react( 0 as never, 2 as never, frozen( fresh() ), CTX )
    expect( engine.getPlan('goal-1')!.steps[ 0 ]!.args ).toEqual( STEP.args )
  } )

  it('an act lacking what it requires is in the field but cannot be chosen', async () => {
    const field = async ( parameters: Record<string, unknown> ) => {
      const s = fresh()
      s.entities.set('ideomotor-list_commits', { id: 'ideomotor-list_commits', type: 'ideomotor.intent',
        metadata: { schema: 'list_commits', parameters, priority: 0.8 } } )
      const repertoire = new SchemaRepertoire(); repertoire.registerExternal( READ )
      const synth = new AffordanceSynthesizer( repertoire.schemas() ); synth.attachRepertoire( repertoire )
      return ( await synth.react( 0 as never, 2 as never, frozen( s ), CTX ) ).commands!.set!
        .find( e => e.type === 'affordance' && e.metadata!['schema'] === 'list_commits')!.metadata!
    }
    const lacking = await field( { owner: 'mindot-labs' } )
    expect( lacking['available'] ).toBe( false )
    expect( lacking['lacking'] ).toEqual( [ 'repo' ] )
    expect( ( await field( { owner: 'mindot-labs', repo: ' ' } ) )['available'] ).toBe( false )
    const whole = await field( { owner: 'mindot-labs', repo: 'will' } )
    expect( whole['available'] ).toBe( true )
    expect( whole['lacking'] ).toBeUndefined()
  } )

  it('lacking only its specifics, an ability is still one she has — not "not available"', () => {
    const offer = ( available: boolean, extra: Record<string, unknown> = {} ) => {
      const s = fresh()
      s.entities.set('agency-schema-warn', { id: 'agency-schema-warn', type: 'agency.schema',
        metadata: { id: 'warn', kind: 'primitive', source: 'external', description: 'Warn someone.', binds: 'someone' } } )
      s.entities.set('aff-warn', { id: 'aff-warn', type: 'affordance',
        metadata: { schema: 'warn', source: 'external', available, parameters: {}, targetEntityId: 'ke:ada', ...extra } } )
      return extractAbilities( frozen( s ) )!.find( a => a.name === 'warn')!
    }
    expect( offer( false, { lacking: [ 'reason' ] } ).unavailable ).toBeUndefined()
    expect( offer( false ).unavailable ).toBe( true )
  } )

  it('the body will not send it either — it fails at once, naming what was missing', async () => {
    const send = async ( parameters: Record<string, unknown> ) => {
      const s = fresh()
      s.entities.set('agency-intent-1', { id: 'agency-intent-1', type: 'agency.intent', createdAt: 0, updatedAt: 0,
        metadata: { schema: 'list_commits', status: 'selected', parameters, expectedReward: 0.5, expectedValence: 0 } } )
      const exec = new MotorSchemaExecutor(); exec.registerSchema( READ )
      apply( s, ( await exec.react( 0, 1, frozen( s ), CTX ) ).commands )
      return s
    }
    const lacking = await send( { owner: 'mindot-labs' } )
    const failed  = [ ...lacking.entities.values() ].find( e => e.type === 'agency.outcome')
    expect( failed?.metadata?.['success'] ).toBe( false )
    expect( String( failed?.metadata?.['description'] ) ).toContain('needs repo')
    expect( lacking.entities.has('agency-intent-1') ).toBe( false )

    const whole = await send( { owner: 'mindot-labs', repo: 'will' } )
    expect( whole.entities.get('agency-intent-1')?.metadata?.['status'] ).toBe('awaiting')
  } )

  it('missing means absent, null or blank — never a value the mind gave', () => {
    expect( missingRequired( READ, { owner: 'o', repo: 0 } ) ).toEqual( [] )
    expect( missingRequired( READ, { owner: null, repo: '' } ) ).toEqual( [ 'owner', 'repo' ] )
    expect( missingRequired( READ, undefined ) ).toEqual( [ 'owner', 'repo' ] )
  } )
} )

// ── 3. a deliberating facet's words reach the outreach ───────

describe('what a deliberating facet wrote for its choice is kept', () => {
  it('its words become the gist; its other args ride over the candidate\'s', async () => {
    const eng = new DeliberationEngine()
    eng.attachExecutive( choosing( { type: 'reach-out', args: { content: '[Report] three PRs merged', to: 'Fabrice', tone: 'brief' } } ) )
    const s = fresh()
    s.entities.set('agency-intent-1', { id: 'agency-intent-1', type: 'agency.intent', createdAt: 0, updatedAt: 0,
      metadata: { status: 'deliberating', schema: 'reflect', parameters: {}, candidates: [
        { schema: 'reach-out', targetEntityId: 'ke:fab', parameters: { targetEntityName: 'Fabrice' } }, { schema: 'reflect' } ] } } )
    const intent = ( await eng.react( 0, 1, frozen( s ), CTX ) ).commands!.set!.find( e => e.type === 'agency.intent')!
    expect( intent.metadata!['schema'] ).toBe('reach-out')
    expect( intent.metadata!['parameters'] ).toEqual( { targetEntityName: 'Fabrice', gist: '[Report] three PRs merged', tone: 'brief' } )
  } )

  it('any other act keeps its args whole — a tool\'s own body is not something to say', async () => {
    const eng = new DeliberationEngine()
    eng.attachExecutive( choosing( { type: 'create_issue', args: { repo: 'will', body: 'Steps to reproduce' } } ) )
    const s = fresh()
    s.entities.set('agency-intent-1', { id: 'agency-intent-1', type: 'agency.intent', createdAt: 0, updatedAt: 0,
      metadata: { status: 'deliberating', schema: 'reflect', parameters: {}, candidates: [
        { schema: 'create_issue', parameters: { owner: 'mindot-labs' } }, { schema: 'reflect' } ] } } )
    const intent = ( await eng.react( 0, 1, frozen( s ), CTX ) ).commands!.set!.find( e => e.type === 'agency.intent')!
    expect( intent.metadata!['parameters'] ).toEqual( { owner: 'mindot-labs', repo: 'will', body: 'Steps to reproduce' } )
  } )
} )

// ── 4. a turned-away outreach is asked again ─────────────────

describe('an outreach turned away for one in flight is asked again', () => {
  it('and goes out once the other has landed', async () => {
    const author = scripted( [ { bubbles: [], deferred: true }, { bubbles: [ 'Hello Ada.' ] } ] )
    const outcomes = await run( reachingOut(), outreach( author ), 4 )
    expect( author.asked ).toBe( 2 )
    expect( outcomes.some( o => o['success'] === true ) ).toBe( true )
  } )

  it('a pass that never ran for any other reason is not asked again', async () => {
    const author = scripted( [ { bubbles: [] } ] )
    await run( reachingOut(), outreach( author ), 4 )
    expect( author.asked ).toBe( 1 )
  } )

  it('turned away every time, the clock still writes it off', async () => {
    const author = scripted( [ { bubbles: [], deferred: true } ] )
    const outcomes = await run( reachingOut(), outreach( author ), AWAIT_TIMEOUT + 3 )
    expect( outcomes.some( o => o['success'] === false ) ).toBe( true )
    expect( author.asked, 'once a tick until then — and not on the tick it is written off').toBe( AWAIT_TIMEOUT )
  } )
} )

// ── 5. the record of not sending says what was not sent ──────

describe('"I chose not to" says what, and toward whom', () => {
  it('a withheld outreach names what was on her mind', async () => {
    const s = reachingOut( { gist: 'The weekly report: three PRs merged.' } )
    const outcomes = await run( s, outreach( scripted( [ { bubbles: [], withheld: true, answered: true } ] ) ), 3 )
    expect( String( outcomes.find( o => o['withheld'] === true )!['description'] ) )
      .toBe('I considered saying "The weekly report: three PRs merged." and chose not to.')
  } )

  it('each recent act names whom it was toward, by name', async () => {
    const s = fresh(); known( s, 'ke:ada', 'Ada' )
    apply( s, { set: [ actionRecordEntity( { type: 'reach-out', status: 'withheld', tick: 1, targetEntityId: 'ke:ada', outcome: 'I chose not to.' } ) ] } )
    const ctx = await buildExecutiveContext( s as never,
      { workingMemory: null, goalManager: null, episodicConsolidator: null, semanticIntegrator: null } )
    expect( ctx.recentActions[ 0 ]!.toward ).toBe('Ada')
    expect( render( s, ctx.recentActions ) ).toContain('- ⊘ chose not to **reach-out** toward Ada (tick 1')
  } )
} )

// ── found on the live run that checked these ─────────────────

describe('what run 4 turned up', () => {
  it('an introspection block with a list left out is read whole, never trusted whole', () => {
    const tagged = '\n[INTROSPECTION]\n' + JSON.stringify( { introspection: {
      explanation: 'I kept re-reading', lessonsLearned: 'one lesson, not a list', recommendations: [ 'ask', 3, '' ] } } ) + '\n[/INTROSPECTION]'
    const out = parseResponse( JSON.stringify( { actions: [], confidence: 0.8, reasoning: 'r' + tagged } ), frozen( fresh() ), [] )
    expect( out.introspection ).toEqual( { explanation: 'I kept re-reading',
      identifiedBiases: [], lessonsLearned: [ 'one lesson, not a list' ], recommendations: [ 'ask' ] } )

    const bare = '\n[INTROSPECTION]\n' + JSON.stringify( { introspection: { identifiedBiases: [ 'haste' ] } } ) + '\n[/INTROSPECTION]'
    expect( parseResponse( JSON.stringify( { actions: [], confidence: 0.8, reasoning: 'r' + bare } ), frozen( fresh() ), [] )
      .introspection!.explanation ).toBe('')
  } )

  it('someone unnamed is "someone", never her own anchor for them', async () => {
    const s = fresh()
    s.entities.set('ke-x', { id: 'ke-x', type: 'known-entity', metadata: { keid: 'ke:x', familiarity: 0.9, minds: true } } )
    const synth = new AffordanceSynthesizer( INNATE_SCHEMAS ); synth.attachRepertoire( new SchemaRepertoire() )
    const toward = ( await synth.react( 0 as never, 2 as never, frozen( s ), CTX ) ).commands!.set!
      .filter( e => e.type === 'affordance' && e.metadata!['targetEntityId'] === 'ke:x')
    expect( toward.length ).toBeGreaterThan( 0 )
    for( const a of toward ) expect( JSON.stringify( a.metadata!['parameters'] ) ).not.toContain('ke:x')

    const author = scripted( [ { bubbles: [ 'Hi.' ] } ] )
    const named: string[] = []
    const exec = outreach( { authorOutreach: async ( _id: string, name: string ) => { named.push( name ); return author.authorOutreach( _id, name ) } } as never )
    const t = fresh()
    t.entities.set('intent-1', { id: 'intent-1', type: 'agency.intent', createdAt: 0, updatedAt: 0,
      metadata: { schema: 'reach-out', status: 'selected', targetEntityId: 'ke:x', parameters: {}, expectedReward: 0.6, expectedValence: 0.2 } } )
    await run( t, exec, 2 )
    expect( named ).toEqual( [ 'someone' ] )

    const reach = INNATE_SCHEMAS.find( x => x.id === 'reach-out')!
    expect( enact( { schema: reach, parameters: {}, targetEntityId: 'ke:x', energy: 80, stress: 10 } ).description )
      .toBe('I reach toward someone. The words are sent; their effect is not yet known.')
  } )
} )

// ── helpers ──────────────────────────────────────────────────

function decide( s: Mut, action: ExecutiveOutputFull['actions'][number] ){
  const deps = { summarizer: null, goalManager: null, semanticIntegrator: null, bus: null,
    salience: new GenerativeModel() } as unknown as CommandDependencies
  const footprint = { tickObserved: 1, entitiesRead: new Set(), metricsRead: new Set(), entitiesModified: new Set(),
    intendedCommands: {}, source: 'executive-engine' }
  return buildStateCommands( { actions: [ action ], reasoning: 'r', confidence: 0.8 } as ExecutiveOutputFull,
    footprint as never, s as never, deps, [] ).commands
}

function stub( action: string, steps: unknown[] ){
  return { latestOutput: { plans: [ { action, goalId: 'goal-1', executionTier: 'automatic',
    expectedOutcome: 'done', estimatedCost: 5, feasibility: 0.8, steps } ] }, isFresh: () => true } as never
}

function planner( action: string, steps: unknown[] ): PlanningEngine {
  const engine = new PlanningEngine( { bus: createTestBus() } )
  engine.attachGoalManager( { getGoal: () => undefined, getActiveGoals: () => [] } as never )
  engine.attachExecutiveEngine( stub( action, steps ) )
  return engine
}

function choosing( action: Record<string, unknown> ): DeliberationFacetProvider {
  return { spawnFacet(){
    let listener: ( ( d: { decision: unknown } ) => void ) | null = null
    return { attention: 'available', handle: {
      setFocus(){}, destroy(){},
      subscribe( l ){ listener = l; return () => { listener = null } },
      async report(){ listener?.( { decision: { actions: [ action ] } } ) },
    } }
  } }
}

function reachingOut( parameters: Record<string, unknown> = {} ): Mut {
  const s = fresh()
  s.entities.set('intent-1', { id: 'intent-1', type: 'agency.intent', createdAt: 0, updatedAt: 0,
    metadata: { schema: 'reach-out', status: 'selected', targetEntityId: 'ke:ada',
      parameters: { targetEntityName: 'Ada', ...parameters }, expectedReward: 0.6, expectedValence: 0.2 } } )
  return s
}

/** An author answering from a script, the last answer repeating. */
function scripted( answers: OutreachResult[] ): OutreachAuthor & { asked: number } {
  const a = { asked: 0, authorOutreach: async () => answers[ Math.min( a.asked++, answers.length - 1 ) ]! }
  return a
}

function outreach( author: OutreachAuthor ): MotorSchemaExecutor {
  const exec = new MotorSchemaExecutor()
  exec.attachProactiveCommunicator( { executeAction: async () => ( { success: true, description: 'sent',
    commands: { set: [] }, feedback: { outcomeQuality: 0.85, surprise: 0, lessons: [] } } ) } as never )
  exec.attachGrants( { isAllowed: () => true } as never )
  exec.attachOutreachAuthor( author )
  return exec
}

async function run( s: Mut, exec: MotorSchemaExecutor, ticks: number ){
  const outcomes: Array<Record<string, unknown>> = []
  for( let t = 1; t <= ticks; t++ ){
    s.tick = t
    const r = await exec.react( 0, t, frozen( s ), CTX )
    for( const e of ( r.commands?.set ?? [] ) as EntityInput[] )
      if( e.type === 'agency.outcome') outcomes.push( e.metadata as Record<string, unknown> )
    apply( s, r.commands )
    await new Promise( r => setImmediate( r ) )   // let the authoring promise settle
  }
  return outcomes
}

function render( s: Mut, recentActions: ExecutiveContext['recentActions'] ): string {
  const context = { identity: { name: 'Lora', prompt: 'I am.', values: [], traits: {}, style: 'plain' },
    worldState: { energyLevel: 80, sleepPressure: 10, stressLoad: 5, circadianPhase: 0.5, timeOfDay: 12, threatLevel: 0 },
    affect: { dominantEmotion: 'calm', valence: 0.1, arousal: 0.2, dominance: 0.5, blends: [] },
    goals: [], plans: [], relevantPlanIds: [], percepts: [], workingMemory: [], memories: [],
    beliefs: [], beliefsOmitted: 0, recentActions, spokenTurns: [] } as unknown as ExecutiveContext
  return buildUserMessage( { context, state: s as never, qualityModulation: 1, epistemicUncertainty: 0.3,
    deps: { summarizer: null }, focus: { title: 'T', content: 'c' }, mode: 'master' } as never )
}
