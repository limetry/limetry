/**
 * Express app for remote Streamable HTTP MCP + OAuth discovery (Claude directory).
 *
 * @packageDocumentation
 */

import { resolveLimetryBaseUrl } from "@limetry/sdk"
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js"
import {
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthRouter,
} from "@modelcontextprotocol/sdk/server/auth/router.js"
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js"
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js"
import type { Express, Request, Response } from "express"
import express from "express"

import { createLimetryMcpServer } from "./create-server.js"
import {
  LimetryMcpClientsStore,
  LimetryMcpOAuthProvider,
} from "./oauth/provider.js"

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
 * Builds the remote MCP Express application (`/mcp` + OAuth endpoints).
 *
 * @param options - Public URL, signing secret, optional Anthropic client.
 * @returns Configured Express app.
 */
export function createLimetryMcpHttpApp(options: CreateLimetryMcpHttpAppOptions): Express {
  const publicBaseUrl = options.publicBaseUrl.replace(/\/$/, "")
  const limetryBaseUrl = (options.limetryBaseUrl ?? resolveLimetryBaseUrl()).replace(/\/$/, "")
  const issuerUrl = new URL(publicBaseUrl)
  const mcpPath = "/mcp"
  const resourceServerUrl = new URL(mcpPath, `${publicBaseUrl}/`)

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

  const app = createMcpExpressApp({
    host: "0.0.0.0",
    allowedHosts: [
      issuerUrl.hostname,
      `www.${issuerUrl.hostname}`,
      "localhost",
      "127.0.0.1",
    ],
  })

  app.use(express.urlencoded({ extended: false }))

  app.use(mcpAuthRouter({
    provider,
    issuerUrl,
    baseUrl: issuerUrl,
    resourceServerUrl,
    resourceName: "Limetry",
    scopesSupported: ["mcp:tools"],
    serviceDocumentationUrl: options.serviceDocumentationUrl
      ? new URL(options.serviceDocumentationUrl)
      : new URL("https://limetry.org/docs/mcp"),
  }))

  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(resourceServerUrl)

  app.get("/authorize/consent", (req, res) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === "string") {
        params.set(key, value)
      }
    }
    res.type("html").send(renderConsentHtml(params.toString()))
  })

  app.post("/authorize/consent", async (req, res) => {
    try {
      const clientId = String(req.body.client_id ?? "")
      const redirectUri = String(req.body.redirect_uri ?? "")
      const codeChallenge = String(req.body.code_challenge ?? "")
      const state = req.body.state ? String(req.body.state) : undefined
      const scope = req.body.scope ? String(req.body.scope) : undefined
      const resource = req.body.resource ? String(req.body.resource) : undefined
      const limetryBearer = String(req.body.limetry_token ?? "")

      const client = await clientsStore.getClient(clientId)
      if (!client) {
        res.status(400).type("html").send("<p>Unknown OAuth client. Reconnect from Claude.</p>")
        return
      }

      await provider.completeAuthorization(
        client,
        {
          state,
          scopes: scope ? scope.split(" ").filter(Boolean) : ["mcp:tools"],
          codeChallenge,
          redirectUri,
          resource: resource ? new URL(resource) : undefined,
        },
        limetryBearer,
        res,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : "Authorization failed"
      res.status(400).type("html").send(`<p>${escapeHtml(message)}</p>`)
    }
  })

  const authMiddleware = requireBearerAuth({
    verifier: provider,
    requiredScopes: ["mcp:tools"],
    resourceMetadataUrl,
  })

  const handleMcp = async (req: Request, res: Response): Promise<void> => {
    const auth = (req as Request & { auth?: AuthInfo }).auth
    const limetryBearer = auth?.token
    if (!limetryBearer) {
      res.status(401).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Unauthorized" },
        id: null,
      })
      return
    }

    const server = createLimetryMcpServer({
      apiKey: limetryBearer,
      baseUrl: limetryBaseUrl,
    })
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    })
    try {
      await server.connect(transport)
      await transport.handleRequest(req, res, req.body)
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : "Internal server error",
          },
          id: null,
        })
      }
    } finally {
      res.on("close", () => {
        void transport.close()
        void server.close()
      })
    }
  }

  app.post(mcpPath, authMiddleware, (req, res) => {
    void handleMcp(req, res)
  })
  app.get(mcpPath, authMiddleware, (_req, res) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    })
  })
  app.delete(mcpPath, authMiddleware, (_req, res) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    })
  })

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "limetry-mcp" })
  })

  app.get("/", (_req, res) => {
    res.type("html").send(
      [
        "<!doctype html><html><body>",
        "<h1>Limetry MCP</h1>",
        `<p>Streamable HTTP endpoint: <code>${publicBaseUrl}${mcpPath}</code></p>`,
        "<p>Connect from Claude as a remote MCP connector (OAuth) or with a Bearer API key.</p>",
        `<p><a href="${options.serviceDocumentationUrl ?? "https://limetry.org/docs/mcp"}">Documentation</a></p>`,
        "</body></html>",
      ].join(""),
    )
  })

  return app
}

/**
 * Consent page where the user pastes a Limetry API key.
 *
 * @param query - Original OAuth query string.
 * @returns HTML document.
 */
function renderConsentHtml(query: string): string {
  const params = new URLSearchParams(query)
  const fields = [
    "client_id",
    "redirect_uri",
    "code_challenge",
    "code_challenge_method",
    "state",
    "scope",
    "resource",
    "response_type",
  ]
  const hidden = fields
    .map((name) => {
      const value = params.get(name)
      if (!value) {
        return ""
      }
      return `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}" />`
    })
    .join("\n")

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Connect Limetry</title>
  <style>
    :root { color-scheme: light; font-family: ui-sans-serif, system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f1ea; color: #1a1a1a; }
    main { width: min(28rem, 92vw); background: #fff; border: 1px solid #ddd4c4; border-radius: 12px; padding: 1.5rem; }
    h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
    p { margin: 0 0 1rem; line-height: 1.45; color: #444; }
    label { display: block; font-size: 0.875rem; margin-bottom: 0.35rem; }
    input[type=password] { width: 100%; box-sizing: border-box; padding: 0.65rem 0.75rem; border-radius: 8px; border: 1px solid #ccc; }
    button { margin-top: 1rem; width: 100%; padding: 0.7rem 1rem; border: 0; border-radius: 8px; background: #1a1a1a; color: #fff; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <main>
    <h1>Connect Limetry</h1>
    <p>Paste a Limetry API token from your Cloud portal or OSS server. Claude will use it only for this connection.</p>
    <form method="post" action="/authorize/consent">
      ${hidden}
      <label for="limetry_token">Limetry API token</label>
      <input id="limetry_token" name="limetry_token" type="text" autocomplete="off" spellcheck="false" required placeholder="limetry_…" />
      <button type="submit">Authorize</button>
    </form>
  </main>
</body>
</html>`
}

/**
 * Escapes HTML attribute/text content.
 *
 * @param value - Raw string.
 * @returns Escaped string.
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;")
}
