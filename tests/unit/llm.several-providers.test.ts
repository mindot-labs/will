// ─────────────────────────────────────────────────────────────
// tests/unit/llm.several-providers.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * One mind over several providers.
 *
 * Every routing test used to run on the mock model, so none had sent a call
 * over a second wire. Run for real, a host's own provider could not be reached,
 * cached input was billed as new, a ceiling went out under a name its provider
 * does not read, a reply came whole on every wire but one, and a provider that
 * was busy or down took the person's reply with it.
 *
 * The stand-in is a real server. Each provider is a path on it (`/cheap/v1`),
 * and a test says what that provider does next.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { LLMDirector, type LLMCallMeta, type LLMDirectorConfig } from '#llm/index'
import { TableRouter, type ModelRouter, type RoutingRule } from '#llm/routing'
import { assembleMind, type WillConfig } from '#stem/mind'
import { OpenAICompatibleEmbedder } from '#memory/vector.embedder'
import { TokenTracker, type TokenLedgerRecord } from '#cognition/utilities/token.tracker'
import { DefaultStateManager } from '#core/state.manager'
import { setLogger, resetLogger } from '#core/logger'
import { setCompletionRecorder, clearCompletionRecorder, setCompletionSource, clearCompletionSource, type LLMCompletionRecord } from '#core/completion.recorder'

// ── The stand-in ──────────────────────────────────────────────

interface Seen { at: string; path: string; body: Record<string, unknown>; key: string }
type Answer = ( res: ServerResponse, body: Record<string, unknown> ) => void

let server: Server
let root = ''
let seen: Seen[] = []
let next: Record<string, Answer[]> = {}
let warned: string[] = []

const base = ( at: string ) => `${ root }/${ at }/v1`

const sse = ( events: unknown[], end = true ): Answer => res => {
  res.writeHead( 200, { 'content-type': 'text/event-stream' } )
  for( const e of events ) res.write(`data: ${ JSON.stringify( e ) }\n\n`)
  if( end ) res.end('data: [DONE]\n\n')
}
const json = ( o: unknown ): Answer => res => { res.writeHead( 200, { 'content-type': 'application/json' } ); res.end( JSON.stringify( o ) ) }
const fail = ( status: number, message = 'no' ): Answer => res => { res.writeHead( status ); res.end( JSON.stringify( { error: { message } } ) ) }

const USAGE = { prompt_tokens: 1000, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 900 } }
const says  = ( ...words: string[] ): Answer => sse( [
  { type: 'message_start', message: { usage: { input_tokens: 5 } } },
  ...words.map( text => ( { type: 'content_block_delta', delta: { type: 'text_delta', text } } ) ),
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } },
] )

/** What a provider does when no test said otherwise: answer, in its wire. */
const usual: Answer = ( res, body ) => {
  if( !Array.isArray( body.messages ) ) return json( { candidates: [ { content: { parts: [ { text: 'hi there' } ] } } ], usageMetadata: {} } )( res, body )
  if( 'max_tokens' in body && 'system' in body ) return says('hi ', 'there')( res, body )
  if( !body.stream ) return json( { choices: [ { message: { content: 'hi there' }, finish_reason: 'stop' } ], usage: USAGE } )( res, body )
  return sse( [
    { choices: [ { delta: { role: 'assistant', content: '' } } ] },
    { choices: [ { delta: { reasoning_content: 'hm' } } ] },
    { choices: [ { delta: { content: 'hi ' } } ], usage: null },
    { choices: [ { delta: { content: 'there' }, finish_reason: 'stop' } ] },
    { choices: [], usage: USAGE },
  ] )( res, body )
}

