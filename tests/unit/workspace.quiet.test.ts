// ─────────────────────────────────────────────────────────────
// tests/unit/workspace.quiet.test.ts
// ─────────────────────────────────────────────────────────────
// GWT gate item 6a–6c: what holds still is not news. Three faculties published
// a level every tick at or above the workspace threshold (0.4), so the
// executive's buffer was charged at every cooldown's end and the interval paced
// nothing (devspace `__GWT_GATE.md` item 6). Each publishes on change now. The
// bus still carries every event to the faculties; only the workspace admission
// moves.

import { describe, it, expect } from 'vitest'
import type { ReadonlySimulationState, SimulationContext } from '#core/types'
import { GoalManager } from '#faculties/goal.manager'
import { AestheticEvaluator, DRIVE_CHANGE_STEP } from '#faculties/aesthetic.evaluator'
import { ActionSelector, ROUTINE_SELECTION_SALIENCE } from '#agency/engines/action.selector'
import { MotorSchemaExecutor } from '#agency/engines/motor.schema.executor'
import { WORKSPACE_THRESHOLD } from '#faculties/executive.engine/config'
import { GOAL_STILL_BLOCKED_SALIENCE } from '#faculties/goal.manager'
import { AffectiveBlender } from '#faculties/affective.blender'
import { settlementEntity, settlementId } from '#agency/settlement'
import { WorkingMemory } from '#faculties/working.memory'
import { FrustrationEvaluator } from '#faculties/frustration.evaluator'
import { StressRegulator } from '#faculties/stress.regulator'
import { EARLY_IGNITION_SALIENCE } from '#faculties/executive.engine/config'

const CTX = {} as unknown as SimulationContext

interface Published { type: string; salience: number; payload: Record<string, unknown> }
function busSpy(): { bus: never; events: Published[] } {
  const events: Published[] = []
  return {
    bus:    { publish: ( e: Published ) => events.push( e ), subscribe: () => () => {} } as never,
    events,
  }
}

function state( tick: number, metrics: Record<string, number> = {}, entities: Array<{ id: string; type: string; metadata?: Record<string, unknown> }> = [] ): ReadonlySimulationState {
  const em = new Map<string, unknown>()
  for( const e of entities ) em.set( e.id, { id: e.id, type: e.type, createdAt: 0, updatedAt: 0, metadata: e.metadata } )
  return { tick, time: 0, entities: em, metrics: new Map( Object.entries( metrics ) ) } as unknown as ReadonlySimulationState
}

// ── 6a. goal.state.changed on prediction error ───────────────────────────────

describe('GoalManager — the goal count is news when it changes (6a)', () => {
  it('a count that holds publishes nothing; a goal added publishes, admitted', async () => {
    const gm = new GoalManager(); const spy = busSpy(); gm.attachBus( spy.bus )
    const changed = () => spy.events.filter( e => e.type === 'goal.state.changed')

    for( let t = 1; t <= 100; t++ ) await gm.react( 1000 as never, t as never, state( t ), CTX )
    expect( changed() ).toHaveLength( 0 )

    // The seek-engagement drive forms a goal: the count moves 0 → 1.
    await gm.react( 1000 as never, 101 as never, state( 101, { 'drive.seek_engagement': 0.8, 'emotion.boredom': 0.7 } ), CTX )
    expect( gm.getActiveGoals() ).toHaveLength( 1 )
    expect( changed() ).toHaveLength( 1 )
    expect( changed()[0]!.payload['activeCount'] ).toBe( 1 )
    expect( changed()[0]!.salience ).toBeGreaterThanOrEqual( WORKSPACE_THRESHOLD )

    // While the prediction catches up, the count keeps missing it by less: the
    // trailing errors publish at their own salience, not floored at the
    // threshold, and most stay out of the workspace.
    for( let t = 102; t <= 130; t++ ) await gm.react( 1000 as never, t as never, state( t, { 'emotion.boredom': 0.7 } ), CTX )
    const admitted = changed().filter( e => e.salience >= WORKSPACE_THRESHOLD )
    expect( changed().length ).toBeGreaterThan( admitted.length )
    expect( admitted.length ).toBeLessThanOrEqual( 3 )
  })
})

// ── 6b. a routine act is not news ───────────────────────────────────────────

