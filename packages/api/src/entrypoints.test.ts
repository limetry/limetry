import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { afterEach, describe, expect, it, vi } from "vitest"

const corpusPath = resolve(
  fileURLToPath(new URL("./fixtures/minimal-corpus.json", import.meta.url)),
)

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.doUnmock("./create-app.js")
  vi.doUnmock("@limetry/preflight")
  vi.resetModules()
})

describe("lambda handler", () => {
  it("builds the app once and proxies API Gateway v2 events", async () => {
    vi.stubEnv("LIMETRY_ASSISTANT_BACKEND", "memory")
    vi.stubEnv("LIMETRY_ASSISTANT_CORPUS_PATH", corpusPath)
    vi.stubEnv("LIMETRY_ASSISTANT_PUBLIC", "true")
    vi.resetModules()
    const lambda = await import("./lambda.js")
    expect(lambda.getCachedApiApp()).toBeUndefined()

    const event = {
      version: "2.0",
      routeKey: "$default",
      rawPath: "/api/health",
      rawQueryString: "",
      headers: { host: "api.example.com", accept: "application/json" },
      requestContext: {
        accountId: "123",
        apiId: "api",
        domainName: "api.example.com",
        domainPrefix: "api",
        http: {
          method: "GET",
          path: "/api/health",
          protocol: "HTTP/1.1",
          sourceIp: "203.0.113.1",
          userAgent: "vitest",
        },
        requestId: "req",
        routeKey: "$default",
        stage: "$default",
        time: "01/Jan/2026:00:00:00 +0000",
        timeEpoch: 0,
      },
      isBase64Encoded: false,
    }
    const result = await lambda.handler(event as never, {} as never)
    expect(result.statusCode).toBe(200)
    expect(JSON.parse(String(result.body))).toMatchObject({ ok: true, service: "ask-limetry" })

    const app = lambda.getCachedApiApp()
    expect(app).toBeDefined()
    const again = await lambda.handler(
      { ...event, rawPath: "/missing", requestContext: { ...event.requestContext, http: { ...event.requestContext.http, path: "/missing" } } } as never,
      {} as never,
    )
    expect(again.statusCode).toBe(404)
    expect(lambda.getCachedApiApp()).toBe(app)
    await app?.close()
  })
})

describe("http server entrypoint", () => {
  it("loads env, builds the app and listens on the assistant port", async () => {
    const listen = vi.fn(async () => "http://127.0.0.1:0")
    const createApiApp = vi.fn(async () => ({ listen }))
    const loadMonorepoDotenv = vi.fn()
    const seedDevVersionEnv = vi.fn()
    vi.doMock("./create-app.js", () => ({ createApiApp }))
    vi.doMock("@limetry/preflight", async (importOriginal) => ({
      ...(await importOriginal<object>()),
      loadMonorepoDotenv,
      seedDevVersionEnv,
    }))
    vi.stubEnv("ASSISTANT_PORT", "4555")
    vi.stubEnv("LIMETRY_ASSISTANT_BACKEND", "memory")
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined)

    await import("./http-server.js")

    expect(loadMonorepoDotenv).toHaveBeenCalledWith(expect.objectContaining({ overload: true }))
    expect(seedDevVersionEnv).toHaveBeenCalled()
    expect(createApiApp).toHaveBeenCalledOnce()
    expect(listen).toHaveBeenCalledWith({ port: 4555, host: "127.0.0.1" })
    expect(log.mock.calls.map((call) => String(call[0])).join("\n")).toContain(
      "listening on http://127.0.0.1:4555",
    )
  })
})
