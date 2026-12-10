// ─────────────────────────────────────────────────────────────
// tests/unit/llm.request-fields.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * A model changes what it accepts, and no call may fail quietly because of it.
 *
 * Claude Sonnet 5.5 replaced 4.5 and refuses two things 4.5 took. It takes no
 * sampling temperature, which the deliberate path's propose pass sends: refused
 * on every try, and the refusal was swallowed, so a Will stopped deliberating
 * and nothing said so. And it thinks before it answers unless told not to, in
 * words no other model accepts, so the host's fields follow the model and not
 * the Will.
 *
 * The stand-in below is a real server that refuses what that model refuses.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { LLMDirector, type LLMCallMeta, type RequestFieldsTable } from '#llm/index'
import { TableRouter, type RoutingRule } from '#llm/routing'
import { assembleMind, type WillConfig } from '#stem/mind'
import { setLogger, resetLogger } from '#core/logger'
import { setCompletionRecorder, clearCompletionRecorder, type LLMCompletionRecord } from '#core/completion.recorder'
import { proposeCandidates } from '#faculties/executive.engine/deliberate.reasoning'

// ── The stand-in ──────────────────────────────────────────────

type Body = Record<string, unknown> & { model: string; temperature?: number; thinking?: { type: string } }

const NEW   = 'claude-sonnet-5-5'
const OLD   = 'claude-haiku-4-5'
const NO_UP_FRONT = { thinking: { type: 'between_tools' } }

let server: Server
let base = ''
let seen: Body[] = []
let refuseAll: string | null = null
let warned: string[] = []

const CANDIDATES = '{"candidates":[{"approach":"ask","description":"d","upside":"u","risk":"r"}]}'

/** What each model refuses, in its provider's shape of words. */
function refusal( body: Body ): string | null {
  if( refuseAll ) return refuseAll
  const isNew = body.model.startsWith( NEW )
  if( isNew && body.temperature !== undefined ) return '`temperature` may only be set to 1 on this model.'
  if( !isNew && body.thinking?.type === 'between_tools' ) return '"thinking.type.between_tools" is not supported for this model.'
  return null
}

beforeAll( async () => {
  server = createServer( ( req, res ) => {
    let raw = ''
    req.on('data', c => { raw += c } )
    req.on('end', () => {
      const body = JSON.parse( raw ) as Body
      seen.push( body )
      const no = refusal( body )
      if( no ){
        res.writeHead( 400, { 'content-type': 'application/json' } )
        return res.end( JSON.stringify( { type: 'error', error: { type: 'invalid_request_error', message: no } } ) )
      }
      if( req.url!.endsWith('/chat/completions') ){
        res.writeHead( 200, { 'content-type': 'application/json' } )
        return res.end( JSON.stringify( { choices: [ { message: { content: CANDIDATES }, finish_reason: 'stop' } ], usage: { prompt_tokens: 1, completion_tokens: 1 } } ) )
      }
      const send = ( o: unknown ) => res.write(`data: ${ JSON.stringify( o ) }\n\n`)
      res.writeHead( 200, { 'content-type': 'text/event-stream' } )
      send( { type: 'message_start', message: { usage: { input_tokens: 1 } } } )
      // A model that thinks sends its thinking first, in a block with no text.
      send( { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hm' } } )
      send( { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: CANDIDATES } } )
      send( { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } } )
      res.end()
    } )
  } )
  await new Promise<void>( r => server.listen( 0, '127.0.0.1', r ) )
  base = `http://127.0.0.1:${ ( server.address() as AddressInfo ).port }/v1`
} )
afterAll( () => new Promise<void>( r => { server.close( () => r() ) } ) )

const pinned = process.env.WILL_LLM_MODEL
beforeEach( () => {
  seen = []; warned = []; refuseAll = null
  delete process.env.WILL_LLM_MODEL
  setLogger( { debug(){}, info(){}, error(){}, warn: ( ...a: unknown[] ) => { warned.push( a.join(' ') ) } } as never )
} )
afterEach( () => {
  resetLogger()
  if( pinned !== undefined ) process.env.WILL_LLM_MODEL = pinned
} )

const META: LLMCallMeta = { category: 'executive', attribute: 'master', process: 'decision', function: '-' }

function director( over: { model?: string; provider?: string; rules?: RoutingRule[]; requestFields?: Record<string, RequestFieldsTable> } = {} ){
  return new LLMDirector( {
    willId: 'w-fields', model: over.model ?? NEW, maxOutputTokens: 64, apiKey: 'k', baseUrl: base,
    provider: over.provider ?? 'anthropic', sessionLogger: null,
    ...( over.rules ? { router: new TableRouter( over.rules ) } : {} ),
    ...( over.requestFields ? { requestFields: over.requestFields } : {} ),
  } )
}

// ── A model that takes no temperature ─────────────────────────

