import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { clearCorpusCache, loadAssistantEnv } from "@limetry/assistant"
import type { FastifyInstance } from "fastify"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resolveAssistantRateLimit } from "./assistant-routes.js"
import { createApiApp } from "./create-app.js"
import { ORIGIN_VERIFY_HEADER } from "./origin-verify.js"
import { createRateLimiter, rateLimitClientKey, trustedClientIp } from "./turnstile/rate-limit.js"
import * as turnstileVerify from "./turnstile/verify.js"

const corpusPath = resolve(
  fileURLToPath(new URL("./fixtures/minimal-corpus.json", import.meta.url)),
)
const secret = "test-origin-secret"
const apps: FastifyInstance[] = []

async function buildApp(): Promise<FastifyInstance> {
  clearCorpusCache()
  const app = await createApiApp(loadAssistantEnv({
    LIMETRY_ASSISTANT_BACKEND: "memory",
    LIMETRY_ASSISTANT_CORPUS_PATH: corpusPath,
    LIMETRY_ASSISTANT_PUBLIC: "true",
  }))
  apps.push(app)
  return app
}

/** Posts a chat body; an empty message is refused by validation, after the limiter. */
function ask(
  app: FastifyInstance,
  options: { url?: string, ip?: string, headers?: Record<string, string> } = {},
) {
  return app.inject({
    method: "POST",
    url: options.url ?? "/api/assistant",
    remoteAddress: options.ip ?? "192.0.2.1",
    headers: options.headers,
    payload: { message: "" },
  })
}

beforeEach(() => {
  vi.stubEnv("LIMETRY_ORIGIN_VERIFY_SECRET", "")
  vi.stubEnv("LIMETRY_ASSISTANT_RATE_LIMIT_PER_MINUTE", "2")
})

afterEach(async () => {
  while (apps.length > 0) {
    await apps.pop()?.close()
  }
  vi.unstubAllEnvs()
})

describe("origin verification", () => {
  it("is off when the secret is unset", async () => {
    const app = await buildApp()
    expect((await ask(app)).statusCode).toBe(400)
  })

  it("refuses every route but health checks without the matching header", async () => {
    vi.stubEnv("LIMETRY_ORIGIN_VERIFY_SECRET", secret)
    const app = await buildApp()
    for (const request of [
      { method: "POST", url: "/api/assistant" },
      { method: "POST", url: "/api/assistant/stream" },
      { method: "POST", url: "/api/contact" },
      { method: "GET", url: "/api/assistant/openapi.json" },
      { method: "GET", url: "/api/missing" },
      { method: "GET", url: "/api/health/other" },
    ] as const) {
      for (const headers of [{}, { [ORIGIN_VERIFY_HEADER]: "wrong" }]) {
        const response = await app.inject({ ...request, headers })
        expect(response.statusCode, request.url).toBe(403)
        expect(response.json().error).toBe("forbidden")
      }
    }
    for (const url of ["/health", "/api/health", "/api/health?probe=1"]) {
      expect((await app.inject({ url })).statusCode).toBe(200)
    }
  })

  it("accepts the matching header", async () => {
    vi.stubEnv("LIMETRY_ORIGIN_VERIFY_SECRET", secret)
    const app = await buildApp()
    const headers = { [ORIGIN_VERIFY_HEADER]: secret }
    expect((await ask(app, { headers })).statusCode).toBe(400)
    expect((await app.inject({ url: "/api/missing", headers })).statusCode).toBe(404)
  })
})