describe('agency — a routine act stays out of the workspace (6b)', () => {
  it('a routine selection publishes below the threshold', async () => {
    const sel = new ActionSelector(); const spy = busSpy(); sel.attachBus( spy.bus )
    await sel.react( 0, 1, state( 1, {}, [
      { id: 'a1', type: 'affordance', metadata: { schema: 'rest', source: 'innate', parameters: {}, expectedValence: 0, expectedReward: 0.3, cost: 0.05, habitStrength: 0, available: true, tags: [], tick: 1 } },
    ] ), CTX )
    const made = spy.events.filter( e => e.type === 'agency.selection.made')
    expect( made ).toHaveLength( 1 )
    expect( made[0]!.salience ).toBe( ROUTINE_SELECTION_SALIENCE )
    expect( ROUTINE_SELECTION_SALIENCE ).toBeLessThan( WORKSPACE_THRESHOLD )
  })

  it('an enacted act carries its surprise as its salience, no floor', async () => {
    for( const expectedReward of [ 0, 0.5, 1 ] ){
      const exec = new MotorSchemaExecutor(); const spy = busSpy(); exec.attachBus( spy.bus )
      await exec.react( 0, 7, state( 7, {}, [
        { id: 'intent-1', type: 'agency.intent', metadata: { status: 'selected', schema: 'rest', parameters: {}, expectedReward } },
      ] ), CTX )
      const enacted = spy.events.filter( e => e.type === 'agency.enacted')
      expect( enacted ).toHaveLength( 1 )
      expect( enacted[0]!.salience ).toBe( enacted[0]!.payload['surprise'] )
    }
  })
})

// ── 6c. boredom on onset and change ─────────────────────────────────────────

describe('AestheticEvaluator — the seek-engagement drive is published on change (6c)', () => {
  const drives = ( events: Published[] ) => events.filter( e => e.type === 'drive.seek_engagement')
  const tick = async ( ae: AestheticEvaluator, t: number, percepts?: number ) => {
    if( percepts != null )
      ae.onCognitiveEvent( { type: 'percept.category.updated', version: 1, sourceEngine: 'test', salience: 0, payload: { category: 'thing', count: percepts } } as never )
    return ae.react( 1000 as never, t as never, state( t ), CTX )
  }
  const driveOf = ( r: { commands?: { metrics?: Array<[ string, number ]> } } ) =>
    ( r.commands?.metrics ?? [] ).find( m => m[0] === 'drive.seek_engagement')?.[1] ?? 0

  it('a Will bored for an hour publishes the onset and the moves only', async () => {
    const ae = new AestheticEvaluator(); const spy = busSpy(); ae.attachBus( spy.bus )
    let driving = 0
    for( let t = 1; t <= 3600; t++ ) if( driveOf( await tick( ae, t ) ) > 0 ) driving++

    // The level is still a metric every tick the drive holds…
    expect( driving ).toBeGreaterThan( 3000 )
    // …and the event marks the onset and each move of a step or more.
    const published = drives( spy.events )
    expect( published.length ).toBeGreaterThanOrEqual( 1 )
    expect( published.length ).toBeLessThanOrEqual( 5 )
    for( let i = 1; i < published.length; i++ ){
      const step = Math.abs( ( published[i]!.payload['boredom'] as number ) - ( published[i - 1]!.payload['boredom'] as number ) ) * 1.2
      expect( step ).toBeGreaterThanOrEqual( DRIVE_CHANGE_STEP - 1e-9 )
    }
  })

  it('a drive that lapses and returns publishes its onset again, however close the level', async () => {
    const ae = new AestheticEvaluator(); const spy = busSpy(); ae.attachBus( spy.bus )
    let t = 0
    while( drives( spy.events ).length === 0 && t < 1000 ) await tick( ae, ++t )
    const first = drives( spy.events )[0]!

    // Varied stimulus lifts the boredom below the cut-off: the drive lapses.
    let lapsed = false
    for( let i = 0; i < 200 && !lapsed; i++ ) lapsed = driveOf( await tick( ae, ++t, i % 2 === 0 ? 0 : 20 ) ) === 0
    expect( lapsed ).toBe( true )

    // Quiet again: boredom climbs back over the cut-off and the drive returns.
    let back = false
    for( let i = 0; i < 400 && !back; i++ ) back = driveOf( await tick( ae, ++t, 0 ) ) > 0
    expect( back ).toBe( true )

    const all = drives( spy.events )
    expect( all ).toHaveLength( 2 )
    const second = all[1]!
    // Close to the first level: only the lapse makes it news.
    expect( Math.abs( ( second.payload['boredom'] as number ) - ( first.payload['boredom'] as number ) ) * 1.2 ).toBeLessThan( DRIVE_CHANGE_STEP )
  })
})

