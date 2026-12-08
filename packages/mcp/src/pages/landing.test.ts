/**
 * Unit tests for branded MCP landing HTML.
 */

import { renderToString } from "hono/jsx/dom/server"
import { describe, expect, it } from "vitest"

import { ConsentPage } from "./consent.js"
import { LandingPage } from "./landing.js"

describe("MCP HTML pages", () => {
  it("renders branded landing with playground hooks", async () => {
    const html = await renderToString(LandingPage({
      publicBaseUrl: "https://mcp.example.test",
      mcpPath: "/mcp",
      docsUrl: "https://limetry.org/docs/mcp",
    }) as never)
    expect(html).toContain("Limetry MCP")
    expect(html).toContain("https://mcp.example.test/mcp")
    expect(html).toContain("pg-connect")
    expect(html).toContain("limetry_evaluate")
    expect(html).toContain("--primary: #10b981")
  })

  it("renders consent form with hidden OAuth fields", async () => {
    const query = new URLSearchParams({
      client_id: "anthropic-client",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      code_challenge: "abc",
      state: "s1",
    }).toString()
    const html = await renderToString(ConsentPage({ query }) as never)
    expect(html).toContain("Connect Limetry")
    expect(html).toContain('name="limetry_token"')
    expect(html).toContain('name="client_id"')
    expect(html).toContain("anthropic-client")
  })
})
