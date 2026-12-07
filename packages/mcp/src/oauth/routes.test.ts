/**
 * Unit/e2e coverage for Hono OAuth AS routes.
 */

import pkceChallenge from "pkce-challenge"
import { describe, expect, it } from "vitest"

import { createLimetryMcpHttpApp } from "../create-http-app.js"

function createApp() {
  return createLimetryMcpHttpApp({
    publicBaseUrl: "https://mcp.example.test",
    oauthSigningSecret: "test-secret",
    limetryBaseUrl: "https://api.example.test",
    anthropicClient: {
      clientId: "anthropic-client",
      clientSecret: "anthropic-secret",
    },
    serviceDocumentationUrl: "https://limetry.org/docs/mcp",
  })
}

async function request(
  app: ReturnType<typeof createApp>,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (!headers.has("host")) {
    headers.set("host", "mcp.example.test")
  }
  return app.request(path, { ...init, headers })
}

describe("OAuth Hono routes", () => {
  const app = createApp()

  it("serves protected resource metadata under the mcp path", async () => {
    const res = await request(app, "/.well-known/oauth-protected-resource/mcp")
    expect(res.status).toBe(200)
    const body = await res.json() as Record<string, unknown>
    expect(body.resource).toBe("https://mcp.example.test/mcp")
    expect(body.authorization_servers).toEqual(["https://mcp.example.test/"])
    expect(body.scopes_supported).toEqual(["mcp:tools"])
  })

  it("redirects /authorize to the consent form for a seeded client", async () => {
    const res = await request(
      app,
      "/authorize?response_type=code&client_id=anthropic-client"
      + "&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback"
      + "&code_challenge=challenge&code_challenge_method=S256&state=abc&scope=mcp%3Atools",
      { redirect: "manual" },
    )
    expect(res.status).toBe(302)
    const location = res.headers.get("location")
    expect(location).toContain("/authorize/consent?")
    expect(location).toContain("client_id=anthropic-client")
    expect(location).toContain("state=abc")
  })

  it("rejects /authorize for unknown clients with OAuth JSON", async () => {
    const res = await request(
      app,
      "/authorize?response_type=code&client_id=missing"
      + "&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback"
      + "&code_challenge=challenge&code_challenge_method=S256",
    )
    expect(res.status).toBe(400)
    const body = await res.json() as { error: string }
    expect(body.error).toBe("invalid_client")
  })

  it("exchanges an authorization code at /token with PKCE", async () => {
    const pkce = await pkceChallenge()
    const consent = await request(app, "/authorize/consent", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: "anthropic-client",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_challenge: pkce.code_challenge,
        state: "tok",
        limetry_token: "limetry_token_exchange",
      }),
      redirect: "manual",
    })
    expect([302, 303]).toContain(consent.status)
    const code = new URL(consent.headers.get("location")!).searchParams.get("code")
    expect(code).toBeTruthy()

    const tokenRes = await request(app, "/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code!,
        code_verifier: pkce.code_verifier,
        client_id: "anthropic-client",
        client_secret: "anthropic-secret",
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      }),
    })
    expect(tokenRes.status).toBe(200)
    const tokens = await tokenRes.json() as {
      access_token: string
      token_type: string
      scope: string
    }
    expect(tokens.token_type).toBe("bearer")
    expect(tokens.scope).toContain("mcp:tools")
    expect(tokens.access_token.length).toBeGreaterThan(20)

    const mcpRes = await request(app, "/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "oauth-e2e", version: "0.0.0" },
        },
      }),
    })
    expect(mcpRes.status).not.toBe(401)
    expect(mcpRes.status).toBeLessThan(500)
  })

  it("rejects /token with a bad client secret", async () => {
    const res = await request(app, "/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "x",
        code_verifier: "y",
        client_id: "anthropic-client",
        client_secret: "wrong",
      }),
    })
    expect(res.status).toBe(400)
    const body = await res.json() as { error: string }
    expect(body.error).toBe("invalid_client")
  })

  it("answers OPTIONS /token for browser clients", async () => {
    const res = await request(app, "/token", { method: "OPTIONS" })
    expect(res.status).toBe(204)
    expect(res.headers.get("access-control-allow-origin")).toBe("*")
  })

  it("rejects unsupported grant types", async () => {
    const res = await request(app, "/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "anthropic-client",
        client_secret: "anthropic-secret",
      }),
    })
    expect(res.status).toBe(400)
    const body = await res.json() as { error: string }
    expect(body.error).toBe("unsupported_grant_type")
  })
})
