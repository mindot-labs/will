// ─────────────────────────────────────────────────────────────
// src/surface/mcp/effectors.ts — a Will EMPLOYING MCP tools (Seam 1)
// ─────────────────────────────────────────────────────────────
//
// The other direction from server.ts: connect a Will to an external MCP server
// and register that server's tools as the Will's own ABILITIES. Each tool
// becomes a learnable affordance — its description (plus a compact hint of the
// arguments it takes) is the ability's meaning, surfaced to the executive and
// the deliberator; the WILL decides when to enact one (nothing here dispatches);
// the tool's result feeds back through reafference, so the Will gets *skilled*
// at the tools it uses.
//
// Arguments come from conscious intent: the executive supplies them via an
// action's `args`, which ride the ideomotor leg into the invocation (see
// executive commands.ts). A tool with required arguments enacted habitually
// (without args) fails informatively — reafference then teaches the Will that
// this ability wants deliberate articulation.
//
//   const { names, close } = await connectMcpEffectors( will, {
//     command: 'npx', args: [ '-y', '@modelcontextprotocol/server-filesystem', '/tmp' ],
//   } )
//
// Import from '@mindot/will/mcp' — kept off the main entry so non-MCP
// consumers never load the MCP SDK.
// ─────────────────────────────────────────────────────────────

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Will, EffectorHandler, EffectorResult } from '#surface/sdk/will'
import type { DeclaredBinding } from '#agency/types'
import type { SignalReferent } from '#senses/index'
import { logger } from '#core/logger'

/** Where the tools live: spawn a local server, reach a remote one, or bring a connected client. */
export type McpToolsSource =
  | { command: string; args?: string[]; env?: Record<string, string> }
  | { url: string }
  | { client: Client }

export interface McpEffectorsOptions {
  /** Intrinsic effort prior 0..1 seeded on every bridged ability (default 0.2). */
  cost?: number
  /** Prefix for the ability names (e.g. 'fs_') — avoids collisions across servers. */
  prefix?: string
  /** Per tool, by the tool's own name: what it is for (ONTOLOGY §4.4, P6). */
  tools?:  Record<string, McpToolUse>
  /**
   * What a result is about, by your own ids (`EffectorResult.about`). You read your own
   * payload: the engine never guesses which field is an id. Asked on a result that is not
   * an error; one that throws leaves the observation about nothing, and is logged.
   */
  about?:  McpAbout
}

/** What one tool is for, as the host says. */
export interface McpToolUse {
  /** The kinds of thing it is for, in your own words — as `EffectorSpec.of`. */
  of?:    string[]
  /** What it is aimed at — as `EffectorSpec.binds`. Goes with `of`. */
  binds?: DeclaredBinding
  /**
   * Its arguments, read from the addresses of the thing it is aimed at (your own id among
   * them). They fill what the mind did not give and never overwrite what it did. A tool
   * with a reader declares no `requires`: the thing aimed at supplies them.
   */
  args?:  ( addresses: readonly string[] ) => Record<string, unknown> | undefined
}

export type McpAbout = ( tool: string, observation: string, args: Record<string, unknown> ) => SignalReferent[] | undefined

/** Minimal structural view of an MCP tool (the SDK's zod-inferred type, loosened). */
export interface McpToolInfo {
  name:         string
  description?: string
  inputSchema?: {
    type?:       string
    properties?: Record<string, { type?: string; description?: string }>
    required?:   string[]
  }
}

/**
 * The ability's *meaning*: the tool's description plus a compact hint of the
 * arguments it takes — so the executive knows what to supply in an action's
 * `args` when it enacts this ability.
 */
export function describeMcpTool( tool: McpToolInfo ): string {
  const props    = tool.inputSchema?.properties ?? {}
  const required = new Set( tool.inputSchema?.required ?? [] )
  const argHints = Object.entries( props ).map( ( [ key, p ] ) =>
    `${ key }${ required.has( key ) ? '' : '?' }${ p.description ? `: ${ p.description }` : '' }`)

  const base = ( tool.description ?? `The ${ tool.name } tool.`).trim().replace( /\s+/g, ' ')
  const hint = argHints.length > 0 ? ` (args — ${ argHints.join('; ') })` : ''
  // Whole. It was cut at 300, and the args hint comes last — so the cut took the
  // required args of every tool with a real description, and the mind enacted
  // them without what they needed and was told it had failed.
  return `${ base }${ hint }`
}

/**
 * The effector handler for one bridged tool: checks required args (an ability
 * enacted without its needed articulation fails informatively — reafference
 * learns from it), calls the tool, and maps the result onto EffectorResult.
 */
