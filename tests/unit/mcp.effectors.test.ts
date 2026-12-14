// ─────────────────────────────────────────────────────────────
// tests/unit/mcp.effectors.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * Seam 1 — a Will EMPLOYING MCP tools. An external server's tools register as
 * the Will's own abilities: description (+ compact args hint) becomes the
 * ability's meaning in the repertoire; the handler calls the tool and maps the
 * outcome onto EffectorResult (feeding reafference); required args missing at
 * enaction fail informatively so the Will learns the ability wants deliberate
 * articulation. Exercised against a real MCP server over InMemoryTransport.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { z } from 'zod'
import { Will, type EffectorHandler } from '#surface/sdk/will'
import { connectMcpEffectors, describeMcpTool, buildMcpHandler, type McpToolInfo } from '#surface/mcp/effectors'
import { setLogger, resetLogger } from '#core/logger'

setLogger( { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } )

let client: Client
const calls: Array<Record<string, unknown>> = []

beforeAll( async () => {
  // A real MCP tool server: one tool with a required arg, one objectless.
  const server = new McpServer( { name: 'fixture', version: '0' } )
  server.registerTool('search_docs', {
    description: 'Search the project documentation',
    inputSchema: { query: z.string().describe('the search text'), limit: z.number().optional() },
  }, async ( { query } ) => {
    calls.push( { tool: 'search_docs', query } )
    return { content: [ { type: 'text', text: `3 results for "${ query }"` } ] }
  } )
  server.registerTool('ping', { description: 'Check the service is alive' },
    async () => ( { content: [ { type: 'text', text: 'pong' } ] } ) )
  server.registerTool('always_fails', { description: 'Always errors' },
    async () => ( { content: [ { type: 'text', text: 'boom' } ], isError: true } ) )

  client = new Client( { name: 'test', version: '0' } )
  const [ ct, st ] = InMemoryTransport.createLinkedPair()
  await Promise.all( [ server.connect( st ), client.connect( ct ) ] )
} )

afterAll( async () => { await client.close(); resetLogger() } )

describe('describeMcpTool — the ability\'s meaning', () => {
  it('composes description + args hint (required vs optional marked)', () => {
    const tool: McpToolInfo = {
      name: 'search_docs', description: 'Search the project documentation',
      inputSchema: { type: 'object',
        properties: { query: { type: 'string', description: 'the search text' }, limit: { type: 'number' } },
        required: [ 'query' ] },
    }
    const meaning = describeMcpTool( tool )
    expect( meaning ).toContain('Search the project documentation')
    expect( meaning ).toContain('query: the search text')
    expect( meaning ).toContain('limit?')
  } )

  it('is whole — a long description keeps the required args that follow it', () => {
    // Cut at 300, the hint (which comes last) was what went: every tool with a
    // real description lost its required args.
    const meaning = describeMcpTool( { name: 'get_file_contents', description: 'Get a file. '.repeat( 60 ),
      inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' } },
        required: [ 'owner', 'repo', 'path' ] } } )
    expect( meaning ).toContain('Get a file. '.repeat( 60 ).trim() )
    expect( meaning ).toMatch( /owner; repo; path\)$/ )
  } )
} )

