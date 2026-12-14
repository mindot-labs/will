import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// src/surface/mcp/effectors.ts

// src/core/logger.ts
var ConsoleLogger = class {
  debug(message, ...args) {
    console.debug(message, ...args);
  }
  info(message, ...args) {
    console.info(message, ...args);
  }
  warn(message, ...args) {
    console.warn(message, ...args);
  }
  error(message, ...args) {
    console.error(message, ...args);
  }
};
var _logger = new ConsoleLogger();
var logger = {
  debug: (message, ...args) => _logger.debug(message, ...args),
  info: (message, ...args) => _logger.info(message, ...args),
  warn: (message, ...args) => _logger.warn(message, ...args),
  error: (message, ...args) => _logger.error(message, ...args)
};

// src/surface/mcp/effectors.ts
function describeMcpTool(tool) {
  const props = tool.inputSchema?.properties ?? {};
  const required = new Set(tool.inputSchema?.required ?? []);
  const argHints = Object.entries(props).map(([key, p]) => `${key}${required.has(key) ? "" : "?"}${p.description ? `: ${p.description}` : ""}`);
  const base = (tool.description ?? `The ${tool.name} tool.`).trim().replace(/\s+/g, " ");
  const hint = argHints.length > 0 ? ` (args \u2014 ${argHints.join("; ")})` : "";
  return `${base}${hint}`;
}
function buildMcpHandler(client, tool, say = {}) {
  return async (args, ctx) => {
    const props = tool.inputSchema?.properties;
    const aimed = say.args && ctx?.targetAddresses?.length ? say.args(ctx.targetAddresses) ?? {} : {};
    const given = { ...aimed };
    for (const [k, v] of Object.entries(args ?? {}))
      if (v !== void 0 && v !== "") given[k] = v;
    const filtered = {};
    for (const [k, v] of Object.entries(given))
      if (!props || k in props) filtered[k] = v;
    const missing = (tool.inputSchema?.required ?? []).filter(
      (k) => filtered[k] === void 0 || filtered[k] === ""
    );
    if (missing.length > 0)
      return {
        success: false,
        description: `${tool.name} needs ${missing.join(", ")} \u2014 enact it deliberately, supplying them in the action's args.`
      };
    try {
      const res = await client.callTool({ name: tool.name, arguments: filtered });
      const text = (res.content ?? []).filter((c) => c.type === "text" && typeof c.text === "string").map((c) => c.text).join("\n").trim() || (res.isError ? "The tool reported an error." : "Done (no output).");
      const about = !res.isError && say.about ? heard(say.about, tool.name, text, filtered) : void 0;
      return {
        success: !res.isError,
        description: res.isError ? `${tool.name} reported an error.` : `${tool.name} ran.`,
        ...about?.length ? { about } : {},
        // Whatever it said — including what it said when it failed. An error
        // message is information about the world too, and cutting it or folding
        // it into the fate is how a mind ends up knowing that something went
        // wrong without ever learning what.
        observation: text
      };
    } catch (err) {
      return { success: false, description: `${tool.name} failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  };
}
function heard(about, tool, text, args) {
  try {
    return about(tool, text, args);
  } catch (err) {
    logger.warn(`[mcp] what ${tool}'s result is about could not be read, so it is about nothing: ${err instanceof Error ? err.message : String(err)}`);
    return void 0;
  }
}
async function connect(source) {
  if ("client" in source) return { client: source.client, owned: false };
  const client = new Client({ name: "mindot-will", version: "0" });
  if ("url" in source)
    await client.connect(new StreamableHTTPClientTransport(new URL(source.url)));
  else
    await client.connect(new StdioClientTransport({
      command: source.command,
      ...source.args ? { args: source.args } : {},
      // Merge over the SDK's safe default env so PATH etc. survive a custom env.
      env: { ...getDefaultEnvironment(), ...source.env ?? {} }
    }));
  return { client, owned: true };
}
async function connectMcpEffectors(will, source, opts = {}) {
  const { client, owned } = await connect(source);
  const { tools } = await client.listTools();
  const names = [];
  for (const tool of tools) {
    const name = `${opts.prefix ?? ""}${tool.name}`;
    const use = opts.tools?.[tool.name];
    will.effector(name, {
      description: describeMcpTool(tool),
      cost: opts.cost ?? 0.2,
      tags: ["mcp"],
      ...use?.of?.length ? { of: use.of } : {},
      ...use?.binds ? { binds: use.binds } : {},
      // What it cannot run without. The handler refuses a call missing any of them;
      // declared, the field never offers it without them in the first place. A tool
      // whose arguments the thing aimed at supplies has none such.
      ...tool.inputSchema?.required?.length && !use?.args ? { requires: tool.inputSchema.required } : {},
      handler: buildMcpHandler(client, tool, {
        ...use?.args ? { args: use.args } : {},
        ...opts.about ? { about: opts.about } : {}
      })
    });
    names.push(name);
  }
  const served = new Set(tools.map((t) => t.name));
  const unknown = Object.keys(opts.tools ?? {}).filter((t) => !served.has(t));
  if (unknown.length) logger.warn(`[mcp] said what ${unknown.join(", ")} ${unknown.length > 1 ? "are" : "is"} for, but the server has no such tool`);
  return { names, close: async () => {
    if (owned) await client.close();
  } };
}

export { buildMcpHandler, connectMcpEffectors, describeMcpTool };
//# sourceMappingURL=effectors.js.map
//# sourceMappingURL=effectors.js.map