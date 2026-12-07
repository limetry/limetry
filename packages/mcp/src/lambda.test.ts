/**
 * Unit tests for the Lambda adapter option resolution and handler wiring.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("lambda handler", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("requires public URL and OAuth signing secret", async () => {
    vi.stubEnv("LIMETRY_MCP_PUBLIC_URL", "")
    vi.stubEnv("LIMETRY_MCP_OAUTH_SIGNING_SECRET", "")
    const { handler } = await import("./lambda.js")
    await expect(
      handler({} as never, {} as never),
    ).rejects.toThrow(/LIMETRY_MCP_PUBLIC_URL/)
  })

  it("builds the Hono handler once and reuses the cached app", async () => {
    vi.stubEnv("LIMETRY_MCP_PUBLIC_URL", "https://mcp.example.test")
    vi.stubEnv("LIMETRY_MCP_OAUTH_SIGNING_SECRET", "signing-secret")
    vi.stubEnv("LIMETRY_BASE_URL", "https://api.example.test")
    vi.stubEnv("LIMETRY_MCP_ANTHROPIC_CLIENT_ID", "cid")
    vi.stubEnv("LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET", "csecret")
    vi.stubEnv("LIMETRY_MCP_DOCS_URL", "https://limetry.org/docs/mcp")

    const mod = await import("./lambda.js")
    const event = {
      version: "2.0",
      routeKey: "GET /health",
      rawPath: "/health",
      rawQueryString: "",
      headers: {
        host: "mcp.example.test",
      },
      requestContext: {
        accountId: "123",
        apiId: "api",
        domainName: "mcp.example.test",
        domainPrefix: "mcp",
        http: {
          method: "GET",
          path: "/health",
          protocol: "HTTP/1.1",
          sourceIp: "127.0.0.1",
          userAgent: "vitest",
        },
        requestId: "req",
        routeKey: "GET /health",
        stage: "$default",
        time: "now",
        timeEpoch: Date.now(),
      },
      isBase64Encoded: false,
    } as never
    const context = {} as never

    const first = await mod.handler(event, context)
    const second = await mod.handler(event, context)

    expect(first.statusCode).toBe(200)
    expect(second.statusCode).toBe(200)
    expect(mod.getCachedMcpApp()).toBeTruthy()
  })
})
