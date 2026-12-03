/**
 * HTTP smoke tests for remote MCP discovery + health.
 */

import type { Server } from "node:http"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createLimetryMcpHttpApp } from "./create-http-app.js"

describe("createLimetryMcpHttpApp", () => {
  let server: Server
  let baseUrl: string

  beforeAll(async () => {
    const app = createLimetryMcpHttpApp({
      publicBaseUrl: "https://mcp.example.test",
      oauthSigningSecret: "test-secret",
      limetryBaseUrl: "https://api.example.test",
      anthropicClient: {
        clientId: "anthropic-client",
        clientSecret: "anthropic-secret",
      },
    })
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve())
    })
    const address = server.address()
    if (!address || typeof address === "string") {
      throw new Error("expected TCP listen address")
    }
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  })

  it("serves health", async () => {
    const res = await fetch(`${baseUrl}/health`)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({ ok: true, service: "limetry-mcp" })
  })

  it("advertises OAuth authorization server metadata", async () => {
    const res = await fetch(`${baseUrl}/.well-known/oauth-authorization-server`)
    expect(res.status).toBe(200)
    const body = await res.json() as Record<string, unknown>
    expect(String(body.issuer).replace(/\/$/, "")).toBe("https://mcp.example.test")
    expect(String(body.authorization_endpoint)).toContain("/authorize")
    expect(String(body.token_endpoint)).toContain("/token")
  })

  it("requires auth on /mcp", async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "initialize", id: 1, params: {} }),
    })
    expect(res.status).toBe(401)
  })

  it("renders consent page", async () => {
    const res = await fetch(
      `${baseUrl}/authorize/consent?client_id=anthropic-client&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&code_challenge=abc`,
    )
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain("Connect Limetry")
    expect(html).toContain('name="limetry_token"')
  })
})
