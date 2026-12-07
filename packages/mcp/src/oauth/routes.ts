/**
 * Hono OAuth Authorization Server routes for Limetry MCP.
 *
 * @packageDocumentation
 */

import type { OAuthClientInformationFull, OAuthMetadata } from "@modelcontextprotocol/server"
import {
  getOAuthProtectedResourceMetadataUrl,
  OAuthError,
  OAuthErrorCode,
} from "@modelcontextprotocol/server"
import type { Context, Hono } from "hono"
import { renderToString } from "hono/jsx/dom/server"
import { verifyChallenge } from "pkce-challenge"
import { z } from "zod"

import { ConsentPage } from "../pages/consent.js"
import type { LimetryMcpOAuthProvider } from "./provider.js"

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

const ClientAuthorizationParamsSchema = z.object({
  client_id: z.string(),
  redirect_uri: z.string().optional().refine(
    (value) => value === undefined || URL.canParse(value),
    { message: "redirect_uri must be a valid URL" },
  ),
})

const RequestAuthorizationParamsSchema = z.object({
  response_type: z.literal("code"),
  code_challenge: z.string(),
  code_challenge_method: z.literal("S256").optional(),
  scope: z.string().optional(),
  state: z.string().optional(),
  resource: z.string().url().optional(),
})

const TokenRequestSchema = z.object({
  grant_type: z.string(),
})

const AuthorizationCodeGrantSchema = z.object({
  code: z.string(),
  code_verifier: z.string(),
  redirect_uri: z.string().optional(),
  resource: z.string().url().optional(),
  client_id: z.string().optional(),
  client_secret: z.string().optional(),
})

/**
 * Options for mounting OAuth AS routes.
 */
export type MountOAuthRoutesOptions = {
  provider: LimetryMcpOAuthProvider
  issuerUrl: URL
  resourceServerUrl: URL
  serviceDocumentationUrl: URL
  scopesSupported: string[]
  resourceName: string
}

/**
 * Builds RFC 8414 authorization server metadata.
 *
 * @param options - Issuer and endpoint configuration.
 * @returns OAuth metadata document.
 */
export function createLimetryOAuthMetadata(options: MountOAuthRoutesOptions): OAuthMetadata {
  const { issuerUrl } = options
  return {
    issuer: issuerUrl.href,
    service_documentation: options.serviceDocumentationUrl.href,
    authorization_endpoint: new URL("/authorize", issuerUrl).href,
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint: new URL("/token", issuerUrl).href,
    token_endpoint_auth_methods_supported: ["client_secret_post", "none"],
    grant_types_supported: ["authorization_code"],
    scopes_supported: options.scopesSupported,
  }
}

/**
 * Mounts discovery, authorize, token, and consent routes on a Hono app.
 *
 * @param app - Hono application.
 * @param options - Provider and public URL configuration.
 * @returns Protected resource metadata URL for bearer challenges.
 */
