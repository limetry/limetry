#!/usr/bin/env node
/**
 * Local / container entry for the remote Limetry MCP HTTP server.
 *
 * Env:
 * - `LIMETRY_MCP_PUBLIC_URL` — public origin (defaults to `http://localhost:$PORT` on loopback only)
 * - `LIMETRY_MCP_OAUTH_SIGNING_SECRET` — required except on local loopback (dev default)
 * - `LIMETRY_BASE_URL` — upstream API (optional)
 * - `LIMETRY_MCP_ANTHROPIC_CLIENT_ID` / `LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET` (optional)
 * - `PORT` / `LIMETRY_MCP_PORT` — listen port (default 3840)
 *
 * @packageDocumentation
 */

import { serve } from "@hono/node-server"
import { isLoopbackHostname, isProductionRuntime } from "@limetry/preflight"

import { createLimetryMcpHttpApp } from "./create-http-app.js"
import { loadDotenv } from "./load-dotenv.js"
import { runMcpHttpPreflight } from "./preflight.js"

loadDotenv()

const port = Number(process.env.PORT ?? process.env.LIMETRY_MCP_PORT ?? "3840")
const production = isProductionRuntime(process.env)

/**
 * Hostname of an absolute URL, or empty string when parsing fails.
 *
 * @param value - Absolute URL string.
 * @returns Hostname or `""`.
 */
function hostnameOf(value: string): string {
  try {
    return new URL(value).hostname
  } catch {
    return ""
  }
}

const configuredPublicUrl = process.env.LIMETRY_MCP_PUBLIC_URL?.trim() ?? ""
const publicBaseUrl = configuredPublicUrl || `http://localhost:${port}`
const localLoopback = !production && isLoopbackHostname(hostnameOf(publicBaseUrl))

let oauthSigningSecret = process.env.LIMETRY_MCP_OAUTH_SIGNING_SECRET?.trim() ?? ""
if (!oauthSigningSecret && localLoopback) {
  oauthSigningSecret = "dev-only-mcp-oauth-signing-secret"
}
if (!oauthSigningSecret) {
  process.stderr.write(
    "Error: LIMETRY_MCP_OAUTH_SIGNING_SECRET is required outside local loopback development.\n",
  )
  process.exit(1)
}
if (!configuredPublicUrl && !localLoopback) {
  process.stderr.write("Error: LIMETRY_MCP_PUBLIC_URL is required outside local loopback development.\n")
  process.exit(1)
}

const anthropicClientId = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_ID?.trim()
const anthropicClientSecret = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET?.trim()

const httpOptions = {
  publicBaseUrl,
  oauthSigningSecret,
  limetryBaseUrl: process.env.LIMETRY_BASE_URL,
  anthropicClient: anthropicClientId && anthropicClientSecret
    ? { clientId: anthropicClientId, clientSecret: anthropicClientSecret }
    : undefined,
  serviceDocumentationUrl: process.env.LIMETRY_MCP_DOCS_URL,
  listenPort: port,
}

try {
  await runMcpHttpPreflight(httpOptions)
} catch (error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`Error: ${message}\n`)
  process.exit(1)
}

const app = createLimetryMcpHttpApp(httpOptions)

serve({
  fetch: app.fetch,
  port,
  hostname: "0.0.0.0",
}, () => {
  const origin = publicBaseUrl.replace(/\/$/, "")
  process.stdout.write(`Limetry MCP listening on http://localhost:${port}/mcp (${origin}/mcp)\n`)
})
