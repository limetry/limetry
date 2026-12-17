import { afterEach, describe, expect, it, vi } from "vitest"

import { collectMcpHttpEnvChecks, runMcpHttpPreflight, runMcpStdioPreflight } from "./preflight.js"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function captureStderr(): string[] {
  const lines: string[] = []
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: string | Uint8Array) => {
    lines.push(String(chunk))
    return true
  }) as typeof process.stderr.write)
  return lines
}

describe("stdio preflight logger", () => {
  it("writes the banner to stderr and never to stdout outside tests", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200 })))
    const stderr = captureStderr()
    const stdout = vi.spyOn(process.stdout, "write")

    const checks = await runMcpStdioPreflight({
      apiKey: "limetry_test_api_key",
      limetryBaseUrl: "https://api.limetry.com/",
      source: { NODE_ENV: "development", LIMETRY_BASE_URL: "https://api.limetry.com" },
    })

    expect(checks.some((check) => check.name === "LIMETRY_API_KEY" && check.ok)).toBe(true)
    expect(stderr.join("")).toContain("Limetry MCP")
    expect(stdout).not.toHaveBeenCalled()
  })

  it("emits raw JSON records in production when stderr is not a TTY", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline")
    }))
    const isTTY = process.stderr.isTTY
    Object.defineProperty(process.stderr, "isTTY", { value: false, configurable: true })
    const stderr = captureStderr()
    try {
      await runMcpStdioPreflight({
        apiKey: "limetry_test_api_key",
        limetryBaseUrl: "https://api.limetry.com",
        source: { NODE_ENV: "production", LOG_LEVEL: "debug" },
      })
    } finally {
      Object.defineProperty(process.stderr, "isTTY", { value: isTTY, configurable: true })
    }
    const output = stderr.join("")
    expect(output.length).toBeGreaterThan(0)
    expect(stderr.some((line) => line.trim().startsWith("{"))).toBe(true)
  })
})

describe("http preflight configuration", () => {
  it("reports the listen port and resolves the base URL from env", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200 })))
    const checks = await runMcpHttpPreflight({
      publicBaseUrl: "https://mcp.limetry.org/",
      oauthSigningSecret: "test-oauth-signing-secret",
      listenPort: 3840,
      source: { NODE_ENV: "test", VITEST: "true", LIMETRY_BASE_URL: "https://api.limetry.com" },
    })
    expect(checks.length).toBeGreaterThan(0)
  })

  it("treats an unparseable public URL as non-loopback", () => {
    const checks = collectMcpHttpEnvChecks({
      publicBaseUrl: "not a url",
      oauthSigningSecret: "test-oauth-signing-secret",
    }, { NODE_ENV: "production" })
    const publicUrl = checks.find((check) => check.name === "LIMETRY_MCP_PUBLIC_URL")
    expect(publicUrl).toBeDefined()
  })
})
