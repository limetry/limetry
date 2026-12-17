import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  serveStdio: vi.fn(async () => undefined),
  createLimetryMcpHttpApp: vi.fn(() => ({ fetch: () => new Response("ok") })),
  createLimetryMcpServer: vi.fn(() => ({ server: true })),
  runMcpHttpPreflight: vi.fn(async () => []),
  runMcpStdioPreflight: vi.fn(async () => []),
  loadMonorepoDotenv: vi.fn(),
}))

vi.mock("@hono/node-server", () => ({ serve: mocks.serve }))
vi.mock("@modelcontextprotocol/server/stdio", () => ({ serveStdio: mocks.serveStdio }))
vi.mock("./create-http-app.js", () => ({ createLimetryMcpHttpApp: mocks.createLimetryMcpHttpApp }))
vi.mock("./create-server.js", () => ({ createLimetryMcpServer: mocks.createLimetryMcpServer }))
vi.mock("./preflight.js", () => ({
  runMcpHttpPreflight: mocks.runMcpHttpPreflight,
  runMcpStdioPreflight: mocks.runMcpStdioPreflight,
}))
vi.mock("@limetry/preflight", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadMonorepoDotenv: mocks.loadMonorepoDotenv,
}))

class ExitError extends Error {
  constructor(readonly code: number | undefined) {
    super(`exit ${code}`)
  }
}

const ENV_KEYS = [
  "NODE_ENV",
  "PORT",
  "LIMETRY_MCP_PORT",
  "LIMETRY_MCP_PUBLIC_URL",
  "LIMETRY_MCP_OAUTH_SIGNING_SECRET",
  "LIMETRY_MCP_ANTHROPIC_CLIENT_ID",
  "LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET",
  "LIMETRY_API_KEY",
  "LIMETRY_BEARER_TOKEN",
  "LIMETRY_BASE_URL",
  "AWS_LAMBDA_FUNCTION_NAME",
] as const

let stderr: string[] = []
let stdout: string[] = []

function setEnv(values: Record<string, string>): void {
  for (const key of ENV_KEYS) {
    vi.stubEnv(key, undefined)
  }
  for (const [key, value] of Object.entries(values)) {
    vi.stubEnv(key, value)
  }
}

async function importFresh(path: string): Promise<number | undefined> {
  vi.resetModules()
  try {
    await import(path)
    return undefined
  } catch (error) {
    if (error instanceof ExitError) {
      return error.code
    }
    throw error
  }
}