beforeAll( async () => {
  server = createServer( ( req, res ) => {
    let raw = ''
    req.on('data', c => { raw += c } )
    req.on('end', () => {
      const at   = req.url!.split('/')[ 1 ]!
      const body = JSON.parse( raw ) as Record<string, unknown>
      const h    = req.headers
      seen.push( { at, path: req.url!, body, key: String( h[ 'x-api-key' ] ?? h[ 'x-goog-api-key' ] ?? h.authorization ?? '') } )
      ;( next[ at ]?.shift() ?? usual )( res, body )
    } )
  } )
  await new Promise<void>( r => server.listen( 0, '127.0.0.1', r ) )
  root = `http://127.0.0.1:${ ( server.address() as AddressInfo ).port }`
} )
afterAll( () => new Promise<void>( r => { server.closeAllConnections(); server.close( () => r() ) } ) )

const ENV = [ 'WILL_LLM_MODEL', 'WILL_LLM_PROVIDER', 'WILL_LLM_API_KEY', 'WILL_LLM_BASE_URL', 'WILL_LLM_RETRY_BASE_MS', 'WILL_LLM_MAX_RETRIES' ]
const saved: Record<string, string | undefined> = {}
beforeEach( () => {
  for( const k of ENV ){ saved[ k ] = process.env[ k ]; delete process.env[ k ] }
  process.env.WILL_LLM_RETRY_BASE_MS = '1'
  seen = []; next = {}; warned = []
  setLogger( { debug(){}, info(){}, error(){}, warn: ( ...a: unknown[] ) => { warned.push( a.join(' ') ) } } as never )
} )
afterEach( () => {
  resetLogger()
  for( const k of ENV ) saved[ k ] === undefined ? delete process.env[ k ] : process.env[ k ] = saved[ k ]
} )

const META: LLMCallMeta = { category: 'executive', attribute: 'facet', process: 'decision', function: 'conversation' }
const TO_CHEAP: RoutingRule[] = [ { attribute: 'facet', route: { provider: 'cheap', model: 'c-1' } } ]

/** Home is Claude; `cheap` is a provider of the host's own, on the OpenAI wire. */
function director( over: Partial<LLMDirectorConfig> & { rules?: RoutingRule[] } = {} ){
  const { rules, ...rest } = over
  return new LLMDirector( {
    willId: 'w-prov', provider: 'anthropic', model: 'home-1', apiKey: 'home-key', baseUrl: base('home'),
    maxOutputTokens: 64, sessionLogger: null,
    credentials: { cheap: { apiKey: 'cheap-key', baseUrl: base('cheap'), wire: 'openai' } },
    ...( rules ? { router: new TableRouter( rules ) } : {} ),
    ...rest,
  } )
}

async function streamed( d: LLMDirector, meta = META ){
  const chunks: string[] = []
  const result = await d.callStream('s', 'u', 1, c => chunks.push( c ), undefined, meta )
  return { chunks, result }
}
const places = () => seen.map( s => s.at )

// ── From the host's configuration to the wire ─────────────────

