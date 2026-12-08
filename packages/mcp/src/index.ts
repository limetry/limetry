#!/usr/bin/env node
/**
 * Stdio MCP server exposing Limetry policy evaluation, action recording, audit,
 * policy upsert, and approval tools (`@limetry/mcp`).
 *
 * Requires `LIMETRY_API_KEY` (or `LIMETRY_BEARER_TOKEN`). Optional `LIMETRY_BASE_URL`
 * defaults via {@link resolveLimetryBaseUrl}.
 *
 * For the hosted remote endpoint see `http-server.ts` / `lambda.ts`.
 * Local HTTP: `yarn dev:mcp` / `limetry-mcp-http`.
 *
 * @packageDocumentation
 */

import { resolveLimetryBaseUrl } from "@limetry/sdk"
import { serveStdio } from "@modelcontextprotocol/server/stdio"

import { createLimetryMcpServer } from "./create-server.js"
import { loadDotenv } from "./load-dotenv.js"
import { runMcpStdioPreflight } from "./preflight.js"

loadDotenv()

/**
 * Bearer token used for all Limetry API calls.
 */
const API_KEY = process.env.LIMETRY_API_KEY ?? process.env.LIMETRY_BEARER_TOKEN ?? ""
const baseUrl = resolveLimetryBaseUrl()

try {
  await runMcpStdioPreflight({
    apiKey: API_KEY,
    limetryBaseUrl: baseUrl,
  })
} catch (error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(
    `Error: ${message}\n`
    + "Run `limetry setup` or set LIMETRY_API_KEY / LIMETRY_BEARER_TOKEN in your MCP config.\n",
  )
  process.exit(1)
}

await serveStdio(() => createLimetryMcpServer({
  apiKey: API_KEY,
  baseUrl,
}))
