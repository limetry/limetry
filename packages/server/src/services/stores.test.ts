import express from "express"
import request from "supertest"
import { afterEach, describe, expect, it, vi } from "vitest"

const fsMocks = vi.hoisted(() => ({ existsSync: vi.fn() }))
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>()
  fsMocks.existsSync.mockImplementation(actual.existsSync)
  return { ...actual, existsSync: fsMocks.existsSync }
})

import { createReplayWindowMiddleware } from "../middleware/replay-window.js"
import { prefersHtml, resolvePublicStatusPage, sendStatusHtml } from "../presentation/status-html.js"
import { testServerEnv } from "../test-env.js"
import { InMemoryJwtRevocationStore, RedisJwtRevocationStore } from "./jwt-revocation-store.js"
import { InMemoryNonceStore, type NonceStore, RedisNonceStore } from "./nonce-store.js"
import { ThrottleExceededError, ThrottleStore } from "./throttle-store.js"

afterEach(() => {
  vi.useRealTimers()
})

describe("ThrottleStore", () => {
  it("allows requests up to the per-minute limit and prunes old ones", () => {
    const store = new ThrottleStore(2)
    const t0 = 1_000_000
    store.assertAllowed("app", t0)
    store.recordRequest("app", t0)
    store.recordRequest("app", t0 + 10)
    expect(store.countRecentRequests("app", t0 + 20)).toBe(2)

    expect(() => store.assertAllowed("app", t0 + 20)).toThrow(ThrottleExceededError)
    try {
      store.assertAllowed("app", t0 + 20)
    } catch (error) {
      expect(error).toMatchObject({ name: "ThrottleExceededError", appId: "app", observedCount: 2 })
    }

    // A minute later the window is empty again.
    expect(store.countRecentRequests("app", t0 + 61_000)).toBe(0)
    expect(() => store.assertAllowed("app", t0 + 61_000)).not.toThrow()
    expect(store.countRecentRequests("other")).toBe(0)
  })
})

describe("InMemoryNonceStore", () => {
  it("rejects a nonce reused inside its TTL and accepts it after expiry", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const store = new InMemoryNonceStore()
    expect(await store.claim("n1", 1000)).toBe(true)
    expect(await store.claim("n1", 1000)).toBe(false)
    vi.setSystemTime(1500)
    expect(await store.claim("n1", 1000)).toBe(true)
  })
})

describe("RedisNonceStore", () => {
  it("uses SET NX EX with a rounded-up TTL", async () => {
    const set = vi.fn().mockResolvedValueOnce("OK").mockResolvedValueOnce(null)
    const store = new RedisNonceStore({ set } as never, "p:")
    expect(await store.claim("abc", 1500)).toBe(true)
    expect(set).toHaveBeenCalledWith("p:abc", "1", "EX", 2, "NX")
    expect(await store.claim("abc", 10)).toBe(false)
    expect(set).toHaveBeenLastCalledWith("p:abc", "1", "EX", 1, "NX")
  })
})

describe("JWT revocation stores", () => {
  it("in-memory store forgets revocations once they expire", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const store = new InMemoryJwtRevocationStore()
    expect(await store.isRevoked("j")).toBe(false)
    await store.revoke("j", 2000)
    expect(await store.isRevoked("j")).toBe(true)
    vi.setSystemTime(3000)
    expect(await store.isRevoked("j")).toBe(false)
  })

  it("redis store writes a PX key and reads it back", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const values = new Map<string, string>()
    const redis = {
      set: vi.fn(async (key: string, value: string) => {
        values.set(key, value)
        return "OK"
      }),
      get: vi.fn(async (key: string) => values.get(key) ?? null),
    }
    const store = new RedisJwtRevocationStore(redis as never)
    await store.revoke("j", 6000)
    expect(redis.set).toHaveBeenCalledWith("limetry:jwt:revoked:j", "1", "PX", 5000)
    expect(await store.isRevoked("j")).toBe(true)
    expect(await store.isRevoked("other")).toBe(false)
    await store.revoke("old", 0)
    expect(redis.set).toHaveBeenLastCalledWith("limetry:jwt:revoked:old", "1", "PX", 1)
  })
})