describe('a Will\'s configuration', () => {
  const config = ( llm: Record<string, unknown> ): WillConfig => ( {
    id: 'w-prov', name: 'P', identity: { prompt: 'p', values: [], style: 's' }, initialGoals: [], llm,
  } as unknown as WillConfig )
  const build = ( llm: Record<string, unknown>, model: string ) => {
    const mind = assembleMind('w-prov', config( llm ) )
    return { ...mind, director: ( mind.cognition.executiveEngine as unknown as { _buildDirector( m: string ): LLMDirector } )._buildDirector( model ) }
  }
  const cheap = { apiKey: 'cheap-key', baseUrl: base, wire: 'openai' as const }

  it('reaches a provider of the host\'s own, on the wire it declares', async () => {
    const { director: d } = build( {
      provider: 'anthropic', apiKey: 'home-key', baseUrl: base('home'), model: 'home-1',
      providers: { cheap: { ...cheap, baseUrl: base('cheap') } }, router: new TableRouter( TO_CHEAP ),
    }, 'home-1')
    await d.call('s', 'u', 1, undefined, META )
    expect( seen ).toHaveLength( 1 )
    expect( seen[ 0 ] ).toMatchObject( { path: '/cheap/v1/chat/completions', key: 'Bearer cheap-key' } )
  } )

  it('runs on one by default, its entry said once', async () => {
    process.env.WILL_LLM_BASE_URL = base('wrong')
    const { director: d } = build( { provider: 'cheap', model: 'c-1', providers: { cheap: { ...cheap, baseUrl: base('cheap') } } }, 'c-1')
    await d.call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ] ).toMatchObject( { path: '/cheap/v1/chat/completions', key: 'Bearer cheap-key' } )
  } )

  // ── A provider of the host's own, with no key ──────────────

  const standin = ( over: Record<string, unknown> = {} ) =>
    ( { provider: 'standin', model: 's-1', providers: { standin: { baseUrl: base('standin'), wire: 'openai', ...over } } } )
  const mocked  = ( llm: Record<string, unknown> ) =>
    ( assembleMind('w-prov', { ...config( llm ), testMode: true } as WillConfig ).cognition.executiveEngine as unknown as { _buildDirector( m: string ): LLMDirector } )._buildDirector('s-1')

  it('runs a test-mode Will on it, for the wire it declared reaches the engine', async () => {
    const d = mocked( standin() )
    expect( ( await d.call('s', 'u', 1, undefined, META ) ).text ).not.toBe('')
    expect( seen ).toHaveLength( 0 )
  } )

  it('runs a replay on it, for a replay never dials either', () => {
    setCompletionSource('w-prov', { nextCompletion: () => { throw new Error('unread') } } )
    try { expect( () => build( standin(), 's-1') ).not.toThrow() }
    finally { clearCompletionSource('w-prov') }
  } )

  it('is not routed to: the default answers, and it is said', async () => {
    const { director: d } = build( {
      provider: 'anthropic', apiKey: 'home-key', baseUrl: base('home'), model: 'home-1',
      providers: { cheap: { baseUrl: base('cheap'), wire: 'openai' } }, router: new TableRouter( TO_CHEAP ),
    }, 'home-1')
    await d.call('s', 'u', 1, undefined, META )
    expect( places() ).toEqual( [ 'home' ] )
    expect( warned.join('\n') ).toContain('no credential for routed provider "cheap"')
  } )

  it('is called without one by a live Will, for an endpoint may take none', async () => {
    const { director: d } = build( standin(), 's-1')
    await d.call('s', 'u', 1, undefined, META )
    expect( seen[ 0 ] ).toMatchObject( { path: '/standin/v1/chat/completions', key: 'Bearer' } )
  } )

  it('says its key is missing when the provider refuses the call for want of one', async () => {
    next.standin = [ fail( 401, 'no auth' ) ]
    const { director: d } = build( standin(), 's-1')
    await expect( d.call('s', 'u', 1, undefined, META ) ).rejects.toThrow('LLM provider "standin" has no API key')
  } )

  it('does not blame the key when one was sent', async () => {
    next.standin = [ fail( 401, 'bad key' ) ]
    const { director: d } = build( standin( { apiKey: 'k' } ), 's-1')
    const err = await d.call('s', 'u', 1, undefined, META ).then( () => null, ( e: Error ) => e )
    expect( err?.message ).toContain('401')
    expect( err?.message ).not.toContain('no API key')
  } )

  it('says its wire is undeclared when it is, with a key or without', () => {
    const { wire: _, ...noWire } = { baseUrl: base('standin'), wire: 'openai' }
    expect( () => mocked( { ...standin(), providers: { standin: noWire } } ) ).toThrow('LLM provider "standin" has no known wire')
    expect( () => build( { ...standin(), providers: { standin: noWire } }, 's-1') ).toThrow('has no known wire')
    expect( () => build( { ...standin(), providers: { standin: { ...noWire, apiKey: 'k' } } }, 's-1') ).toThrow('has no known wire')
  } )

  it('keeps each provider\'s price and window for one model', () => {
    const { director: d, cognition } = build( {
      provider: 'anthropic', apiKey: 'k', model: 'home-1',
      providers: {
        dear:  { ...cheap, baseUrl: base('dear'),  prices: { 'open-1': { input: 10, output: 0 } }, contextWindows: { 'open-1': 200_000 } },
        cheap: { ...cheap, baseUrl: base('cheap'), prices: { 'open-1': { input: 1,  output: 0 } }, contextWindows: { 'open-1': 32_000 } },
      },
      router: new TableRouter( [
        { attribute: 'facet', route: { provider: 'cheap', model: 'open-1' } },
        { attribute: 'guard', route: { provider: 'dear',  model: 'open-1' } },
      ] ),
    }, 'home-1')
    expect( d.callLimits( META ).contextWindow ).toBe( 32_000 )
    expect( d.callLimits( { ...META, attribute: 'guard' } ).contextWindow ).toBe( 200_000 )

    const tracker = ( cognition.executiveEngine as unknown as { _tokenTracker: TokenTracker } )._tokenTracker
    const costs: unknown[] = []
    tracker.onRecord( r => { costs.push( r.costUsd ) } )
    for( const provider of [ 'dear', 'cheap' ] )
      tracker.recordUsage( { ...META, model: 'open-1', provider, tick: 1, promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, latencyMs: 0 } )
    expect( costs ).toEqual( [ 10, 1 ] )
  } )
} )

