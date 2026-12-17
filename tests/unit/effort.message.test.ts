// ─────────────────────────────────────────────────────────────
// tests/unit/effort.message.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * The rating reads the message (cloud model-gateway §7.6).
 *
 * The effort gate rated a call from the mind's state alone and never read what
 * it heard. On one host's record every conversation turn that crossed 0.5 was
 * small talk ("Hi" rated highest), while a 58 KB document and a 300-word
 * briefing with two questions stayed fast. And reaching out counted someone as
 * waiting on every call, though nobody was.
 *
 * Now a sixth term reads how much the message awaiting a reply asks — its
 * words, the files handed over with it, its questions — by shape alone, in any
 * script. A term whose signal is unknown is left out and the rest are weighed
 * as a whole: a call with no message waiting scores as it always did, and a
 * conversation that has not answered once is not "unsure", it has not decided.
 *
 * The fixture is a host's real turns, reworded where they named a person or a
 * private matter. Each keeps its shape: its words, its questions, its files.
 * A document's words are stand-ins of the same count.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { selectProcess, messageLoad, type EffortSignals } from '#faculties/executive.engine/effort.gate'
import { ExecutiveFacet } from '#faculties/executive.engine/facet'
import { AuditionEngine } from '#senses/audition.engine/engine'
import { createTestBus } from '#cognition/bus'
import { LLMDirector } from '#llm/index'
import { setLogger, resetLogger } from '#core/logger'
import type { ReadonlySimulationState } from '#core/types'
import type { SharedFile, TextMessage } from '#senses/index'

const realFetch = globalThis.fetch
afterEach( () => { globalThis.fetch = realFetch; resetLogger() } )

// ── The fixture ───────────────────────────────────────────────

/** A document of `n` words — the record's file, its words replaced by stand-ins. */
const doc = ( n: number ) => Array.from( { length: n }, ( _, i ) => `w${ i }` ).join(' ')

const BRIEFING = [
  'The most active part of the project right now is the engine, and here is what I have in front of me that I need to figure out.',
  'The outreach answer corrected something I had assumed about how a message is delivered, and it changes the order of the next three pieces of work.',
  'The first piece is the store, which has to keep every record whole across a restart, and which the replay tests now cover from end to end.',
  'The second is the routing table, which reads a demand the engine has never computed from what it heard, only from its own state.',
  'The third is the hosting side, where a cell runs one process, and where the gateway meters what each call costs against a daily budget.',
  'Each of these touches the others, so the order matters more than the size of any one of them, and I would rather settle it before the week starts.',
  'I have notes on each, and the tests for the first are written, but the second has no measurement yet and the third waits on the second.',
  'There is also the documentation, which leads the work and has to follow it in the same change, so every piece carries its page with it.',
  'Then there is the question of the release, which I would like to make once the three pieces land, not before, and not piece by piece.',
  'So I am asking for your read on the order, and on the one thing I am least sure of, which is whether the routing table should wait for a measurement.',
  'Which of the three would you take first, and what would make you change your mind about the routing table?',
].join(' ')

type Turn = { text: string; files?: string[] }

/** Greetings, acknowledgements, a pleasantry asked as a question, a longer goodnight. */
const LIGHT: Turn[] = [
  { text: 'Hi Mira' },
  { text: 'Okay' },
  { text: 'Alright. Thanks' },
  { text: 'Good evening Mira' },
  { text: 'How are you doing?' },
  { text: 'Hope you\'re doing great?' },
  { text: 'Nothing. I\'m planning to go get some sleep now. You should too' },
]

/** A shared document, a briefing, a challenge with a quote, asks with two questions. */
const HARD: Turn[] = [
  { text: 'Check this out', files: [ doc( 1_040 ) ] },
  { text: '',               files: [ doc( 3_400 ) ] },
  { text: BRIEFING },
  { text: 'You posted this in the general channel: `I want to unban a member, but I need your approval before I can do this. May I go ahead?`. What was it all about?' },
  { text: 'Unban request? What would you want to unban and who?' },
  { text: '发布还按计划吗？谁来检查？' },
]

/** Between the two: one real question, or a longer remark. */
const BETWEEN: Turn[] = [
  { text: 'Have you sent your draft?' },
  { text: 'Debugging the latest update on the bot' },
  { text: 'Was this message really meant for me, or did you mix me up with someone else?' },
]

const load = ( t: Turn ) => messageLoad( t.text, t.files )

