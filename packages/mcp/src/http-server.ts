#!/usr/bin/env node
/**
 * Local / container entry for the remote Limetry MCP HTTP server.
 *
 * Env:
 * - `LIMETRY_MCP_PUBLIC_URL` (required) — public origin, e.g. `https://mcp.limetry.org`
 * - `LIMETRY_MCP_OAUTH_SIGNING_SECRET` (required)
 * - `LIMETRY_BASE_URL` — upstream API (optional)
 * - `LIMETRY_MCP_ANTHROPIC_CLIENT_ID` / `LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET` (optional)
 * - `PORT` — listen port (default 3840)
 *
 * @packageDocumentation
 */

import { serve } from "@hono/node-server"

import { createLimetryMcpHttpApp } from "./create-http-app.js"

const publicBaseUrl = process.env.LIMETRY_MCP_PUBLIC_URL?.trim()
const oauthSigningSecret = process.env.LIMETRY_MCP_OAUTH_SIGNING_SECRET?.trim()
const port = Number(process.env.PORT ?? "3840")

if (!publicBaseUrl) {
  process.stderr.write("Error: LIMETRY_MCP_PUBLIC_URL is required.\n")
  process.exit(1)
}
if (!oauthSigningSecret) {
  process.stderr.write("Error: LIMETRY_MCP_OAUTH_SIGNING_SECRET is required.\n")
  process.exit(1)
}

const anthropicClientId = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_ID?.trim()
const anthropicClientSecret = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET?.trim()

const app = createLimetryMcpHttpApp({
  publicBaseUrl,
  oauthSigningSecret,
  limetryBaseUrl: process.env.LIMETRY_BASE_URL,
  anthropicClient: anthropicClientId && anthropicClientSecret
    ? { clientId: anthropicClientId, clientSecret: anthropicClientSecret }
    : undefined,
  serviceDocumentationUrl: process.env.LIMETRY_MCP_DOCS_URL,
})

serve({
  fetch: app.fetch,
  port,
  hostname: "0.0.0.0",
}, () => {
  process.stdout.write(`Limetry MCP listening on :${port} (${publicBaseUrl}/mcp)\n`)
})
