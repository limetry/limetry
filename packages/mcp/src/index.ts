#!/usr/bin/env node
/**
 * Stdio MCP server exposing Limetry policy evaluation, action recording, audit,
 * policy upsert, and approval tools (`@limetry/mcp`).
 *
 * Requires `LIMETRY_API_KEY` (or `LIMETRY_BEARER_TOKEN`). Optional `LIMETRY_BASE_URL`
 * defaults via {@link resolveLimetryBaseUrl}.
 *
 * For the hosted remote endpoint see `http-server.ts` / `lambda.ts`.
 *
 * @packageDocumentation
 */

import { resolveLimetryBaseUrl } from "@limetry/sdk"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"

import { createLimetryMcpServer } from "./create-server.js"

/**
 * Bearer token used for all Limetry API calls.
 */
const API_KEY = process.env.LIMETRY_API_KEY ?? process.env.LIMETRY_BEARER_TOKEN ?? ""

if (!API_KEY) {
  process.stderr.write(
    "Error: LIMETRY_API_KEY environment variable is required.\n"
    + "Run `limetry setup` or set LIMETRY_API_KEY / LIMETRY_BEARER_TOKEN in your MCP config.\n",
  )
  process.exit(1)
}

const server = createLimetryMcpServer({
  apiKey: API_KEY,
  baseUrl: resolveLimetryBaseUrl(),
})

const transport = new StdioServerTransport()
await server.connect(transport)