// ── What the calibrated scale (6d) brought to light ─────────────────────────

describe('a goal still blocked is the same news (6e)', () => {
  it('the first crossing reaches the workspace; later ones publish below it', async () => {
    const gm = new GoalManager(); const spy = busSpy(); gm.attachBus( spy.bus )
    const boredStill = { 'emotion.boredom': 0.7 }
    await gm.react( 1000 as never, 1 as never, state( 1, { 'drive.seek_engagement': 0.8, ...boredStill } ), CTX )
    for( let t = 2; t <= 70; t++ ) await gm.react( 1000 as never, t as never, state( t, boredStill ), CTX )
    const blocked = spy.events.filter( e => e.type === 'goal.blocked')
    expect( blocked.map( e => e.payload['ticksStuck'] ) ).toEqual( [ 20, 40, 60 ] )
    expect( blocked[0]!.salience ).toBeGreaterThanOrEqual( WORKSPACE_THRESHOLD )
    expect( blocked.slice( 1 ).map( e => e.salience ) ).toEqual( [ GOAL_STILL_BLOCKED_SALIENCE, GOAL_STILL_BLOCKED_SALIENCE ] )
    expect( GOAL_STILL_BLOCKED_SALIENCE ).toBeLessThan( WORKSPACE_THRESHOLD )
  })
})

describe('a steady mood is not news (6d)', () => {
  const CALM = { 'emotion.contentment': 0.3 }
  const JOLT = { 'emotion.fear': 0.9, 'emotion.vigilance': 0.8 }

  it('publishes affect.state.shifted on a shift, by its surprise, not every tick at its level', async () => {
    const blender = new AffectiveBlender(); const spy = busSpy(); blender.attachBus( spy.bus )
    for( let t = 0; t < 60; t++ ) await blender.react( 1000, t, state( t, CALM ), CTX )
    spy.events.length = 0
    for( let t = 60; t < 120; t++ ) await blender.react( 1000, t, state( t, CALM ), CTX )
    expect( spy.events.filter( e => e.type === 'affect.state.shifted') ).toHaveLength( 0 )

    await blender.react( 1000, 120, state( 120, JOLT ), CTX )
    const shifted = spy.events.filter( e => e.type === 'affect.state.shifted')
    expect( shifted ).toHaveLength( 1 )
    expect( shifted[0]!.salience ).toBeGreaterThanOrEqual( WORKSPACE_THRESHOLD )
  })
})

describe('a settled act that fails lapses its settlement', () => {
  const settled = settlementEntity( { schema: 'reach-out', targetEntityId: 'ada', tick: 1 as never, expiresAt: 500 as never } )
  const outcome = ( metadata: Record<string, unknown> ) => ( { id: 'agency-outcome-1', type: 'agency.outcome', metadata: { schema: 'reach-out', targetEntityId: 'ada', tick: 5, ...metadata } } )
  const affordance = { id: 'a1', type: 'affordance', metadata: { schema: 'wait', source: 'innate', parameters: {}, expectedValence: 0, expectedReward: 0.3, cost: 0.05, habitStrength: 0, available: true, tags: [], tick: 5 } }
  const deletes = async ( out: Record<string, unknown> ) => {
    const r = await new ActionSelector().react( 0, 5, state( 5, {}, [ settled as never, outcome( out ), affordance ] ), CTX )
    return r.commands?.delete ?? []
  }

  it('a failure drops the settlement on that act', async () => {
    expect( await deletes( { success: false } ) ).toContain( settlementId('reach-out', 'ada') )
  })

  it('a success, a withheld turn, or another target\'s failure leaves it', async () => {
    expect( await deletes( { success: true } ) ).not.toContain( settlementId('reach-out', 'ada') )
    expect( await deletes( { withheld: true } ) ).not.toContain( settlementId('reach-out', 'ada') )
    expect( await deletes( { success: false, targetEntityId: 'bo' } ) ).not.toContain( settlementId('reach-out', 'ada') )
  })
})