it('a model its own provider has no price for is unpriced, not given another\'s', () => {
  const t = new TokenTracker( { prices: { m: { input: 10, output: 0 } }, providerPrices: { dear: { m: { input: 10, output: 0 } }, cheap: { other: { input: 1, output: 0 } } } } )
  const records: TokenLedgerRecord[] = []
  t.onRecord( r => { records.push( r ) } )
  // `quiet` stated no prices at all, so the host's one table still serves it.
  for( const provider of [ 'cheap', 'quiet' ] )
    t.recordUsage( { ...META, model: 'm', provider, tick: 1, promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, latencyMs: 0 } )
  expect( records.map( r => [ r.priced, r.costUsd ] ) ).toEqual( [ [ false, 0 ], [ true, 10 ] ] )
} )

// ── What each provider is sent, and sends back ────────────────

describe('the OpenAI wire', () => {
  const at = ( provider: string ) => director( { provider, model: 'm', baseUrl: base( provider ), apiKey: 'k', wire: 'openai' } )

  it.each( [
    [ 'openai', 'max_completion_tokens' ], [ 'moonshot', 'max_completion_tokens' ], [ 'cheap', 'max_completion_tokens' ],
    [ 'deepseek', 'max_tokens' ], [ 'mistral', 'max_tokens' ], [ 'ollama', 'max_tokens' ],
  ] )('%s is given its ceiling as %s, streamed or not', async ( provider, field ) => {
    await at( provider ).call('s', 'u', 1, undefined, META )
    await streamed( at( provider ) )
    for( const { body } of seen )
      expect( Object.keys( body ).filter( k => k.startsWith('max_') ) ).toEqual( [ field ] )
    expect( seen[ 1 ]!.body[ field ] ).toBe( 64 )
  } )

  it('streams a reply as it is written, without the model\'s thinking', async () => {
    const { chunks, result } = await streamed( at('openai') )
    expect( chunks ).toEqual( [ 'hi ', 'there' ] )
    expect( result ).toMatchObject( { text: 'hi there', stopReason: 'stop' } )
  } )

  it('asks for the usage of a stream, except where the provider has no such field', async () => {
    await streamed( at('openai') )
    await streamed( at('mistral') )
    expect( seen.map( s => s.body.stream_options ) ).toEqual( [ { include_usage: true }, undefined ] )
  } )

  it('counts cached input apart from new, streamed or not', async () => {
    const want = { inputTok: 100, cacheReadTok: 900, outputTok: 20 }
    expect( await at('openai').call('s', 'u', 1, undefined, META ) ).toMatchObject( want )
    expect( ( await streamed( at('openai') ) ).result ).toMatchObject( want )
  } )

  it('reads DeepSeek\'s own name for it', async () => {
    next.deepseek = [ json( { choices: [ { message: { content: 'x' } } ], usage: { prompt_tokens: 10, completion_tokens: 1, prompt_cache_hit_tokens: 4 } } ) ]
    expect( await at('deepseek').call('s', 'u', 1, undefined, META ) ).toMatchObject( { inputTok: 6, cacheReadTok: 4 } )
  } )

  it('counts what was written to the cache', async () => {
    next.moonshot = [ json( { choices: [ { message: { content: 'x' } } ], usage: { prompt_tokens: 10, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 4, cache_write_tokens: 5 } } } ) ]
    expect( await at('moonshot').call('s', 'u', 1, undefined, META ) ).toMatchObject( { inputTok: 1, cacheReadTok: 4, cacheWriteTok: 5 } )
  } )

  it('says a streamed reply was cut', async () => {
    next.openai = [ sse( [ { choices: [ { delta: { content: 'half' }, finish_reason: 'length' } ] } ] ) ]
    expect( ( await streamed( at('openai') ) ).result.truncated ).toBe( true )
  } )
} )

