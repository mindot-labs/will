// ─────────────────────────────────────────────────────────────
// tests/integration/idle.rest.test.ts  —  resting when nothing is owed (S3)
// ─────────────────────────────────────────────────────────────
//
// The energy note's S3: a host's option, off by default. With it on, a Will
// with nothing owed stands its own thinking down after `afterSeconds`; an
// obligation wakes it at the next tick, a goal of its own or its host's keeps
// it from idling at all, and the first cycle after is told why it woke.

import { describe, it, expect } from 'vitest'
import { wholeMind, section } from '../unit/helpers/whole.mind'
import { IDLE_RESTING, IDLE_SECONDS, IDLE_WOKE, idleRestParams, idleRestStep, resolveIdleRest, DRIVE_GOAL_TAG } from '#cognition/idle.rest'
import { MAX_REST_SECONDS } from '#cognition/felt.body'
import type { ReadonlySimulationState } from '#core/types'
import { WillStem } from '#stem/index'
import type { WillConfig } from '#stem/mind'

type Mind = ReturnType<typeof wholeMind>
const live = async ( w: Mind, seconds: number ) => { for( let s = 0; s < seconds; s++ ) await w.simulation.step( 1 ) }
const metric = ( w: Mind, k: string ) => w.simulation.stateManager.getMetric( k ) ?? 0
const handoff = ( w: Mind ) => w.cognition.executiveEngine.onCognitiveEvent( { type: 'executive.facet.handoff', version: 1, sourceEngine: 'audition-engine', salience: 0.9,
  payload: { subjectEntityId: 'ada', threadId: 'ada', body: { kind: 'escalation', reasoning: 'they need the report today' } } } as never )

describe('idle rest is a host\'s option, refused early when malformed', () => {
  it('refuses an afterSeconds or maxSeconds that is not a positive number', () => {
    for( const bad of [ 0, -5, Number.NaN, Infinity ] )
      expect( () => resolveIdleRest( { afterSeconds: bad } ) ).toThrow( /afterSeconds/ )
    expect( () => resolveIdleRest( { afterSeconds: 60, maxSeconds: 0 } ) ).toThrow( /maxSeconds/ )
    expect( () => resolveIdleRest( { afterSeconds: 60, maxSeconds: 600 } ) ).not.toThrow()
  })

  it('the stem refuses it before a mind is assembled', async () => {
    await expect( new WillStem().createWill( { id: 'idle-bad', idleRest: { afterSeconds: 0 } } as WillConfig ) ).rejects.toThrow( /idleRest\.afterSeconds/ )
  })

  it('is off when absent, and no rest outlasts a night', () => {
    expect( idleRestParams( undefined ).afterSeconds ).toBe( 0 )
    expect( idleRestParams( { afterSeconds: 60, maxSeconds: 10 * 3600 } ).maxSeconds ).toBe( MAX_REST_SECONDS )
    expect( idleRestParams( { afterSeconds: 60 } ).maxSeconds ).toBe( MAX_REST_SECONDS )
  })

  it('a simulated body whose sleep drive has a goal sleeps instead', () => {
    const state = {
      tick: 10,
      metrics: new Map( [ [ IDLE_SECONDS, 59 ] ] ),
      entities: new Map<string, unknown>( [
        [ 'engine-config-idle-rest', { id: 'engine-config-idle-rest', type: 'engine.config', metadata: { params: { afterSeconds: 60, maxSeconds: 900 } } } ],
        [ 'engine-config-energy',    { id: 'engine-config-energy', type: 'engine.config', metadata: { params: { simulated: 1 } } } ],
        [ 'goal-sleep', { id: 'goal-sleep', type: 'goal', metadata: { status: 'active', tags: [ 'survival', 'sleep', DRIVE_GOAL_TAG ] } } ],
      ] ),
    } as unknown as ReadonlySimulationState
    expect( new Map( idleRestStep( state, 1, undefined )!.metrics ) ).toEqual( new Map( [
      [ IDLE_SECONDS, 0 ], [ IDLE_RESTING, 1 ], [ 'state.sleeping', 1 ], [ 'state.rest_remaining', 900 ] ] ) )
  })
})

