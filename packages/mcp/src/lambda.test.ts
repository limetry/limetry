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
    vi.doUnmock("@codegenie/serverless-express")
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

  it("builds serverless express once and reuses the cached handler", async () => {
    vi.stubEnv("LIMETRY_MCP_PUBLIC_URL", "https://mcp.example.test")
    vi.stubEnv("LIMETRY_MCP_OAUTH_SIGNING_SECRET", "signing-secret")
    vi.stubEnv("LIMETRY_BASE_URL", "https://api.example.test")
    vi.stubEnv("LIMETRY_MCP_ANTHROPIC_CLIENT_ID", "cid")
    vi.stubEnv("LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET", "csecret")
    vi.stubEnv("LIMETRY_MCP_DOCS_URL", "https://limetry.org/docs/mcp")

    const proxy = vi.fn(async () => ({ statusCode: 200, body: "ok" }))
    const configure = vi.fn(() => proxy)
    vi.doMock("@codegenie/serverless-express", () => ({
      configure,
      default: configure,
    }))

    const mod = await import("./lambda.js")
    const event = { rawPath: "/health" } as never
    const context = {} as never

    await expect(mod.handler(event, context)).resolves.toEqual({
      statusCode: 200,
      body: "ok",
    })
    await expect(mod.handler(event, context)).resolves.toEqual({
      statusCode: 200,
      body: "ok",
    })

    expect(configure).toHaveBeenCalledOnce()
    expect(proxy).toHaveBeenCalledTimes(2)
    expect(mod.getCachedMcpApp()).toBeTruthy()
  })
})