it('Google\'s cached input is counted apart, and its thinking as output', async () => {
  next.google = [ json( { candidates: [ { content: { parts: [ { text: 'x' } ] } } ], usageMetadata: { promptTokenCount: 100, cachedContentTokenCount: 90, candidatesTokenCount: 5, thoughtsTokenCount: 7 } } ) ]
  const r = await director( { provider: 'google', model: 'g', baseUrl: base('google') } ).call('s', 'u', 1, undefined, META )
  expect( r ).toMatchObject( { inputTok: 10, cacheReadTok: 90, outputTok: 12 } )
} )

// ── When a provider is busy, or down ──────────────────────────

describe('a streamed reply', () => {
  it('is asked for again when the provider was busy before its first word', async () => {
    next.home = [ fail( 529 ), fail( 529 ) ]
    const { chunks } = await streamed( director() )
    expect( chunks ).toEqual( [ 'hi ', 'there' ] )
    expect( places() ).toEqual( [ 'home', 'home', 'home' ] )
  } )

  it('is asked for again when the provider said so inside the stream', async () => {
    next.home = [ sse( [ { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } ], false ) ]
    expect( ( await streamed( director() ) ).chunks ).toEqual( [ 'hi ', 'there' ] )
    expect( seen ).toHaveLength( 2 )
  } )

  it('is never said twice: cut after a word, it fails, at the route and at home', async () => {
    const cut: Answer = sse( [ { choices: [ { delta: { content: 'hi ' } } ] }, { error: { message: 'Overloaded' } } ], false )
    next.cheap = [ cut ]
    const chunks: string[] = []
    await expect( director( { rules: TO_CHEAP } ).callStream('s', 'u', 1, c => chunks.push( c ), undefined, META ) ).rejects.toThrow('Overloaded')
    expect( chunks ).toEqual( [ 'hi ' ] )
    expect( places() ).toEqual( [ 'cheap' ] )
  } )

  it('tells the provider to stop when it stops reading', async () => {
    let closed: () => void
    const gone = new Promise<void>( r => { closed = r } )
    next.home = [ ( res, body ) => { res.on('close', () => closed() ); sse( [ { type: 'error', error: { type: 'invalid_request_error' } } ], false )( res, body ) } ]
    await expect( streamed( director() ) ).rejects.toThrow('400')
    await gone
  } )

  it('moves to the default model after one more try, for someone is waiting', async () => {
    next.cheap = Array( 9 ).fill( fail( 503 ) )
    expect( ( await streamed( director( { rules: TO_CHEAP } ) ) ).chunks ).toEqual( [ 'hi ', 'there' ] )
    expect( places() ).toEqual( [ 'cheap', 'cheap', 'home' ] )
  } )
} )