describe("createReplayWindowMiddleware", () => {
  const env = testServerEnv({ REPLAY_WINDOW_MS: 60_000 })

  function app(nonceStore?: NonceStore) {
    const server = express()
    server.use(express.json())
    server.post("/x", createReplayWindowMiddleware(env, nonceStore), (_req, res) => {
      res.json({ ok: true })
    })
    server.use(
      (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
        res.status(500).json({ error: err.message })
      },
    )
    return server
  }

  it("requires a valid timestamp inside the window", async () => {
    const server = app()
    const missing = await request(server).post("/x").send({})
    expect(missing.body.code).toBe("invalid_timestamp")
    const malformed = await request(server).post("/x").send({ timestamp: "yesterday-ish" })
    expect(malformed.body.error).toMatch(/malformed/)
    const old = await request(server)
      .post("/x")
      .send({ timestamp: new Date(Date.now() - 120_000).toISOString(), nonce: "a" })
    expect(old.body.code).toBe("replay_window_exceeded")
  })

  it("requires a nonce and rejects replays from header, string or numeric body nonce", async () => {
    const server = app()
    const timestamp = new Date().toISOString()

    const noNonce = await request(server).post("/x").send({ timestamp })
    expect(noNonce.status).toBe(400)
    expect(noNonce.body.code).toBe("invalid_nonce")

    const header = await request(server).post("/x").set("x-limetry-nonce", "h1").send({ timestamp })
    expect(header.status).toBe(200)
    const headerReplay = await request(server)
      .post("/x")
      .set("x-limetry-nonce", "h1")
      .send({ timestamp })
    expect(headerReplay.body.code).toBe("nonce_replay")

    expect((await request(server).post("/x").send({ timestamp, nonce: "b1" })).status).toBe(200)
    expect((await request(server).post("/x").send({ timestamp, nonce: 42 })).status).toBe(200)
    expect((await request(server).post("/x").send({ timestamp, nonce: 42 })).body.code).toBe(
      "nonce_replay",
    )
  })

  it("forwards nonce store errors to the error handler", async () => {
    const failing: NonceStore = { claim: vi.fn().mockRejectedValue(new Error("redis down")) }
    const response = await request(app(failing))
      .post("/x")
      .send({ timestamp: new Date().toISOString(), nonce: "z" })
    expect(response.status).toBe(500)
    expect(response.body.error).toBe("redis down")
  })
})

describe("status html helpers", () => {
  it("prefers html only when text/html comes before application/json", () => {
    expect(prefersHtml(undefined)).toBe(false)
    expect(prefersHtml("application/json")).toBe(false)
    expect(prefersHtml("text/html")).toBe(true)
    expect(prefersHtml("text/html, application/json")).toBe(true)
    expect(prefersHtml("application/json, text/html")).toBe(false)
  })

  it("finds packaged status pages and sends them", async () => {
    expect(resolvePublicStatusPage("404.html")).toMatch(/404\.html$/)
    const server = express()
    server.get("/missing", (_req, res) => {
      sendStatusHtml(res, 404, "404.html")
    })
    const response = await request(server).get("/missing")
    expect(response.status).toBe(404)
    expect(response.headers["content-type"]).toMatch(/html/)
  })

  it("returns false when no status page exists", () => {
    fsMocks.existsSync.mockReturnValueOnce(false).mockReturnValueOnce(false)
    const response = { status: vi.fn().mockReturnThis(), type: vi.fn().mockReturnThis(), send: vi.fn() }
    expect(sendStatusHtml(response as never, 500, "500.html")).toBe(false)
    expect(response.send).not.toHaveBeenCalled()
  })
})