describe("assistant rate limit", () => {
  it("shares one budget across both chat routes and answers 429", async () => {
    const app = await buildApp()
    expect((await ask(app)).statusCode).toBe(400)
    expect((await ask(app, { url: "/api/assistant/stream" })).statusCode).toBe(400)
    for (const url of ["/api/assistant", "/api/assistant/stream"]) {
      const limited = await ask(app, { url })
      expect(limited.statusCode).toBe(429)
      expect(limited.json().error).toBe("rate_limited")
      expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0)
    }
    expect((await ask(app, { ip: "192.0.2.2" })).statusCode).toBe(400)
  })

  it("ignores caller-supplied address headers when the origin is not verified", async () => {
    const app = await buildApp()
    const statuses: number[] = []
    for (let i = 1; i <= 3; i += 1) {
      const response = await ask(app, {
        headers: {
          "x-forwarded-for": `198.51.100.${i}`,
          "x-real-ip": `198.51.100.${i}`,
          "cloudfront-viewer-address": `198.51.100.${i}:443`,
        },
      })
      statuses.push(response.statusCode)
    }
    expect(statuses).toEqual([400, 400, 429])
  })

  it("counts CloudFront viewers separately when the origin is verified", async () => {
    vi.stubEnv("LIMETRY_ORIGIN_VERIFY_SECRET", secret)
    const app = await buildApp()
    const from = (viewer: string) => ask(app, {
      headers: { [ORIGIN_VERIFY_HEADER]: secret, "cloudfront-viewer-address": viewer },
    })
    expect((await from("2001:db8:0:1::5:1000")).statusCode).toBe(400)
    expect((await from("2001:db8:0:1:9::6:1001")).statusCode).toBe(400)
    expect((await from("2001:db8:0:1::7:1002")).statusCode).toBe(429)
    expect((await from("2001:db8:0:2::5:1000")).statusCode).toBe(400)
  })

  it("reads the limit from env and falls back to 10", () => {
    expect(resolveAssistantRateLimit({})).toBe(10)
    for (const raw of ["", "0", "-1", "1.5", "many"]) {
      expect(resolveAssistantRateLimit({ LIMETRY_ASSISTANT_RATE_LIMIT_PER_MINUTE: raw })).toBe(10)
    }
    expect(resolveAssistantRateLimit({ LIMETRY_ASSISTANT_RATE_LIMIT_PER_MINUTE: "25" })).toBe(25)
  })
})

describe("contact rate limit", () => {
  /** Posts a contact form that Turnstile refuses, and returns the status and forwarded IP. */
  async function submit(app: FastifyInstance, ip: string, headers: Record<string, string>) {
    const verify = vi.spyOn(turnstileVerify, "verifyTurnstileToken")
      .mockResolvedValue({ ok: false, error: "Turnstile token is required", status: 400 })
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/contact",
        remoteAddress: ip,
        headers,
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
        },
      })
      return { status: response.statusCode, remoteIp: verify.mock.calls[0]?.[0].remoteIp }
    } finally {
      verify.mockRestore()
    }
  }

  it("ignores caller-supplied address headers when the origin is not verified", async () => {
    const app = await buildApp()
    const statuses: number[] = []
    for (let i = 1; i <= 6; i += 1) {
      const result = await submit(app, "192.0.2.50", {
        "x-forwarded-for": `198.51.100.${i}`,
        "x-real-ip": `198.51.100.${i}`,
        "cloudfront-viewer-address": `198.51.100.${i}:443`,
      })
      statuses.push(result.status)
      expect(result.remoteIp).toBe(i <= 5 ? "192.0.2.50" : undefined)
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429])
  })

  it("counts verified IPv6 viewers by /64 and sends Turnstile the full address", async () => {
    vi.stubEnv("LIMETRY_ORIGIN_VERIFY_SECRET", secret)
    const app = await buildApp()
    const from = (viewer: string) => submit(app, "192.0.2.51", {
      [ORIGIN_VERIFY_HEADER]: secret,
      "cloudfront-viewer-address": `${viewer}:443`,
    })
    for (let i = 1; i <= 5; i += 1) {
      expect(await from(`2001:db8:0:50::${i}`)).toEqual({ status: 400, remoteIp: `2001:db8:0:50::${i}` })
    }
    expect((await from("2001:db8:0:50::6")).status).toBe(429)
    expect((await from("2001:db8:0:51::1")).status).toBe(400)
  })
})

describe("client keys", () => {
  it("groups IPv6 by /64 and keeps IPv4 whole", () => {
    expect(rateLimitClientKey("192.0.2.1")).toBe("192.0.2.1")
    expect(rateLimitClientKey("::ffff:192.0.2.1")).toBe("192.0.2.1")
    expect(rateLimitClientKey("::1")).toBe("0:0:0:0::/64")
    expect(rateLimitClientKey("2001:DB8::")).toBe("2001:db8:0:0::/64")
    expect(rateLimitClientKey("2001:0db8:0:1:2:3:4:5")).toBe("2001:db8:0:1::/64")
    expect(rateLimitClientKey("64:ff9b::192.0.2.1")).toBe("64:ff9b:0:0::/64")
  })

  it("falls back to the socket address when CloudFront sent no viewer", () => {
    expect(trustedClientIp({ ip: "192.0.2.1", headers: {} }, true)).toBe("192.0.2.1")
  })
})

describe("rate limiter memory", () => {
  it("drops the least recently seen client past the cap", () => {
    const consume = createRateLimiter(2)
    const once = (key: string) => consume({ key, max: 1 }).allowed
    expect(once("a")).toBe(true)
    expect(once("b")).toBe(true)
    expect(once("a")).toBe(false)
    // Third client: "b" is now the least recently seen and is dropped.
    expect(once("c")).toBe(true)
    expect(once("a")).toBe(false)
    expect(once("b")).toBe(true)
  })
})