export function mountOAuthRoutes(app: Hono<{ Variables: { parsedBody?: unknown } }>, options: MountOAuthRoutesOptions): string {
  const oauthMetadata = createLimetryOAuthMetadata(options)
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(options.resourceServerUrl)
  const rsPath = new URL(options.resourceServerUrl.href).pathname
  const protectedResourcePath = `/.well-known/oauth-protected-resource${rsPath === "/" ? "" : rsPath}`

  app.get("/.well-known/oauth-authorization-server", (c) => {
    return c.json(oauthMetadata)
  })

  app.get(protectedResourcePath, (c) => {
    return c.json({
      resource: options.resourceServerUrl.href,
      authorization_servers: [oauthMetadata.issuer],
      scopes_supported: options.scopesSupported,
      resource_name: options.resourceName,
      resource_documentation: options.serviceDocumentationUrl.href,
    })
  })

  app.on(["GET", "POST"], "/authorize", async (c) => {
    c.header("Cache-Control", "no-store")
    const params = c.req.method === "POST"
      ? await c.req.parseBody()
      : c.req.query()
    const flat = flattenParams(params)

    let clientId: string
    let redirectUri: string
    let client: OAuthClientInformationFull
    try {
      const parsed = ClientAuthorizationParamsSchema.safeParse(flat)
      if (!parsed.success) {
        throw new OAuthError(OAuthErrorCode.InvalidRequest, parsed.error.message)
      }
      clientId = parsed.data.client_id
      const found = await options.provider.clientsStore.getClient(clientId)
      if (!found) {
        throw new OAuthError(OAuthErrorCode.InvalidClient, "Invalid client_id")
      }
      client = found
      if (parsed.data.redirect_uri !== undefined) {
        if (!client.redirect_uris.some((registered) => redirectUriMatches(parsed.data.redirect_uri!, registered))) {
          throw new OAuthError(OAuthErrorCode.InvalidRequest, "Unregistered redirect_uri")
        }
        redirectUri = parsed.data.redirect_uri
      } else if (client.redirect_uris.length === 1) {
        redirectUri = client.redirect_uris[0]!
      } else {
        throw new OAuthError(
          OAuthErrorCode.InvalidRequest,
          "redirect_uri must be specified when client has multiple registered URIs",
        )
      }
    } catch (error) {
      return oauthErrorResponse(c, error)
    }

    let state: string | undefined
    try {
      const parsed = RequestAuthorizationParamsSchema.safeParse({
        ...flat,
        response_type: flat.response_type ?? "code",
        code_challenge_method: flat.code_challenge_method ?? "S256",
      })
      if (!parsed.success) {
        throw new OAuthError(OAuthErrorCode.InvalidRequest, parsed.error.message)
      }
      state = parsed.data.state
      const consentPath = await options.provider.authorize(client, {
        state,
        scopes: parsed.data.scope ? parsed.data.scope.split(" ").filter(Boolean) : [],
        redirectUri,
        codeChallenge: parsed.data.code_challenge,
        resource: parsed.data.resource ? new URL(parsed.data.resource) : undefined,
      })
      return c.redirect(consentPath, 302)
    } catch (error) {
      if (error instanceof OAuthError) {
        return c.redirect(createErrorRedirect(redirectUri, error, state), 302)
      }
      const serverError = new OAuthError(OAuthErrorCode.ServerError, "Internal Server Error")
      return c.redirect(createErrorRedirect(redirectUri, serverError, state), 302)
    }
  })

  app.get("/authorize/consent", async (c) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(c.req.query())) {
      if (typeof value === "string") {
        query.set(key, value)
      }
    }
    const markup = await renderToString(ConsentPage({ query: query.toString() }) as never)
    return c.html(`<!doctype html>${markup}`)
  })

  app.post("/authorize/consent", async (c) => {
    try {
      const body = flattenParams(await c.req.parseBody())
      const clientId = String(body.client_id ?? "")
      const redirectUri = String(body.redirect_uri ?? "")
      const codeChallenge = String(body.code_challenge ?? "")
      const state = body.state ? String(body.state) : undefined
      const scope = body.scope ? String(body.scope) : undefined
      const resource = body.resource ? String(body.resource) : undefined
      const limetryBearer = String(body.limetry_token ?? "")

      const client = await options.provider.clientsStore.getClient(clientId)
      if (!client) {
        return c.html("<p>Unknown OAuth client. Reconnect from Claude.</p>", 400)
      }

      const location = await options.provider.completeAuthorization(
        client,
        {
          state,
          scopes: scope ? scope.split(" ").filter(Boolean) : ["mcp:tools"],
          codeChallenge,
          redirectUri,
          resource: resource ? new URL(resource) : undefined,
        },
        limetryBearer,
      )
      return c.redirect(location, 302)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Authorization failed"
      return c.html(`<p>${escapeHtml(message)}</p>`, 400)
    }
  })

  app.post("/token", async (c) => {
    c.header("Cache-Control", "no-store")
    c.header("Access-Control-Allow-Origin", "*")
    try {
      const body = flattenParams(await c.req.parseBody())
      const parsedGrant = TokenRequestSchema.safeParse(body)
      if (!parsedGrant.success) {
        throw new OAuthError(OAuthErrorCode.InvalidRequest, parsedGrant.error.message)
      }

      const client = await authenticateClient(options.provider, body)
      if (parsedGrant.data.grant_type !== "authorization_code") {
        throw new OAuthError(
          OAuthErrorCode.UnsupportedGrantType,
          "The grant type is not supported by this authorization server.",
        )
      }

      const parsed = AuthorizationCodeGrantSchema.safeParse(body)
      if (!parsed.success) {
        throw new OAuthError(OAuthErrorCode.InvalidRequest, parsed.error.message)
      }

      const codeChallenge = await options.provider.challengeForAuthorizationCode(client, parsed.data.code)
      if (!(await verifyChallenge(parsed.data.code_verifier, codeChallenge))) {
        throw new OAuthError(OAuthErrorCode.InvalidGrant, "code_verifier does not match the challenge")
      }

      const tokens = await options.provider.exchangeAuthorizationCode(client, parsed.data.code)
      return c.json(tokens)
    } catch (error) {
      return oauthErrorResponse(c, error)
    }
  })

  app.options("/token", (c) => {
    c.header("Access-Control-Allow-Origin", "*")
    c.header("Access-Control-Allow-Methods", "POST, OPTIONS")
    c.header("Access-Control-Allow-Headers", "content-type, authorization")
    return c.body(null, 204)
  })

  return resourceMetadataUrl
}