beforeEach(() => {
  stderr = []
  stdout = []
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new ExitError(code)
  }) as typeof process.exit)
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: string) => {
    stderr.push(String(chunk))
    return true
  }) as typeof process.stderr.write)
  vi.spyOn(process.stdout, "write").mockImplementation(((chunk: string) => {
    stdout.push(String(chunk))
    return true
  }) as typeof process.stdout.write)
  for (const mock of Object.values(mocks)) {
    mock.mockClear()
  }
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("http server entrypoint", () => {
  it("uses a dev signing secret on local loopback and starts serving", async () => {
    setEnv({ NODE_ENV: "development", PORT: "4100" })
    expect(await importFresh("./http-server.js")).toBeUndefined()

    expect(mocks.loadMonorepoDotenv).toHaveBeenCalledWith(expect.objectContaining({ overload: true }))
    expect(mocks.runMcpHttpPreflight).toHaveBeenCalledWith(expect.objectContaining({
      publicBaseUrl: "http://localhost:4100",
      oauthSigningSecret: "dev-only-mcp-oauth-signing-secret",
      anthropicClient: undefined,
      listenPort: 4100,
    }))
    const [options, onListen] = mocks.serve.mock.calls[0] as unknown as [
      { port: number, hostname: string },
      () => void,
    ]
    expect(options).toMatchObject({ port: 4100, hostname: "0.0.0.0" })
    onListen()
    expect(stdout.join("")).toContain("Limetry MCP listening on http://localhost:4100/mcp")
  })

  it("passes the Anthropic client pair and public URL through", async () => {
    setEnv({
      NODE_ENV: "production",
      LIMETRY_MCP_PORT: "3900",
      LIMETRY_MCP_PUBLIC_URL: "https://mcp.limetry.org/",
      LIMETRY_MCP_OAUTH_SIGNING_SECRET: "prod-secret",
      LIMETRY_MCP_ANTHROPIC_CLIENT_ID: "client",
      LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET: "secret",
    })
    expect(await importFresh("./http-server.js")).toBeUndefined()
    expect(mocks.createLimetryMcpHttpApp).toHaveBeenCalledWith(expect.objectContaining({
      publicBaseUrl: "https://mcp.limetry.org/",
      oauthSigningSecret: "prod-secret",
      anthropicClient: { clientId: "client", clientSecret: "secret" },
    }))
    const onListen = (mocks.serve.mock.calls[0] as unknown as [unknown, () => void])[1]
    onListen()
    expect(stdout.join("")).toContain("(https://mcp.limetry.org/mcp)")
  })

  it("exits without a signing secret outside loopback", async () => {
    setEnv({ NODE_ENV: "production", LIMETRY_MCP_PUBLIC_URL: "https://mcp.limetry.org" })
    expect(await importFresh("./http-server.js")).toBe(1)
    expect(stderr.join("")).toContain("LIMETRY_MCP_OAUTH_SIGNING_SECRET is required")
  })

  it("exits without a public URL outside loopback", async () => {
    setEnv({ NODE_ENV: "production", LIMETRY_MCP_OAUTH_SIGNING_SECRET: "s" })
    expect(await importFresh("./http-server.js")).toBe(1)
    expect(stderr.join("")).toContain("LIMETRY_MCP_PUBLIC_URL is required")
  })

  it("treats an unparseable public URL as non-loopback", async () => {
    setEnv({ NODE_ENV: "development", LIMETRY_MCP_PUBLIC_URL: "::not-a-url::" })
    expect(await importFresh("./http-server.js")).toBe(1)
    expect(stderr.join("")).toContain("LIMETRY_MCP_OAUTH_SIGNING_SECRET is required")
  })

  it("exits when preflight fails", async () => {
    setEnv({ NODE_ENV: "development" })
    mocks.runMcpHttpPreflight.mockRejectedValueOnce(new Error("bad config"))
    expect(await importFresh("./http-server.js")).toBe(1)
    expect(stderr.join("")).toContain("Error: bad config")

    mocks.runMcpHttpPreflight.mockRejectedValueOnce("plain")
    expect(await importFresh("./http-server.js")).toBe(1)
    expect(stderr.join("")).toContain("Error: plain")
    expect(mocks.serve).not.toHaveBeenCalled()
  })
})

describe("stdio entrypoint", () => {
  it("runs preflight and serves stdio with the API key", async () => {
    setEnv({ LIMETRY_API_KEY: "limetry_key", LIMETRY_BASE_URL: "https://api.limetry.com" })
    expect(await importFresh("./index.js")).toBeUndefined()
    expect(mocks.runMcpStdioPreflight).toHaveBeenCalledWith({
      apiKey: "limetry_key",
      limetryBaseUrl: expect.stringContaining("api.limetry.com"),
    })
    const factory = (mocks.serveStdio.mock.calls[0] as unknown as [() => unknown])[0]
    expect(factory()).toEqual({ server: true })
    expect(mocks.createLimetryMcpServer).toHaveBeenCalledWith(expect.objectContaining({
      apiKey: "limetry_key",
    }))
  })

  it("falls back to the bearer token, then an empty key", async () => {
    setEnv({ LIMETRY_BEARER_TOKEN: "bearer_key" })
    await importFresh("./index.js")
    expect(mocks.runMcpStdioPreflight).toHaveBeenLastCalledWith(
      expect.objectContaining({ apiKey: "bearer_key" }),
    )
    setEnv({})
    await importFresh("./index.js")
    expect(mocks.runMcpStdioPreflight).toHaveBeenLastCalledWith(
      expect.objectContaining({ apiKey: "" }),
    )
  })

  it("prints setup help and exits when preflight fails", async () => {
    setEnv({})
    mocks.runMcpStdioPreflight.mockRejectedValueOnce(new Error("LIMETRY_API_KEY missing"))
    expect(await importFresh("./index.js")).toBe(1)
    expect(stderr.join("")).toContain("Run `limetry setup`")

    mocks.runMcpStdioPreflight.mockRejectedValueOnce(7)
    expect(await importFresh("./index.js")).toBe(1)
    expect(stderr.join("")).toContain("Error: 7")
    expect(mocks.serveStdio).not.toHaveBeenCalled()
  })
})
