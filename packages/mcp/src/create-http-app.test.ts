/**
 * HTTP smoke tests for remote MCP discovery + health.
 */

import { createServer } from "node:http"

import { getRequestListener } from "@hono/node-server"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createLimetryMcpHttpApp } from "./create-http-app.js"

function createApp() {
  return createLimetryMcpHttpApp({
    publicBaseUrl: "https://mcp.example.test",
    oauthSigningSecret: "test-secret",
    limetryBaseUrl: "https://api.example.test",
    anthropicClient: {
      clientId: "anthropic-client",
      clientSecret: "anthropic-secret",
    },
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

describe("createLimetryMcpHttpApp", () => {
  const app = createApp()

  it("serves health", async () => {
    const res = await request(app, "/health")
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({ ok: true, service: "limetry-mcp" })
  })

  it("advertises OAuth authorization server metadata", async () => {
    const res = await request(app, "/.well-known/oauth-authorization-server")
    expect(res.status).toBe(200)
    const body = await res.json() as Record<string, unknown>
    expect(String(body.issuer).replace(/\/$/, "")).toBe("https://mcp.example.test")
    expect(String(body.authorization_endpoint)).toContain("/authorize")
    expect(String(body.token_endpoint)).toContain("/token")
  })

  it("requires auth on /mcp", async () => {
    const res = await request(app, "/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "initialize", id: 1, params: {} }),
    })
    expect(res.status).toBe(401)
  })

  describe("node-server listener", () => {
    let base = ""
    let server: ReturnType<typeof createServer>

    beforeAll(async () => {
      server = createServer(getRequestListener(app.fetch))
      await new Promise<void>((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve())
      })
      const address = server.address()
      if (!address || typeof address === "string") {
        throw new Error("failed to bind node-server test listener")
      }
      base = `http://127.0.0.1:${address.port}`
    })

    afterAll(async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    })

    it("returns 401 for unauthorized /mcp through getRequestListener", async () => {
      const res = await fetch(`${base}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method: "initialize", id: 1, params: {} }),
      })
      expect(res.status).toBe(401)
      expect(res.headers.get("www-authenticate")).toMatch(/Bearer/i)
    })
  })

  it("renders consent page", async () => {
    const res = await request(
      app,
      "/authorize/consent?client_id=anthropic-client&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&code_challenge=abc",
    )
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain("Connect Limetry")
    expect(html).toContain('name="limetry_token"')
  })

  it("serves branded index documentation landing", async () => {
    const res = await request(app, "/")
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain("Limetry MCP")
    expect(html).toContain("/mcp")
    expect(html).toContain("MCP playground")
    expect(html).toContain("pg-connect")
  })

  it("rejects consent for unknown clients", async () => {
    const body = new URLSearchParams({
      client_id: "missing",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_challenge: "abc",
      limetry_token: "limetry_test",
    })
    const res = await request(app, "/authorize/consent", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    })
    expect(res.status).toBe(400)
    await expect(res.text()).resolves.toContain("Unknown OAuth client")
  })

  it("completes consent and redirects with auth code", async () => {
    const body = new URLSearchParams({
      client_id: "anthropic-client",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_challenge: "challenge",
      state: "s1",
      limetry_token: "limetry_live_key",
    })
    const res = await request(app, "/authorize/consent", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      redirect: "manual",
    })
    expect([302, 303]).toContain(res.status)
    const location = res.headers.get("location")
    expect(location).toBeTruthy()
    const redirect = new URL(location!)
    expect(redirect.origin + redirect.pathname).toBe(
      "https://claude.ai/api/mcp/auth_callback",
    )
    expect(redirect.searchParams.get("code")).toBeTruthy()
    expect(redirect.searchParams.get("state")).toBe("s1")
  })

  it("returns 401 for GET /mcp without auth", async () => {
    const res = await request(app, "/mcp", { method: "GET" })
    expect(res.status).toBe(401)
  })

  it("returns 405 for authenticated GET/DELETE /mcp", async () => {
    const headers = { Authorization: "Bearer limetry_static_smoke_key" }
    const getRes = await request(app, "/mcp", { method: "GET", headers })
    expect(getRes.status).toBe(405)
    const delRes = await request(app, "/mcp", { method: "DELETE", headers })
    expect(delRes.status).toBe(405)
  })

  it("accepts authenticated initialize POST on /mcp", async () => {
    const res = await request(app, "/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer limetry_static_smoke_key",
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
          clientInfo: { name: "smoke", version: "0.0.0" },
        },
      }),
    })
    expect(res.status).not.toBe(401)
    expect(res.status).toBeLessThan(500)
  })
})