describe('a whole mind with idle rest', () => {
  it('stands down with nothing owed, makes no call while it rests, and an obligation wakes it at the next tick', async () => {
    const w = wholeMind('idle-rest', () => ( {} ), [], { executiveInterval: 15, idleRest: { afterSeconds: 120 } } )
    let t = 0
    while( metric( w, IDLE_RESTING ) === 0 && t < 900 ){ await live( w, 1 ); t++ }
    expect( metric( w, IDLE_RESTING ) ).toBe( 1 )
    expect( metric( w, 'state.resting' ) ).toBe( 1 )
    expect( section( w.executive(), 'Nothing Is Owed' ) ).toMatch( /I may rest a while.*After 2 quiet minutes I rest of myself/s )

    const before = w.seen.length
    await live( w, 600 )
    expect( w.seen.length ).toBe( before )                      // ten minutes, no call

    handoff( w )
    await live( w, 1 )
    expect( w.seen.length ).toBeGreaterThan( before )           // woken at the next tick
    await live( w, 1 )
    expect( metric( w, IDLE_RESTING ) ).toBe( 0 )
    expect( metric( w, 'state.resting' ) ).toBe( 0 )

    // The first cycle after says how long it rested and why; it is said once.
    await live( w, 30 )
    const back = w.seen.filter( p => p.includes('## Back From Rest') )
    expect( back ).toHaveLength( 1 )
    expect( back[0] ).toMatch( /I rested for 1\d minutes, with nothing asked of me\. An obligation woke me\./ )
    expect( w.simulation.stateManager.snapshot().entities.has( IDLE_WOKE ) ).toBe( false )
  }, 120_000 )

  it('a goal of its host\'s keeps it from idling, and a goal added ends an idle rest', async () => {
    const goal = { id: 'goal-host', type: 'goal', metadata: { status: 'active', description: 'File the quarterly report', priority: 0.6, progress: 0, tags: [ 'host' ] } }
    const busy = wholeMind('idle-busy', () => ( {} ), [ goal as never ], { executiveInterval: 15, idleRest: { afterSeconds: 60 } } )
    const active = () => busy.simulation.stateManager.snapshot().entities.get('goal-host')?.metadata?.['status'] === 'active'
    for( let s = 0; s < 200; s++ ){
      await live( busy, 1 )
      expect( metric( busy, IDLE_SECONDS ) ).toBe( 0 )
    }
    expect( active() ).toBe( true )                             // it was the goal that kept it awake
    expect( metric( busy, IDLE_RESTING ) ).toBe( 0 )

    const w = wholeMind('idle-goal', () => ( {} ), [], { executiveInterval: 15, idleRest: { afterSeconds: 60 } } )
    let t = 0
    while( metric( w, IDLE_RESTING ) === 0 && t < 900 ){ await live( w, 1 ); t++ }
    expect( metric( w, IDLE_RESTING ) ).toBe( 1 )
    const before = w.seen.length
    w.simulation.stateManager.setEntity( goal as never )
    await live( w, 2 )
    expect( metric( w, IDLE_RESTING ) ).toBe( 0 )
    expect( w.seen.length ).toBeGreaterThan( before )
  }, 120_000 )

  it('off, nothing of it is counted or said', async () => {
    const w = wholeMind('idle-off', () => ( {} ), [], { executiveInterval: 15 } )
    await live( w, 300 )
    expect( metric( w, IDLE_SECONDS ) ).toBe( 0 )
    expect( metric( w, IDLE_RESTING ) ).toBe( 0 )
    expect( w.seen.some( p => p.includes('## Nothing Is Owed') ) ).toBe( false )
  }, 120_000 )
})
