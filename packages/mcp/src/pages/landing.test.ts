/**
 * Unit tests for branded MCP landing HTML.
 */

import { renderToString } from "hono/jsx/dom/server"
import { describe, expect, it } from "vitest"

import { ConsentPage } from "./consent.js"
import { LandingPage } from "./landing.js"

describe("MCP HTML pages", () => {
  it("renders branded landing with shared chrome and playground hooks", async () => {
    const html = await renderToString(LandingPage({
      publicBaseUrl: "https://mcp.example.test",
      mcpPath: "/mcp",
      docsUrl: "https://limetry.org/docs/mcp",
    }) as never)
    expect(html).toContain("Limetry MCP")
    expect(html).toContain("brand-wordmark")
    expect(html).toContain("https://limetry.org/blog")
    expect(html).toContain("https://limetry.org/docs/introduction")
    expect(html).toContain("Cloud →")
    expect(html).not.toContain("mobile-nav-checkbox")
    expect(html).toContain('<button type="button" class="mobile-nav-toggle" popovertarget="limetry-mobile-nav"')
    expect(html).toContain('id="limetry-mobile-nav" popover="auto" class="mobile-nav-panel"')
    expect(html).toContain('aria-label="Primary mobile"')
    expect(html).toContain('aria-label="Toggle navigation"')
    expect(html).toContain("M4 6h16M4 12h16M4 18h16")
    expect(html).toContain("family=Geist")
    expect(html).toContain('@import url("https://fonts.googleapis.com')
    expect(html).not.toContain("@import url(&quot;")
    expect(html).toContain("Evaluate · deny · audit before irreversible tools run")
    expect(html).toContain("Stop irreversible agent")
    expect(html).toContain("Open playground")
    expect(html).toContain("Copyright ©")
    expect(html).toContain("Privacy")
    expect(html).toContain("https://mcp.example.test/mcp")
    expect(html).toContain("pg-connect")
    expect(html).toContain("limetry_evaluate")
    expect(html).toContain("--primary: 160 84% 39%")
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
    expect(html).toContain("brand-wordmark")
  })
})