describe('a routed model that cannot answer', () => {
  it('leaves the call to the default, once its retries are spent', async () => {
    process.env.WILL_LLM_MAX_RETRIES = '2'
    next.cheap = Array( 9 ).fill( fail( 503 ) )
    expect( ( await director( { rules: TO_CHEAP } ).call('s', 'u', 1, undefined, META ) ).text ).toBe('hi there')
    expect( places() ).toEqual( [ 'cheap', 'cheap', 'cheap', 'home' ] )
    expect( warned.join('\n') ).toContain('cheap/c-1 could not answer — using the default model, anthropic/home-1')
  } )

  it.each( [ [ 'call' ], [ 'callStream' ] ] )('is not billed or recorded for it (%s)', async how => {
    const records: LLMCompletionRecord[] = [], bills: TokenLedgerRecord[] = []
    const tracker = new TokenTracker()
    tracker.onRecord( r => { bills.push( r ) } )
    const d = director( { rules: TO_CHEAP, tokenTracker: tracker } )
    next.cheap = [ fail( 404, 'retired') ]
    setCompletionRecorder('w-prov', { recordCompletion: r => { records.push( r ) } } )
    try { how === 'call' ? await d.call('s', 'u', 1, undefined, META ) : await streamed( d ) }
    finally { clearCompletionRecorder('w-prov') }
    expect( records ).toHaveLength( 1 )
    expect( records[ 0 ] ).toMatchObject( { provider: 'anthropic', model: 'home-1' } )
    expect( bills.map( b => [ b.provider, b.model ] ) ).toEqual( [ [ 'anthropic', 'home-1' ] ] )
  } )

  it('fails when the default cannot answer either', async () => {
    next.cheap = [ fail( 404 ) ]; next.home = [ fail( 400, 'too long') ]
    await expect( director( { rules: TO_CHEAP } ).call('s', 'u', 1, undefined, META ) ).rejects.toThrow('too long')
  } )

  it('is not tried a second time when it is the default', async () => {
    next.home = [ fail( 404 ), fail( 404 ) ]
    await expect( director( { rules: [ { attribute: 'facet', route: { model: 'home-1' } } ] } ).call('s', 'u', 1, undefined, META ) ).rejects.toThrow('404')
    await expect( director().call('s', 'u', 1, undefined, META ) ).rejects.toThrow('404')
    expect( seen ).toHaveLength( 2 )
  } )
} )

// ── A route, its level, and what it can ask ───────────────────

describe('a route\'s own fields', () => {
  const fields = { anthropic: { 'home-1': { effort: 'low', kept: 1 } } }
  const hard   = ( requestFields: Record<string, unknown> ): RoutingRule[] =>
    [ { attribute: 'facet', deliberate: true, route: { model: 'home-1', requestFields } } ]

  it('go over the model\'s, for that route alone', async () => {
    const d = director( { requestFields: fields, rules: hard( { effort: 'high' } ) } )
    await d.call('s', 'u', 1, undefined, { ...META, deliberate: true } )
    await d.call('s', 'u', 1, undefined, { ...META, deliberate: false } )
    await d.call('s', 'u', 1, undefined, META )
    expect( seen.map( s => [ s.body.effort, s.body.kept ] ) ).toEqual( [ [ 'high', 1 ], [ 'low', 1 ], [ 'low', 1 ] ] )
  } )

  it('may not be the engine\'s: the default model answers, and it is said', async () => {
    await director( { rules: hard( { max_tokens: 9 } ) } ).call('s', 'u', 1, undefined, { ...META, deliberate: true } )
    expect( seen[ 0 ]!.body.max_tokens ).toBe( 64 )
    expect( warned.join('\n') ).toContain('written by the engine')
  } )

  it('do not silence the mind when the model refuses them', async () => {
    next.home = [ fail( 400, 'no such effort') ]
    await director( { rules: hard( { effort: 'huge' } ) } ).call('s', 'u', 1, undefined, { ...META, deliberate: true } )
    expect( seen.map( s => s.body.effort ) ).toEqual( [ 'huge', undefined ] )
  } )
} )