describe('a model that refuses a sampling temperature', () => {
  it('is called again without it, and answers', async () => {
    const r = await director().call('s', 'u', 1, 0.8, META )
    expect( r.text ).toBe( CANDIDATES )
    expect( seen.map( b => b.temperature ) ).toEqual( [ 0.8, undefined ] )
  } )

  it('is not asked twice: later calls never send one', async () => {
    const d = director()
    await d.call('s', 'u', 1, 0.8, META )
    await d.call('s', 'u', 2, 0.8, META )
    expect( seen ).toHaveLength( 3 )
    expect( seen[ 2 ]!.temperature ).toBeUndefined()
    expect( warned.filter( w => w.includes('no sampling temperature') ) ).toHaveLength( 1 )
  } )

  it('gives a streamed reader each word once', async () => {
    const chunks: string[] = []
    await director().callStream('s', 'u', 1, c => chunks.push( c ), 0.8, META )
    expect( chunks ).toEqual( [ CANDIDATES ] )
  } )

  it('costs another model nothing: one that takes a temperature keeps it', async () => {
    const d = director( { rules: [ { category: 'summarizer', route: { model: OLD } } ] } )
    await d.call('s', 'u', 1, 0.8, META )
    await d.call('s', 'u', 2, 0.8, { category: 'summarizer', attribute: 'memory', process: 'cog', function: 'consolidation' } )
    expect( seen[ 2 ] ).toMatchObject( { model: OLD, temperature: 0.8 } )
  } )

  it('is the only refusal forgiven: any other 400 fails, after one try', async () => {
    refuseAll = 'prompt is too long'
    await expect( director().call('s', 'u', 1, 0.8, META ) ).rejects.toThrow('prompt is too long')
    expect( seen ).toHaveLength( 1 )
  } )

  it('leaves the propose pass its options', async () => {
    const out = await proposeCandidates( { director: director(), systemPrompt: 's', ideationUserMessage: 'u', tick: 1, proposeTemperature: 0.9 } )
    expect( out ).toHaveLength( 1 )
  } )
} )

it('a propose pass that fails says so', async () => {
  refuseAll = 'prompt is too long'
  const out = await proposeCandidates( { director: director(), systemPrompt: 's', ideationUserMessage: 'u', tick: 1, proposeTemperature: 0.9 } )
  expect( out ).toBeUndefined()
  expect( warned.join('\n') ).toMatch( /propose pass failed.*prompt is too long/ )
} )

// ── What a host adds for a model ──────────────────────────────

describe('the host\'s fields for a model', () => {
  const requestFields = { anthropic: { [ NEW ]: NO_UP_FRONT } }

  it('are sent with that model\'s calls, beside the engine\'s own', async () => {
    await director( { requestFields } ).call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ] ).toMatchObject( { ...NO_UP_FRONT, model: NEW, max_tokens: 64, stream: true } )
  } )

  it('stay off another model, whichever way the call got there', async () => {
    // By a route, and by an operator's pin making it the default.
    const routed = director( { requestFields, rules: [ { attribute: 'master', route: { model: OLD } } ] } )
    await routed.call('s', 'u', 1, undefined, META )
    await director( { requestFields, model: OLD } ).call('s', 'u', 1, undefined, META )
    expect( seen.map( b => b.thinking ) ).toEqual( [ undefined, undefined ] )
  } )

  it('follow a route to the model, and match its dated name', async () => {
    const d = director( { model: OLD, requestFields, rules: [ { attribute: 'master', route: { model: `${ NEW }-20260928` } } ] } )
    await d.call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ]!.thinking ).toEqual( NO_UP_FRONT.thinking )
  } )

  it('are a provider\'s own: the same model at another provider gets none', async () => {
    await director( { requestFields, provider: 'glm' } ).call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ]!.thinking ).toBeUndefined()
  } )

  it('are sent on the OpenAI wire too', async () => {
    await director( { provider: 'deepseek', model: 'ds', requestFields: { deepseek: { ds: { reasoning_effort: 'none' } } } } ).call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ] ).toMatchObject( { reasoning_effort: 'none', max_completion_tokens: 64 } )
  } )

  it('are on the record of what was asked', async () => {
    const records: LLMCompletionRecord[] = []
    setCompletionRecorder('w-fields', { recordCompletion: r => { records.push( r ) } } )
    try { await director( { requestFields } ).call('s', 'u', 1, undefined, META ) }
    finally { clearCompletionRecorder('w-fields') }
    expect( records[ 0 ]!.requestFields ).toEqual( NO_UP_FRONT )
  } )

  it('cannot replace what the engine writes', () => {
    for( const key of [ 'model', 'messages', 'system', 'max_tokens', 'temperature' ] )
      expect( () => director( { requestFields: { anthropic: { [ NEW ]: { [ key ]: 'x' } } } } ), key ).toThrow(`.${ key } is written by the engine`)
  } )
} )

// ── From the host's configuration to the wire ─────────────────

describe('a Will\'s configuration', () => {
  const config = ( fields: Record<string, unknown> ): WillConfig => ( {
    id: 'w-config', name: 'Fields', identity: { prompt: 'p', values: [], style: 's' }, initialGoals: [],
    llm: { provider: 'anthropic', apiKey: 'k', baseUrl: base, model: NEW,
           providers: { anthropic: { apiKey: 'k', requestFields: { [ NEW ]: fields } } } },
  } as unknown as WillConfig )

  it('carries the fields to the request', async () => {
    const { cognition } = assembleMind('w-config', config( NO_UP_FRONT ) )
    const engine = cognition.executiveEngine as unknown as { _buildDirector( m: string ): LLMDirector }
    await engine._buildDirector( NEW ).call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ]!.thinking ).toEqual( NO_UP_FRONT.thinking )
  } )

  it('is refused at once when it names a field of the engine\'s', () => {
    expect( () => assembleMind('w-config', config( { max_tokens: 1 } ) ) ).toThrow('written by the engine')
  } )
} )