describe('messageLoad — how much a message asks, by its shape', () => {
  it('every hard turn asks more than every light turn', () => {
    const lightest = Math.min( ...HARD.map( load ) )
    const heaviest = Math.max( ...LIGHT.map( load ) )
    expect( lightest, `hard ${ HARD.map( load ).map( x => x.toFixed( 3 ) ) } vs light ${ LIGHT.map( load ).map( x => x.toFixed( 3 ) ) }` )
      .toBeGreaterThan( heaviest )
  } )

  it('the turns between sit between', () => {
    for( const t of BETWEEN ){
      expect( load( t ) ).toBeGreaterThan( Math.min( ...LIGHT.map( load ) ) )
      expect( load( t ) ).toBeLessThan( Math.max( ...HARD.map( load ) ) )
    }
  } )

  it('a greeting asks nothing; the first two words are free', () => {
    expect( messageLoad('Hi Mira') ).toBe( 0 )
    expect( messageLoad('') ).toBe( 0 )
  } )

  it('a file handed over is read with the words — the message alone would be light', () => {
    expect( messageLoad('Check this out') ).toBeLessThan( 0.05 )
    expect( messageLoad('Check this out', [ doc( 1_040 ) ] ) ).toBeGreaterThan( 0.55 )
  } )

  it('stays in [0,1] however long, and two questions fill the question part', () => {
    expect( messageLoad( doc( 100_000 ) + ' ? ? ? ?') ).toBeLessThanOrEqual( 1 )
    expect( messageLoad('a b ? ?') - messageLoad('a b ?') ).toBeCloseTo( 0.2 )
    expect( messageLoad('a b ? ? ?') ).toBe( messageLoad('a b ? ?') )
  } )

  it('a Han character is a word by itself; a fullwidth or Arabic question mark is a question', () => {
    expect( messageLoad('谁来检查') ).toBe( messageLoad('who will check it') )
    expect( messageLoad('谁来检查') ).toBeGreaterThan( 0 )
    expect( messageLoad('谁来？') ).toBe( messageLoad('who comes?') )
    expect( messageLoad('من؟') ).toBe( messageLoad('who?') )
  } )

  it('is pure — the same message, the same load (R2)', () => {
    for( const t of [ ...LIGHT, ...HARD ] ) expect( load( t ) ).toBe( load( t ) )
  } )
} )

// ── The gate ──────────────────────────────────────────────────

/** The gate as it was before the sixth term — every term known, summed. */
function before( s: Required<Omit<EffortSignals, 'message'>> ): number {
  const c = ( x: number ) => Math.max( 0, Math.min( 1, x ) )
  return 0.30 * c( s.epistemicUncertainty ) + 0.25 * ( 1 - c( s.priorConfidence ) ) + 0.20 * c( s.novelty ) +
         0.15 * ( s.hasPendingMessage ? 1 : 0 ) + 0.10 * c( s.stressLoad / 100 )
}

const calm = { epistemicUncertainty: 0.1, priorConfidence: 0.9, novelty: 0, stressLoad: 0, hasPendingMessage: false }

describe('selectProcess — the sixth term, and unknown terms left out', () => {
  it('a call with no message scores exactly as before (vectors from the gate\'s own tests)', () => {
    for( const s of [
      calm,
      { ...calm, epistemicUncertainty: 0.9, priorConfidence: 0.2, hasPendingMessage: true },
      { ...calm, epistemicUncertainty: 0.9, priorConfidence: 0.2 },
      { epistemicUncertainty: 1, priorConfidence: 0, novelty: 1, stressLoad: 100, hasPendingMessage: true },
      { ...calm, novelty: 1 },
      { ...calm, epistemicUncertainty: 1, novelty: 1, priorConfidence: 0.3 },
      { ...calm, epistemicUncertainty: 0.7, priorConfidence: 0.4 },
    ] ) expect( selectProcess( s ).effortScore ).toBe( before( s ) )
  } )

  it('with every other signal equal, a hard turn rates above a greeting', () => {
    const waiting = { ...calm, hasPendingMessage: true }
    for( const hard of HARD )
      expect( selectProcess( { ...waiting, message: load( hard ) } ).effortScore )
        .toBeGreaterThan( selectProcess( { ...waiting, message: messageLoad('Hi Mira') } ).effortScore )
  } )

  it('a facet that has not answered leaves its confidence out — it is not unsure', () => {
    const fresh = selectProcess( { epistemicUncertainty: 0.5, novelty: 0.5, stressLoad: 50, hasPendingMessage: true } )
    expect( fresh.terms ).not.toHaveProperty('low_confidence')
    expect( fresh.effortScore ).toBeCloseTo( ( 0.30 * 0.5 + 0.20 * 0.5 + 0.15 + 0.10 * 0.5 ) / 0.75, 12 )
  } )

  it('weighs the known terms as a whole: the score stays in [0,1] with all six at full', () => {
    const s = selectProcess( { epistemicUncertainty: 1, priorConfidence: 0, novelty: 1, stressLoad: 100, hasPendingMessage: true, message: 1 } )
    expect( s.effortScore ).toBeCloseTo( 1, 12 )
  } )

  it('the terms are the score\'s shares — they add up to it', () => {
    for( const s of [ calm, { ...calm, message: 0.7, hasPendingMessage: true }, { epistemicUncertainty: 0.4, novelty: 0.1, stressLoad: 20, hasPendingMessage: true, message: 0.3 } ] ){
      const r = selectProcess( s )
      expect( Object.values( r.terms ).reduce( ( a, b ) => a + b, 0 ) ).toBeCloseTo( r.effortScore, 12 )
    }
  } )
} )