describe('a call says whether the mind deliberated', () => {
  async function metas( threshold: number ): Promise<LLMCallMeta[]> {
    const out: LLMCallMeta[] = []
    const router: ModelRouter = { name: 'spy', route: m => { out.push( m ); return null } }
    const { cognition, simulation } = assembleMind('w-spy', {
      id: 'w-spy', name: 'S', profile: null, identity: { prompt: 'p', values: [ 'x' ], traits: {}, style: 'x' }, anatomy: 'mind',
      persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 0, randomSeed: 1, executiveInterval: 1, testMode: true,
      clock: { fixedDeltaMs: 1000, startTime: 0 }, llm: { router },
    } )
    // The bound this Will has developed: below every score, or above them all.
    const mind = simulation.stateManager as DefaultStateManager
    const own  = mind.getEntity('engine-config-executive')!
    mind.setEntity( { ...own, metadata: { ...own.metadata, params: { ...( own.metadata as { params: object } ).params, deliberateThreshold: threshold } } } )
    for( let i = 0; i < 12 && !out.some( m => m.process === 'decision'); i++ ) await simulation.step( 1 )
    const { handle } = cognition.executiveEngine.spawnFacet('conversation')
    handle!.setFocus( { title: 'Active Conversation', function: 'conversation', content: 'Someone said hello.' } )
    await handle!.report( { type: 'message', payload: { content: 'hello' } } as never )
    await simulation.step( 1 )
    handle!.destroy()
    return out
  }

  it.each( [ [ 'at once', 2, false ], [ 'deliberating', 0, true ] ] as const )('%s: the master and a facet, on every pass', async ( _how, threshold, want ) => {
    const out = ( await metas( threshold ) ).filter( m => m.category === 'executive')
    for( const attribute of [ 'master', 'facet' ] ){
      const of = out.filter( m => m.attribute === attribute )
      expect( new Set( of.map( m => m.process ) ), attribute ).toEqual( new Set( want ? [ 'ideation', 'decision' ] : [ 'decision' ] ) )
      expect( of.every( m => m.deliberate === want ), attribute ).toBe( true )
    }
  } )

  it('is in the ledger beside the demand, and absent where nothing chose', async () => {
    const bills: TokenLedgerRecord[] = [], tracker = new TokenTracker(), d = director( { tokenTracker: tracker } )
    tracker.onRecord( r => { bills.push( r ) } )
    await d.call('s', 'u', 1, undefined, { ...META, deliberate: false } )
    await d.call('s', 'u', 1, undefined, META )
    expect( bills.map( b => b.deliberate ) ).toEqual( [ false, undefined ] )
    expect('deliberate' in bills[ 1 ]! ).toBe( false )
  } )
} )

// ── A key that does not last ──────────────────────────────────

describe('a key given by a function', () => {
  const keys = () => { let n = 0; return async () => `key-${ ++n }` }

  it.each( [ [ 'anthropic', undefined, '' ], [ 'cheap', 'openai', 'Bearer ' ], [ 'google', undefined, '' ] ] as const )(
    'is asked for on every request: %s', async ( provider, wire, prefix ) => {
      const d = director( { provider, model: 'm', baseUrl: base( provider ), apiKey: keys(), ...( wire ? { wire } : {} ) } )
      await d.call('s', 'u', 1, undefined, META )
      await streamed( d )
      expect( seen.map( s => s.key ) ).toEqual( [ `${ prefix }key-1`, `${ prefix }key-2` ] )
    } )

  it('is asked for again on a retry', async () => {
    next.home = [ fail( 529 ) ]
    await director( { apiKey: keys() } ).call('s', 'u', 1, undefined, META )
    expect( seen.map( s => s.key ) ).toEqual( [ 'key-1', 'key-2' ] )
  } )

  it('serves the embedder too', async () => {
    next.embed = [ json( { data: [ { index: 0, embedding: [ 1, 0 ] } ], usage: { prompt_tokens: 1, total_tokens: 1 } } ) ]
    await new OpenAICompatibleEmbedder( { apiUrl: base('embed'), apiKey: keys(), model: 'e', dimensions: 2 } as never ).embed('x')
    expect( seen[ 0 ]!.key ).toBe('Bearer key-1')
  } )
} )
