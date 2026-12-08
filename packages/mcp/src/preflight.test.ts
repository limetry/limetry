/**
 * Unit tests for MCP preflight env checks.
 */

import { describe, expect, it, vi } from "vitest"

import {
  collectMcpHttpEnvChecks,
  collectMcpStdioEnvChecks,
  runMcpHttpPreflight,
  runMcpStdioPreflight,
} from "./preflight.js"

describe("Limetry MCP preflight", () => {
  it("requires public URL and OAuth secret for HTTP hosts", () => {
    const names = collectMcpHttpEnvChecks({
      publicBaseUrl: "https://mcp.limetry.org",
      oauthSigningSecret: "test-oauth-signing-secret",
      limetryBaseUrl: "https://api.limetry.com",
    }, { NODE_ENV: "test" }).map((check) => check.name)

    expect(names).toEqual([
      "LIMETRY_MCP_PUBLIC_URL",
      "LIMETRY_MCP_OAUTH_SIGNING_SECRET",
      "LIMETRY_BASE_URL",
      "LIMETRY_MCP_ANTHROPIC_CLIENT_ID",
      "LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET",
      "LIMETRY_MCP_DOCS_URL",
    ])
    expect(names).not.toContain("DATABASE_URL")
    expect(names).not.toContain("JWT_SECRET")
  })

  it("rejects loopback public URLs in production", () => {
    const publicUrl = collectMcpHttpEnvChecks({
      publicBaseUrl: "http://localhost:3840",
      oauthSigningSecret: "test-oauth-signing-secret",
    }, { NODE_ENV: "production" }).find((check) => check.name === "LIMETRY_MCP_PUBLIC_URL")

    expect(publicUrl?.ok).toBe(false)
    expect(publicUrl?.required).toBe(true)
  })

  it("flags a partial Anthropic client pair", () => {
    const checks = collectMcpHttpEnvChecks({
      publicBaseUrl: "https://mcp.limetry.org",
      oauthSigningSecret: "test-oauth-signing-secret",
      anthropicClient: {
        clientId: "anthropic-client",
        clientSecret: "",
      },
    }, { NODE_ENV: "test" })

    expect(checks.find((check) => check.name === "LIMETRY_MCP_ANTHROPIC_CLIENT_ID")?.ok).toBe(false)
    expect(checks.find((check) => check.name === "LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET")?.ok).toBe(false)
  })

  it("requires an API key for stdio and masks it", () => {
    const checks = collectMcpStdioEnvChecks({
      apiKey: "limetry_test_token_value",
      limetryBaseUrl: "https://api.limetry.com",
    }, { NODE_ENV: "test" })

    expect(checks.map((check) => check.name)).toEqual([
      "LIMETRY_API_KEY",
      "LIMETRY_BASE_URL",
    ])
    const apiKey = checks.find((check) => check.name === "LIMETRY_API_KEY")
    expect(apiKey?.ok).toBe(true)
    expect(apiKey?.detail).toBe("••••••••••")
    expect(apiKey?.detail).not.toContain("limetry_test_token_value")
  })

  it("fails hard when HTTP OAuth secret is missing", async () => {
    await expect(runMcpHttpPreflight({
      publicBaseUrl: "https://mcp.limetry.org",
      oauthSigningSecret: "",
      limetryBaseUrl: "https://api.limetry.com",
      source: { NODE_ENV: "test", VITEST: "true" },
    })).rejects.toThrow(/LIMETRY_MCP_OAUTH_SIGNING_SECRET/)
  })

  it("fails hard when stdio API key is missing", async () => {
    await expect(runMcpStdioPreflight({
      apiKey: "",
      limetryBaseUrl: "https://api.limetry.com",
      source: { NODE_ENV: "test", VITEST: "true" },
    })).rejects.toThrow(/LIMETRY_API_KEY/)
  })

  it("passes HTTP preflight when required env is present", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
    })) as typeof fetch
    try {
      const checks = await runMcpHttpPreflight({
        publicBaseUrl: "https://mcp.limetry.org",
        oauthSigningSecret: "test-oauth-signing-secret",
        limetryBaseUrl: "https://api.limetry.com",
        source: { NODE_ENV: "test", VITEST: "true" },
      })
      expect(checks.some((check) => check.name === "LIMETRY_MCP_PUBLIC_URL" && check.ok)).toBe(true)
      expect(checks.some((check) => check.name === "LIMETRY_MCP_OAUTH_SIGNING_SECRET" && check.ok)).toBe(true)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