/**
 * Authenticates a confidential or public client from token form fields.
 *
 * @param provider - OAuth provider with clients store.
 * @param body - Form fields.
 * @returns Registered client.
 */
async function authenticateClient(
  provider: LimetryMcpOAuthProvider,
  body: Record<string, string>,
): Promise<OAuthClientInformationFull> {
  const clientId = body.client_id
  if (!clientId) {
    throw new OAuthError(OAuthErrorCode.InvalidClient, "Missing client_id")
  }
  const client = await provider.clientsStore.getClient(clientId)
  if (!client) {
    throw new OAuthError(OAuthErrorCode.InvalidClient, "Unknown client_id")
  }
  if (client.client_secret) {
    if (body.client_secret !== client.client_secret) {
      throw new OAuthError(OAuthErrorCode.InvalidClient, "Invalid client credentials")
    }
  }
  return client
}

/**
 * Flattens Hono parseBody / query values into string maps.
 *
 * @param params - Raw params.
 * @returns String record.
 */
function flattenParams(params: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      out[key] = value
    } else if (typeof value === "number" || typeof value === "boolean") {
      out[key] = String(value)
    }
  }
  return out
}

/**
 * Validates redirect_uri with RFC 8252 loopback port relaxation.
 *
 * @param requested - Requested redirect URI.
 * @param registered - Registered redirect URI.
 * @returns Whether they match.
 */
function redirectUriMatches(requested: string, registered: string): boolean {
  if (requested === registered) {
    return true
  }
  let req: URL
  let reg: URL
  try {
    req = new URL(requested)
    reg = new URL(registered)
  } catch {
    return false
  }
  if (!LOOPBACK_HOSTS.has(req.hostname) || !LOOPBACK_HOSTS.has(reg.hostname)) {
    return false
  }
  return req.protocol === reg.protocol
    && req.hostname === reg.hostname
    && req.pathname === reg.pathname
    && req.search === reg.search
}

/**
 * Builds an OAuth error redirect URL.
 *
 * @param redirectUri - Client redirect URI.
 * @param error - OAuth error.
 * @param state - Optional state.
 * @returns Redirect href.
 */
function createErrorRedirect(redirectUri: string, error: OAuthError, state?: string): string {
  const errorUrl = new URL(redirectUri)
  errorUrl.searchParams.set("error", error.code)
  errorUrl.searchParams.set("error_description", error.message)
  if (error.errorUri) {
    errorUrl.searchParams.set("error_uri", error.errorUri)
  }
  if (state) {
    errorUrl.searchParams.set("state", state)
  }
  return errorUrl.href
}

/**
 * Maps an OAuth error to a JSON response.
 *
 * @param c - Hono context.
 * @param error - Thrown value.
 * @returns JSON response.
 */
function oauthErrorResponse(c: Context, error: unknown): Response {
  if (error instanceof OAuthError) {
    const status = error.code === OAuthErrorCode.ServerError ? 500 : 400
    return c.json(error.toResponseObject(), status)
  }
  const serverError = new OAuthError(OAuthErrorCode.ServerError, "Internal Server Error")
  return c.json(serverError.toResponseObject(), 500)
}

/**
 * Escapes HTML text content.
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