describe('an active goal does not flicker in working memory (6e)', () => {
  it('a lapsed active goal is held again in the same pass, so the load never empties and nothing is news', async () => {
    const wm = new WorkingMemory(); const spy = busSpy(); wm.attachBus( spy.bus )
    const goal = { id: 'goal-1', type: 'goal', metadata: { status: 'active', description: 'stay engaged', priority: 0.5 } }
    const loads: number[] = []
    for( let t = 1; t <= 120; t++ ){
      const r = await wm.react( 1000, t, state( t, {}, [ goal ] ), CTX )
      loads.push( r.commands!.metrics!.find( ( [ k ] ) => k === 'memory.working.items' )![1] )
    }
    expect( Math.min( ...loads ) ).toBe( 1 )
    const late = spy.events.filter( e => e.type === 'memory.working.changed').slice( 20 )
    expect( late.every( e => e.salience < WORKSPACE_THRESHOLD ) ).toBe( true )
  })
})

describe('a held frustration is not a fresh surprise (6e)', () => {
  it('a goal stuck for minutes publishes elevated frustration by its surprise, so it does not keep waking the master', async () => {
    const fe = new FrustrationEvaluator(); const spy = busSpy(); fe.attachBus( spy.bus )
    for( let t = 1; t <= 400; t++ ){
      if( t % 20 === 0 ) for( const g of [ 'g1', 'g2', 'g3' ] )
        fe.onCognitiveEvent( { type: 'goal.blocked', version: 1, sourceEngine: 'goal-manager', salience: 0.3, payload: { goalId: g, ticksStuck: t, priority: 0.9 } } as never )
      await fe.react( 1000, t, state( t ), CTX )
    }
    const elevated = spy.events.filter( e => e.type === 'emotion.frustration.elevated')
    expect( elevated.length ).toBeGreaterThan( 0 )
    expect( elevated.every( e => ( e.payload['frustration'] as number ) > 0.5 ) ).toBe( true )
    expect( elevated.filter( e => e.salience >= EARLY_IGNITION_SALIENCE ).length ).toBeLessThanOrEqual( 2 )
  })
})

describe('a drive\'s goal given up is not taken straight back up (6e)', () => {
  it('is re-adopted only once the drive has eased and risen again', async () => {
    const gm = new GoalManager()
    const bored  = { 'drive.seek_engagement': 0.8, 'emotion.boredom': 0.95, 'emotion.frustration': 0.9 }
    const engaged = ( t: number ) => gm.getActiveGoals().filter( g => g.tags.includes('engagement') ).length + 0 * t
    let t = 1, adopted = 0, last = 0
    const step = async ( metrics: Record<string, number> ) => {
      await gm.react( 1000 as never, t as never, state( t, metrics ), CTX )
      const now = engaged( t ); if( now > last ) adopted++; last = now; t++
    }
    while( t <= 1500 ) await step( bored )
    expect( adopted ).toBe( 1 )                    // given up once, never respawned while still bored
    expect( engaged( t ) ).toBe( 0 )
    for( let i = 0; i < 5; i++ ) await step( { 'drive.seek_engagement': 0.1, 'emotion.boredom': 0.95 } )
    await step( bored )
    expect( engaged( t ) ).toBe( 1 )               // eased and rose again: taken up anew
  })
})

describe('a stress zone transition is said at the transition (6e)', () => {
  it('a load held in distress publishes the transition once, not every tick', async () => {
    const sr = new StressRegulator(); const spy = busSpy(); sr.attachBus( spy.bus )
    let load = 45, high = 0
    for( let t = 1; t <= 120; t++ ){
      const r = await sr.react( 1000, t, state( t, { 'stress.load': load, 'deadline.nearest': 60 } ), CTX )
      load = r.commands!.metrics!.find( ( [ k ] ) => k === 'stress.load' )![1]
      if( load >= 50 ) high++
    }
    const zones = spy.events.filter( e => e.type === 'stress.zone.transition').map( e => e.payload['zone'] )
    expect( high ).toBeGreaterThan( 20 )
    expect( zones ).toEqual( [ ...new Set( zones ) ] )            // each zone said once, at its crossing
    expect( zones.length ).toBeGreaterThan( 0 )
  })
})