describe('buildMcpHandler — enaction → tool → reafference', () => {
  const searchTool: McpToolInfo = {
    name: 'search_docs',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number' } }, required: [ 'query' ] },
  }

  it('calls the tool with schema-filtered args and returns its outcome', async () => {
    const handler = buildMcpHandler( client, searchTool )
    // Invocation params carry situation extras the tool never declared — filtered out.
    const res = await handler( { query: 'tick loop', targetEntityName: 'Ada' }, { reasoning: '', intentId: 'i-test' } )
    // The tool's output is what the act REVEALED, so it rides `observation`
    // (SIGNAL_BOUNDARY P2). `description` carries how the call went — the fate.
    // It used to be crammed into `description` and cut at 700.
    expect( res ).toMatchObject( {
      success:     true,
      description: 'search_docs ran.',
      observation: '3 results for "tick loop"',
    } )
    expect( calls.at( -1 ) ).toEqual( { tool: 'search_docs', query: 'tick loop' } )
  } )

  it('fails informatively when required args are missing (habitual enaction)', async () => {
    const handler = buildMcpHandler( client, searchTool )
    const res = await handler( {}, { reasoning: '', intentId: 'i-test' } ) as { success: boolean; description: string }
    expect( res.success ).toBe( false )
    expect( res.description ).toContain('needs query')
    expect( res.description ).toContain('args')        // teaches deliberate articulation
  } )

  it('maps a tool error onto a failed outcome (not a throw)', async () => {
    const handler = buildMcpHandler( client, { name: 'always_fails' } )
    const res = await handler( {}, { reasoning: '', intentId: 'i-test' } ) as
      { success: boolean; description: string; observation?: unknown }
    expect( res.success ).toBe( false )
    expect( res.description ).toBe('always_fails reported an error.')
    // What it SAID when it failed is still information about the world, and the
    // mind gets it whole — otherwise it learns that something went wrong
    // without ever learning what.
    expect( String( res.observation ) ).toContain('boom')
  } )
} )

describe('connectMcpEffectors — tools become the Will\'s abilities', () => {
  it('registers each tool as a learnable affordance with its meaning', async () => {
    const will = await Will.create( { name: 'Toolsmith', identity: { prompt: 'I use tools.' },
      llm: 'mock', anatomy: 'mind', tickMs: 10, seed: 5 } )
    try {
      const { names, close } = await connectMcpEffectors( will, { client }, { cost: 0.3 } )
      expect( names ).toEqual( expect.arrayContaining( [ 'search_docs', 'ping', 'always_fails' ] ) )

      const repertoire = ( will.stem.getWillCognition( will.id ) as unknown as
        { schemaRepertoire: { getSchema( id: string ): { description?: string; cost: number; tags?: string[] } | undefined } } ).schemaRepertoire
      const search = repertoire.getSchema('search_docs')
      expect( search?.description ).toContain('Search the project documentation')
      expect( search?.description ).toContain('query')   // the executive sees what to supply
      expect( search?.cost ).toBe( 0.3 )
      expect( search?.tags ).toContain('mcp')

      await close()                                        // client from source is left open
      expect( ( await client.listTools() ).tools.length ).toBeGreaterThan( 0 )
    }
    finally { await will.stop() }
  }, 30_000 )
} )

// ── a host says what a tool is for, and what it found (ONTOLOGY P6) ──

