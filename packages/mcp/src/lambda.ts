/**
 * AWS Lambda / API Gateway HTTP API (payload 2.0) adapter for remote Limetry MCP.
 *
 * @packageDocumentation
 */

import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
  Context,
} from "aws-lambda"
import type { Hono } from "hono"
import { handle } from "hono/aws-lambda"

import { createLimetryMcpHttpApp } from "./create-http-app.js"
import { runMcpHttpPreflight } from "./preflight.js"

/**
 * Promise-only Lambda handler (Node.js 24+ rejects callback-style handlers).
 */
type ProxyHandler = (
  event: APIGatewayProxyEventV2,
  context: Context,
) => Promise<APIGatewayProxyStructuredResultV2>

let cachedApp: Hono<{ Variables: { parsedBody?: unknown } }> | undefined
let cachedHandler: ProxyHandler | undefined
let initPromise: Promise<ProxyHandler> | undefined

/**
 * Resolves env for the MCP HTTP app.
 *
 * @returns App factory options.
 */
function resolveAppOptions(): Parameters<typeof createLimetryMcpHttpApp>[0] {
  const publicBaseUrl = process.env.LIMETRY_MCP_PUBLIC_URL?.trim()
  const oauthSigningSecret = process.env.LIMETRY_MCP_OAUTH_SIGNING_SECRET?.trim()
  if (!publicBaseUrl) {
    throw new Error("LIMETRY_MCP_PUBLIC_URL is required")
  }
  if (!oauthSigningSecret) {
    throw new Error("LIMETRY_MCP_OAUTH_SIGNING_SECRET is required")
  }
  const anthropicClientId = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_ID?.trim()
  const anthropicClientSecret = process.env.LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET?.trim()
  return {
    publicBaseUrl,
    oauthSigningSecret,
    limetryBaseUrl: process.env.LIMETRY_BASE_URL,
    anthropicClient: anthropicClientId && anthropicClientSecret
      ? { clientId: anthropicClientId, clientSecret: anthropicClientSecret }
      : undefined,
    serviceDocumentationUrl: process.env.LIMETRY_MCP_DOCS_URL,
  }
}

/**
 * Lazily builds and caches the Hono → API Gateway proxy handler after preflight.
 *
 * @returns Configured Lambda handler.
 */
async function resolveHandler(): Promise<ProxyHandler> {
  if (cachedHandler) {
    return cachedHandler
  }
  if (!initPromise) {
    initPromise = (async () => {
      const options = resolveAppOptions()
      await runMcpHttpPreflight(options)
      const app = createLimetryMcpHttpApp(options)
      cachedApp = app
      cachedHandler = handle(app) as unknown as ProxyHandler
      return cachedHandler
    })()
  }
  return initPromise
}

/**
 * Lambda entry for the remote Limetry MCP HTTP API.
 *
 * @param event - API Gateway HTTP API event.
 * @param context - Lambda context.
 * @returns Proxy result.
 */
export async function handler(
  event: APIGatewayProxyEventV2,
  context: Context,
): Promise<APIGatewayProxyStructuredResultV2> {
  const resolved = await resolveHandler()
  return resolved(event, context)
}

/**
 * Test helper: returns the warm Hono app when the Lambda handler has run.
 *
 * @returns Cached app or undefined.
 */
export function getCachedMcpApp(): Hono<{ Variables: { parsedBody?: unknown } }> | undefined {
  return cachedApp
}