// ── The facet ─────────────────────────────────────────────────

const sse = ( text: string ) => ( { ok: true, status: 200, statusText: 'OK',
  body: new ReadableStream<Uint8Array>( { start( c ){ c.enqueue( new TextEncoder().encode(
    'data: {"type":"message_start","message":{"usage":{"input_tokens":10}}}\n' +
    `data: {"type":"content_block_delta","delta":{"type":"text_delta","text":${ JSON.stringify( text ) }}}\n` +
    'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":40}}\n' +
    'data: [DONE]\n' ) ); c.close() } } ) } as unknown as Response )

const ANSWER = JSON.stringify( { actions: [ { type: 'reflect', reasoning: 'r', expectedOutcome: '' } ], reasoning: 'Thinking.', confidence: 0.7 } )

type Effort = { score: number; process: string; terms: Record<string, number> }
type Rec    = { type: string; effort?: Effort }

/** One facet in a quiet world; `ask` reports a focus and returns that call's rating as recorded. */
function facet(){
  setLogger( { debug(){}, info(){}, warn(){}, error(){} } as never )
  const records: Rec[] = []
  const prompts: string[] = []
  globalThis.fetch = ( async ( _u: string, init: { body: string } ) => {
    const c = JSON.parse( init.body ).messages[0].content
    prompts.push( typeof c === 'string' ? c : c.map( ( b: { text?: string } ) => b.text ?? '').join('') )
    return sse( ANSWER )
  } ) as unknown as typeof fetch
  const entities = new Map<string, unknown>()
  const state = { tick: 5, time: 5_000, metrics: new Map(), entities } as unknown as ReadonlySimulationState
  const f = new ExecutiveFacet('facet-1', createTestBus(),
    new LLMDirector( { willId: 'w', model: 'glm-5.2', maxOutputTokens: 8_096, apiKey: 'k', provider: 'glm', sessionLogger: null } as never ),
    { workingMemory: null, goalManager: null, episodicConsolidator: null, semanticIntegrator: null } as never, { summarizer: null } as never, 'w')
  f.setStateRef( state )
  f.attachSessionLogger( { write: ( r: Rec ) => records.push( r ) } as never )
  const calls = () => records.filter( r => r.type === 'executive.facet.call')
  const ask = async ( focus: Record<string, unknown> ): Promise<Effort> => {
    const n = calls().length
    await f.report( { type: 'language_percept', payload: {}, focus: { title: 'T', content: 'c', ...focus } } as never )
    for( let k = 0; k < 200 && calls().length <= n; k++ ) await new Promise( r => setTimeout( r, 5 ) )
    await new Promise( r => setTimeout( r, 20 ) )
    return calls()[ n ]!.effort!
  }
  return { ask, prompts, entities, destroy: () => f.destroy?.() }
}

const waitingOn = ( t: Turn ) => ( { recallQuery: t.text, awaiting: { text: t.text, files: t.files ?? [] } } )