export function buildMcpHandler(
  client: Client,
  tool:   McpToolInfo,
  say:    { args?: McpToolUse['args']; about?: McpAbout } = {},
): EffectorHandler {
  return async ( args, ctx ): Promise<EffectorResult> => {
    const props = tool.inputSchema?.properties
    // What the thing aimed at supplies, under what the mind said itself: an empty
    // or absent value of its own is no value, and is filled.
    const aimed = say.args && ctx?.targetAddresses?.length ? say.args( ctx.targetAddresses ) ?? {} : {}
    const given: Record<string, unknown> = { ...aimed }
    for( const [ k, v ] of Object.entries( args ?? {} ) )
      if( v !== undefined && v !== '') given[ k ] = v
    // Only pass keys the tool declares — invocation params can carry situation
    // extras (targetEntityName, learned priors) the tool never asked for.
    const filtered: Record<string, unknown> = {}
    for( const [ k, v ] of Object.entries( given ) )
      if( !props || k in props ) filtered[ k ] = v

    const missing = ( tool.inputSchema?.required ?? [] ).filter(
      k => filtered[ k ] === undefined || filtered[ k ] === '')
    if( missing.length > 0 )
      return {
        success: false,
        description: `${ tool.name } needs ${ missing.join(', ') } — enact it deliberately, supplying them in the action's args.`,
      }

    try {
      const res  = await client.callTool( { name: tool.name, arguments: filtered } ) as
        { content?: Array<{ type: string; text?: string }>; isError?: boolean }
      const text = ( res.content ?? [] )
        .filter( c => c.type === 'text' && typeof c.text === 'string')
        .map( c => c.text as string )
        .join('\n')
        .trim() || ( res.isError ? 'The tool reported an error.' : 'Done (no output).')
      // The tool's output is what the act REVEALED, so it goes to `observation`
      // and it goes WHOLE (SIGNAL_BOUNDARY P2). It used to be crammed into
      // `description` and cut at 700 — a number nobody chose, deciding on the
      // mind's behalf how much of an answer it was allowed to have, and doing
      // it at the boundary where that was the only copy.
      //
      // `description` now carries what it is for: how the call went. Short by
      // nature, because a fate is short.
      const about = !res.isError && say.about ? heard( say.about, tool.name, text, filtered ) : undefined
      return {
        success:     !res.isError,
        description: res.isError ? `${ tool.name } reported an error.` : `${ tool.name } ran.`,
        ...( about?.length ? { about } : {} ),
        // Whatever it said — including what it said when it failed. An error
        // message is information about the world too, and cutting it or folding
        // it into the fate is how a mind ends up knowing that something went
        // wrong without ever learning what.
        observation: text,
      }
    }
    catch( err ){
      return { success: false, description: `${ tool.name } failed: ${ err instanceof Error ? err.message : String( err ) }` }
    }
  }
}

/** What the host says a result is about; nothing, if its reader fails, and the rest arrives. */
function heard( about: McpAbout, tool: string, text: string, args: Record<string, unknown> ): SignalReferent[] | undefined {
  try { return about( tool, text, args ) }
  catch( err ){
    logger.warn(`[mcp] what ${ tool }'s result is about could not be read, so it is about nothing: ${ err instanceof Error ? err.message : String( err ) }`)
    return undefined
  }
}

async function connect( source: McpToolsSource ): Promise<{ client: Client; owned: boolean }> {
  if('client' in source ) return { client: source.client, owned: false }

  const client = new Client( { name: 'mindot-will', version: '0' } )
  if('url' in source )
    await client.connect( new StreamableHTTPClientTransport( new URL( source.url ) ) )
  else
    await client.connect( new StdioClientTransport( {
      command: source.command,
      ...( source.args ? { args: source.args } : {} ),
      // Merge over the SDK's safe default env so PATH etc. survive a custom env.
      env: { ...getDefaultEnvironment(), ...( source.env ?? {} ) },
    } ) )
  return { client, owned: true }
}

/**
 * Register an MCP server's tools as the Will's abilities. Returns the ability
 * names registered and a `close()` for the connection (call it when the Will
 * stops; a client passed in via `source.client` is left open).
 */
export async function connectMcpEffectors(
  will:   Will,
  source: McpToolsSource,
  opts:   McpEffectorsOptions = {},
): Promise<{ names: string[]; close: () => Promise<void> }> {
  const { client, owned } = await connect( source )
  const { tools } = await client.listTools() as unknown as { tools: McpToolInfo[] }

  const names: string[] = []
  for( const tool of tools ){
    const name = `${ opts.prefix ?? '' }${ tool.name }`
    const use  = opts.tools?.[ tool.name ]
    will.effector( name, {
      description: describeMcpTool( tool ),
      cost:        opts.cost ?? 0.2,
      tags:        [ 'mcp' ],
      ...( use?.of?.length ? { of: use.of } : {} ),
      ...( use?.binds ? { binds: use.binds } : {} ),
      // What it cannot run without. The handler refuses a call missing any of them;
      // declared, the field never offers it without them in the first place. A tool
      // whose arguments the thing aimed at supplies has none such.
      ...( tool.inputSchema?.required?.length && !use?.args ? { requires: tool.inputSchema.required } : {} ),
      handler:     buildMcpHandler( client, tool, {
        ...( use?.args ? { args: use.args } : {} ),
        ...( opts.about ? { about: opts.about } : {} ),
      } ),
    } )
    names.push( name )
  }
  // A use said of a tool the server does not have is a host's mistake that would do nothing.
  const served = new Set( tools.map( t => t.name ) )
  const unknown = Object.keys( opts.tools ?? {} ).filter( t => !served.has( t ) )
  if( unknown.length ) logger.warn(`[mcp] said what ${ unknown.join(', ') } ${ unknown.length > 1 ? 'are' : 'is' } for, but the server has no such tool`)

  return { names, close: async () => { if( owned ) await client.close() } }
}
