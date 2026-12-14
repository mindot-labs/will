import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { cw as SignalReferent, T as DeclaredBinding, ah as EffectorHandler, dl as Will } from '../../will-CYh6hq51.js';

/** Where the tools live: spawn a local server, reach a remote one, or bring a connected client. */
type McpToolsSource = {
    command: string;
    args?: string[];
    env?: Record<string, string>;
} | {
    url: string;
} | {
    client: Client;
};
interface McpEffectorsOptions {
    /** Intrinsic effort prior 0..1 seeded on every bridged ability (default 0.2). */
    cost?: number;
    /** Prefix for the ability names (e.g. 'fs_') — avoids collisions across servers. */
    prefix?: string;
    /** Per tool, by the tool's own name: what it is for (ONTOLOGY §4.4, P6). */
    tools?: Record<string, McpToolUse>;
    /**
     * What a result is about, by your own ids (`EffectorResult.about`). You read your own
     * payload: the engine never guesses which field is an id. Asked on a result that is not
     * an error; one that throws leaves the observation about nothing, and is logged.
     */
    about?: McpAbout;
}
/** What one tool is for, as the host says. */
interface McpToolUse {
    /** The kinds of thing it is for, in your own words — as `EffectorSpec.of`. */
    of?: string[];
    /** What it is aimed at — as `EffectorSpec.binds`. Goes with `of`. */
    binds?: DeclaredBinding;
    /**
     * Its arguments, read from the addresses of the thing it is aimed at (your own id among
     * them). They fill what the mind did not give and never overwrite what it did. A tool
     * with a reader declares no `requires`: the thing aimed at supplies them.
     */
    args?: (addresses: readonly string[]) => Record<string, unknown> | undefined;
}
type McpAbout = (tool: string, observation: string, args: Record<string, unknown>) => SignalReferent[] | undefined;
/** Minimal structural view of an MCP tool (the SDK's zod-inferred type, loosened). */
interface McpToolInfo {
    name: string;
    description?: string;
    inputSchema?: {
        type?: string;
        properties?: Record<string, {
            type?: string;
            description?: string;
        }>;
        required?: string[];
    };
}
/**
 * The ability's *meaning*: the tool's description plus a compact hint of the
 * arguments it takes — so the executive knows what to supply in an action's
 * `args` when it enacts this ability.
 */
declare function describeMcpTool(tool: McpToolInfo): string;
/**
 * The effector handler for one bridged tool: checks required args (an ability
 * enacted without its needed articulation fails informatively — reafference
 * learns from it), calls the tool, and maps the result onto EffectorResult.
 */
declare function buildMcpHandler(client: Client, tool: McpToolInfo, say?: {
    args?: McpToolUse['args'];
    about?: McpAbout;
}): EffectorHandler;
/**
 * Register an MCP server's tools as the Will's abilities. Returns the ability
 * names registered and a `close()` for the connection (call it when the Will
 * stops; a client passed in via `source.client` is left open).
 */
declare function connectMcpEffectors(will: Will, source: McpToolsSource, opts?: McpEffectorsOptions): Promise<{
    names: string[];
    close: () => Promise<void>;
}>;

export { type McpAbout, type McpEffectorsOptions, type McpToolInfo, type McpToolUse, type McpToolsSource, buildMcpHandler, connectMcpEffectors, describeMcpTool };