describe('the facet reads the message it is waiting on', () => {
  it('a hard turn carries the higher demand; a greeting that opens a conversation stays fast where the hard turn deliberates', async () => {
    const a = facet()
    const greeting = await a.ask( waitingOn( { text: 'Hi Mira' } ) )
    a.destroy()
    const b = facet()
    const hard = await b.ask( waitingOn( { text: BRIEFING } ) )
    b.destroy()
    expect( hard.score ).toBeGreaterThan( greeting.score )
    expect( greeting.process ).toBe('fast')
    expect( hard.process ).toBe('deliberate')
    expect( hard.terms['message'] ).toBeGreaterThan( 0 )
  } )

  it('a call with nothing awaiting a reply counts no one waiting, though it has a recall query (reaching out)', async () => {
    const a = facet()
    const e = await a.ask( { function: 'outreach', recallQuery: 'the review is still unanswered' } )
    a.destroy()
    expect( e.terms['pending_reply'] ).toBe( 0 )
    expect( e.terms ).not.toHaveProperty('message')
  } )

  it('its first call leaves its confidence out; once it has answered, the term is back', async () => {
    const a = facet()
    const first  = await a.ask( waitingOn( { text: 'Hi Mira' } ) )
    const second = await a.ask( waitingOn( { text: 'Hi Mira' } ) )
    a.destroy()
    expect( first.terms ).not.toHaveProperty('low_confidence')
    expect( second.terms['low_confidence'] ).toBeGreaterThan( 0 )
  } )

  it('the record carries the terms and they add up to the score; the prompt and the state hold none of them', async () => {
    const a = facet()
    const e = await a.ask( waitingOn( HARD[0]! ) )
    a.destroy()
    expect( Object.keys( e.terms ).sort() ).toEqual( [ 'load', 'message', 'novelty', 'pending_reply', 'uncertainty' ] )
    expect( Object.values( e.terms ).reduce( ( x, y ) => x + y, 0 ) ).toBeCloseTo( e.score, 12 )
    expect( a.prompts.length ).toBeGreaterThan( 0 )
    for( const p of a.prompts ) expect( p ).not.toMatch( /pending_reply|low_confidence|effortScore|w1039/ )
    expect( a.entities.size ).toBe( 0 )
  } )
} )

// ── What the ear says is waiting ──────────────────────────────

function ear(){
  const focuses: Array<{ title?: string; awaiting?: { text: string; files: string[] } }> = []
  const reports: Array<{ title?: string; awaiting?: unknown }> = []
  let sub: (( d: unknown ) => void) | null = null
  const live = {
    facetId: 'f1',
    report( r: { focus?: { title?: string; awaiting?: unknown } } ){
      if( r.focus ) reports.push( { title: r.focus.title, awaiting: r.focus.awaiting } )
      sub?.( { decision: { reply: 'Got it.', replyBubbles: [ 'Got it.' ], targetEntityId: 'ke:ada', requiresMasterAttention: false }, reasoning: '', confidence: 0.9 } )
    },
    subscribe( fn: ( d: unknown ) => void ){ sub = fn; return () => { sub = null } },
    setFocus( f: { title?: string; awaiting?: { text: string; files: string[] } } ){ focuses.push( f ) },
    setStateRef(){}, onChunk(){}, onReaped(){}, destroy(){},
  }
  const engine = new AuditionEngine()
  engine.attachBus( createTestBus() )
  engine.attachExecutiveEngine( { facetFor: () => undefined, spawnFacet: () => ( { attention: 'available' as const, handle: live } ) } as never )
  engine.attachPerceptTrace( () => {}, () => 9 )
  const say = ( content: string, attachments?: SharedFile[] ) =>
    engine.sense( { kind: 'text', entityId: 'ke:ada', threadId: 't1', content, speakerName: 'Ada', provenance: 'exafferent', attachments } as TextMessage )
  return { engine, say, focuses, reports }
}

describe('the ear says who is waiting, and on what', () => {
  it('a conversation turn is awaited — its words and every file it handed over, read whole', async () => {
    const h = ear()
    await h.say('two files', [ { name: 'a.md', text: 'alpha one' }, { name: 'b.md', text: 'beta two' }, { name: 'c.bin', unread: 'not text' } ] )
    const focus = h.focuses.at( -1 )!
    expect( focus.awaiting!.files ).toEqual( [ 'alpha one', 'beta two' ] )
    expect( focus.awaiting!.text.startsWith('two files') ).toBe( true )
  } )

  it('reaching out is awaited by no one', async () => {
    const h = ear()
    void h.engine.authorOutreach('ke:ada', 'Ada', 'the review is still unanswered')
    await new Promise( r => setTimeout( r, 0 ) )
    expect( h.reports.at( -1 )!.title ).toBe('Reaching out')
    expect( h.reports.at( -1 )!.awaiting ).toBeUndefined()
  } )
} )
