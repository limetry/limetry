/**
 * Hono app for remote Streamable HTTP MCP + OAuth discovery (Claude directory).
 *
 * @packageDocumentation
 */

import { resolveLimetryBaseUrl } from "@limetry/sdk"
import { createMcpHonoApp } from "@modelcontextprotocol/hono"
import type { OAuthClientInformationFull } from "@modelcontextprotocol/server"
import {
  createMcpHandler,
  requireBearerAuth,
} from "@modelcontextprotocol/server"
import type { Hono } from "hono"
import { renderToString } from "hono/jsx/dom/server"

import { createLimetryMcpServer } from "./create-server.js"
import {
  LimetryMcpClientsStore,
  LimetryMcpOAuthProvider,
} from "./oauth/provider.js"
import { mountOAuthRoutes } from "./oauth/routes.js"
import { LandingPage } from "./pages/landing.js"

type McpHonoEnv = {
  Variables: {
    parsedBody?: unknown
  }
}

type BearerAuthInfo = {
  token: string
}

/**
 * Narrows requireBearerAuth success values without `instanceof Response`.
 * Node's fetch realm and `@hono/node-server` do not share one Response constructor.
 */
function isBearerAuthInfo(value: unknown): value is BearerAuthInfo {
  return (
    typeof value === "object"
    && value !== null
    && "token" in value
    && typeof (value as BearerAuthInfo).token === "string"
  )
}

/**
 * Options for {@link createLimetryMcpHttpApp}.
 */
export type CreateLimetryMcpHttpAppOptions = {
  /**
   * Public HTTPS origin of this MCP host (no trailing slash), e.g. `https://mcp.limetry.org`.
   */
  publicBaseUrl: string
  /**
   * Upstream Limetry API origin. Defaults to {@link resolveLimetryBaseUrl}.
   */
  limetryBaseUrl?: string
  /**
   * HMAC secret for OAuth codes/tokens. Required for remote auth.
   */
  oauthSigningSecret: string
  /**
   * Optional Anthropic-held OAuth client for Claude directory.
   */
  anthropicClient?: {
    clientId: string
    clientSecret: string
  }
  /**
   * Docs URL advertised in OAuth metadata.
   */
  serviceDocumentationUrl?: string
}

/**
 * Builds the remote MCP Hono application (`/mcp` + OAuth + branded landing).
 *
 * @param options - Public URL, signing secret, optional Anthropic client.
 * @returns Configured Hono app.
 */
export function createLimetryMcpHttpApp(options: CreateLimetryMcpHttpAppOptions): Hono<McpHonoEnv> {
  const publicBaseUrl = options.publicBaseUrl.replace(/\/$/, "")
  const limetryBaseUrl = (options.limetryBaseUrl ?? resolveLimetryBaseUrl()).replace(/\/$/, "")
  const issuerUrl = new URL(publicBaseUrl)
  const mcpPath = "/mcp"
  const resourceServerUrl = new URL(mcpPath, `${publicBaseUrl}/`)
  const docsUrl = options.serviceDocumentationUrl ?? "https://limetry.org/docs/mcp"

  const seedClients: OAuthClientInformationFull[] = []
  if (options.anthropicClient) {
    seedClients.push({
      client_id: options.anthropicClient.clientId,
      client_secret: options.anthropicClient.clientSecret,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_secret_expires_at: 0,
      redirect_uris: [
        "https://claude.ai/api/mcp/auth_callback",
        "https://claude.com/api/mcp/auth_callback",
      ],
      token_endpoint_auth_method: "client_secret_post",
      grant_types: ["authorization_code"],
      response_types: ["code"],
      client_name: "Claude",
    })
  }

  const clientsStore = new LimetryMcpClientsStore(seedClients)
  const provider = new LimetryMcpOAuthProvider(
    { signingSecret: options.oauthSigningSecret },
    clientsStore,
  )

  const app = createMcpHonoApp({
    host: "0.0.0.0",
    allowedHosts: [
      issuerUrl.hostname,
      `www.${issuerUrl.hostname}`,
      "localhost",
      "127.0.0.1",
    ],
  }) as unknown as Hono<McpHonoEnv>

  const resourceMetadataUrl = mountOAuthRoutes(app, {
    provider,
    issuerUrl,
    resourceServerUrl,
    serviceDocumentationUrl: new URL(docsUrl),
    scopesSupported: ["mcp:tools"],
    resourceName: "Limetry",
  })

  const authGate = requireBearerAuth({
    verifier: provider,
    requiredScopes: ["mcp:tools"],
    resourceMetadataUrl,
  })

  const mcpHandler = createMcpHandler(
    (ctx) => {
      const apiKey = ctx.authInfo?.token
      if (!apiKey) {
        throw new Error("Missing Limetry API credentials")
      }
      return createLimetryMcpServer({
        apiKey,
        baseUrl: limetryBaseUrl,
      })
    },
    { legacy: "stateless" },
  )

  app.all(mcpPath, async (c) => {
    const auth = await authGate(c.req.raw)
    if (!isBearerAuthInfo(auth)) {
      return auth
    }
    return mcpHandler.fetch(c.req.raw, {
      authInfo: auth,
      parsedBody: c.get("parsedBody"),
    })
  })

  app.get("/health", (c) => c.json({ ok: true, service: "limetry-mcp" }))

  app.get("/", async (c) => {
    const page = LandingPage({
      publicBaseUrl,
      mcpPath,
      docsUrl,
    })
    const markup = await renderToString(page as never)
    return c.html(`<!doctype html>${markup}`)
  })

  return app
}