describe('an MCP host says what its tools are for and what they found', () => {
  const searchTool: McpToolInfo = {
    name: 'search_docs',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number' } }, required: [ 'query' ] },
  }
  const ctx = ( targetAddresses?: string[] ) => ( { reasoning: '', intentId: 'i-test', ...( targetAddresses ? { targetAddresses } : {} ) } )
  const fromTarget = ( addresses: readonly string[] ) => ( { query: `about ${ addresses[ 0 ] }`, limit: 5 } )

  it('fills the arguments from the thing aimed at, under the ones the mind gave', async () => {
    const handler = buildMcpHandler( client, searchTool, { args: fromTarget } )
    await handler( { query: '', limit: 3, targetEntityName: 'Ada' }, ctx( [ 'docs:tick-loop' ] ) )
    expect( calls.at( -1 ) ).toEqual( { tool: 'search_docs', query: 'about docs:tick-loop' } )
    await handler( { query: 'mine' }, ctx( [ 'docs:tick-loop' ] ) )
    expect( calls.at( -1 ) ).toEqual( { tool: 'search_docs', query: 'mine' } )

    const read: unknown[] = []
    const aimless = buildMcpHandler( client, searchTool, { args: a => { read.push( a ); return {} } } )
    expect( await aimless( {}, ctx() ) ).toMatchObject( { success: false, description: expect.stringContaining('needs query') } )
    expect( read ).toEqual( [] )
  } )

  it('says what a result is about as the host reads it, and nothing of an error', async () => {
    const asked: unknown[][] = []
    const about = ( tool: string, text: string, args: Record<string, unknown> ) => {
      asked.push( [ tool, text, args ] ); return [ { id: 'docs:tick-loop', is: 'page', name: 'The tick loop' } ]
    }
    expect( await buildMcpHandler( client, searchTool, { about } )( { query: 'tick', targetEntityName: 'Ada' }, ctx() ) )
      .toMatchObject( { success: true, about: [ { id: 'docs:tick-loop', is: 'page', name: 'The tick loop' } ] } )
    expect( asked ).toEqual( [ [ 'search_docs', '3 results for "tick"', { query: 'tick' } ] ] )

    const failed = await buildMcpHandler( client, { name: 'always_fails' }, { about } )( {}, ctx() )
    expect( failed ).not.toHaveProperty('about')
    expect( asked ).toHaveLength( 1 )
  } )

  it('a reader that throws loses the about and nothing else, and says so', async () => {
    const warned: string[] = []
    setLogger( { debug: () => {}, info: () => {}, warn: ( m: string ) => { warned.push( m ) }, error: () => {} } as never )
    try {
      const res = await buildMcpHandler( client, searchTool, { about: () => { throw new Error('bad page') } } )( { query: 'x' }, ctx() )
      expect( res ).toEqual( { success: true, description: 'search_docs ran.', observation: '3 results for "x"' } )
      expect( warned ).toEqual( [ expect.stringContaining('bad page') ] )
    }
    finally { setLogger( { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } ) }
  } )

  it('declares what a tool is for, with no requires where the thing aimed at supplies them', async () => {
    const warned: string[] = []
    setLogger( { debug: () => {}, info: () => {}, warn: ( m: string ) => { warned.push( m ) }, error: () => {} } as never )
    const will = await Will.create( { name: 'Toolsmith', identity: { prompt: 'I use tools.' },
      llm: 'mock', anatomy: 'mind', tickMs: 10, seed: 5 } )
    try {
      await connectMcpEffectors( will, { client }, { prefix: 'p6_',
        tools: { search_docs: { of: [ 'page' ], binds: 'something', args: fromTarget }, ping: { of: [ 'service' ], binds: 'something' }, nope: { of: [ 'x' ] } },
        about: tool => [ { id: `docs:${ tool }` } ] } )
      const enact = ( will as unknown as { _effectors: Map<string, EffectorHandler> } )._effectors.get('p6_search_docs')!
      expect( await enact( {}, ctx( [ 'docs:tick-loop' ] ) ) ).toMatchObject( { success: true, about: [ { id: 'docs:search_docs' } ] } )
      expect( calls.at( -1 ) ).toEqual( { tool: 'search_docs', query: 'about docs:tick-loop' } )
      const repertoire = ( will.stem.getWillCognition( will.id ) as unknown as
        { schemaRepertoire: { getSchema( id: string ): { of?: string[]; binds?: string; requires?: string[] } | undefined } } ).schemaRepertoire
      expect( repertoire.getSchema('p6_search_docs') ).toMatchObject( { of: [ 'page' ], binds: 'something' } )
      expect( repertoire.getSchema('p6_search_docs')?.requires ).toBeUndefined()
      expect( repertoire.getSchema('p6_ping') ).toMatchObject( { of: [ 'service' ], binds: 'something' } )
      expect( repertoire.getSchema('p6_always_fails')?.of ).toBeUndefined()
      expect( warned.filter( w => w.includes('[mcp]') ) ).toEqual( [ expect.stringContaining('nope is for, but the server has no such tool') ] )

      await connectMcpEffectors( will, { client }, { prefix: 'p6b_' } )
      expect( repertoire.getSchema('p6b_search_docs')?.requires ).toEqual( [ 'query' ] )
    }
    finally { await will.stop(); setLogger( { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } ) }
  }, 30_000 )
} )

