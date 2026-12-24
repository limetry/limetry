import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { clearCorpusCache, loadAssistantEnv } from "@limetry/assistant"
import type { FastifyInstance } from "fastify"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const assistantMocks = vi.hoisted(() => ({
  runAssistantChat: vi.fn(),
  prepareAssistantChatStream: vi.fn(),
}))

vi.mock("@limetry/assistant", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@limetry/assistant")>()
  assistantMocks.runAssistantChat.mockImplementation(actual.runAssistantChat)
  assistantMocks.prepareAssistantChatStream.mockImplementation(actual.prepareAssistantChatStream)
  return {
    ...actual,
    runAssistantChat: assistantMocks.runAssistantChat,
    prepareAssistantChatStream: assistantMocks.prepareAssistantChatStream,
  }
})

import { createApiApp } from "./create-app.js"
import * as siteAuditLog from "./site-audit-log.js"
import * as turnstileVerify from "./turnstile/verify.js"

const corpusPath = resolve(
  fileURLToPath(new URL("./fixtures/minimal-corpus.json", import.meta.url)),
)

const baseEnv = {
  LIMETRY_ASSISTANT_BACKEND: "memory",
  LIMETRY_ASSISTANT_CORPUS_PATH: corpusPath,
  LIMETRY_ASSISTANT_PUBLIC: "true",
}

const apps: FastifyInstance[] = []

async function buildApp(overrides: Record<string, string> = {}): Promise<FastifyInstance> {
  clearCorpusCache()
  const app = await createApiApp(loadAssistantEnv({ ...baseEnv, ...overrides }))
  apps.push(app)
  return app
}

function streamOf(parts: string[], failAfter?: Error): AsyncIterable<string> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const part of parts) {
        yield part
      }
      if (failAfter) {
        throw failAfter
      }
    },
  }
}

const prepared = {
  sources: [],
  backend: "memory",
  model: "test-model",
  fallbackAnswer: "fallback answer",
}

const CONTACT_KEYS = [
  "CONTACT_PROVIDER",
  "CONTACT_API_KEY",
  "CONTACT_FROM_EMAIL",
  "CONTACT_TO_EMAIL",
  "AUDIT_LOG_TABLE",
] as const
const savedEnv: Record<string, string | undefined> = {}

beforeEach(() => {
  for (const key of CONTACT_KEYS) {
    savedEnv[key] = process.env[key]
  }
  delete process.env.AUDIT_LOG_TABLE
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(async () => {
  while (apps.length > 0) {
    await apps.pop()?.close()
  }
  for (const key of CONTACT_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = savedEnv[key]
    }
  }
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("create-app fallbacks", () => {
  it("renders HTML or JSON 404s depending on Accept", async () => {
    const app = await buildApp()
    const html = await app.inject({ url: "/nope?x=1", headers: { accept: "text/html" } })
    expect(html.statusCode).toBe(404)
    expect(html.headers["content-type"]).toMatch(/text\/html/)
    expect(html.body).toContain("Requested: /nope")

    const json = await app.inject({ url: "/nope", headers: { accept: "application/json" } })
    expect(json.statusCode).toBe(404)
    expect(json.json()).toMatchObject({ error: "not_found", path: "/nope" })
  })

  it("renders HTML or JSON 500s from the error handler", async () => {
    const app = await buildApp()
    app.get("/boom", async () => {
      throw new Error("kaboom")
    })
    const html = await app.inject({ url: "/boom?q", headers: { accept: "text/html" } })
    expect(html.statusCode).toBe(500)
    expect(html.body).toContain("Unexpected outcome in the audit trail")

    const json = await app.inject({ url: "/boom" })
    expect(json.statusCode).toBe(500)
    expect(json.json()).toEqual({
      error: "internal_error",
      message: "Unexpected failure while handling this request.",
      path: "/boom",
    })
  })

  it("redirects the legacy Swagger UI path", async () => {
    const app = await buildApp()
    const response = await app.inject({ url: "/api/assistant/docs" })
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe("/openapi/assistant/")
  })
})

const chatFailedMessage = "Ask Limetry could not answer right now. Please try again."

describe("assistant route failures", () => {
  it("returns 503 when private mode has no bearer token configured", async () => {
    const app = await buildApp({ LIMETRY_ASSISTANT_PUBLIC: "false" })
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "hello there" },
    })
    expect(response.statusCode).toBe(503)
    expect(response.json()).toEqual({ error: "assistant_auth_misconfigured" })
  })

  it("returns 500 when chat throws", async () => {
    assistantMocks.runAssistantChat.mockRejectedValueOnce(new Error("model down"))
    assistantMocks.runAssistantChat.mockRejectedValueOnce("weird")
    const app = await buildApp()
    const first = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "hello there" },
    })
    expect(first.statusCode).toBe(500)
    expect(first.json()).toEqual({ error: "chat_failed", message: chatFailedMessage })
    const second = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "hello there" },
    })
    expect(second.json()).toEqual({ error: "chat_failed", message: chatFailedMessage })
  })

  it("returns 500 JSON when stream preparation fails before headers", async () => {
    assistantMocks.prepareAssistantChatStream.mockRejectedValueOnce(new Error("no corpus"))
    assistantMocks.prepareAssistantChatStream.mockRejectedValueOnce(42)
    const app = await buildApp()
    const first = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(first.statusCode).toBe(500)
    expect(first.json()).toEqual({ error: "chat_failed", message: chatFailedMessage })
    const second = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(second.json().message).toBe(chatFailedMessage)
  })

  it("streams the fallback answer when there is no text stream", async () => {
    assistantMocks.prepareAssistantChatStream.mockResolvedValueOnce({ ...prepared })
    const logSpy = vi.spyOn(siteAuditLog, "logAssistantChatEvent").mockRejectedValueOnce(
      new Error("dynamo down"),
    )
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(response.statusCode).toBe(200)
    expect(response.body).toContain("\"text\":\"fallback answer\"")
    expect(response.body).toContain("\"type\":\"done\"")
    expect(logSpy).toHaveBeenCalledWith(expect.objectContaining({ answer: "fallback answer" }))
  })

  it("ends cleanly with no stream and no fallback", async () => {
    assistantMocks.prepareAssistantChatStream.mockResolvedValueOnce({
      ...prepared,
      fallbackAnswer: undefined,
    })
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(response.body).not.toContain("\"type\":\"delta\"")
    expect(response.body).toContain("\"type\":\"done\"")
  })

  it("emits an error then the fallback when the stream fails before any delta", async () => {
    assistantMocks.prepareAssistantChatStream.mockResolvedValueOnce({
      ...prepared,
      textStream: streamOf([""], new Error("throttled")),
    })
    const logSpy = vi.spyOn(siteAuditLog, "logAssistantChatEvent").mockRejectedValueOnce(
      new Error("dynamo down"),
    )
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(response.body).toContain(`"type":"error","message":"${chatFailedMessage}"`)
    expect(response.body).not.toContain("throttled")
    expect(response.body).toContain("\"text\":\"fallback answer\"")
    expect(logSpy).toHaveBeenCalledWith(expect.objectContaining({ streamError: "throttled" }))
  })

  it("keeps partial deltas and skips the fallback when the stream fails midway", async () => {
    const failing = {
      async *[Symbol.asyncIterator]() {
        yield "partial"
        throw "plain failure"
      },
    }
    assistantMocks.prepareAssistantChatStream.mockResolvedValueOnce({
      ...prepared,
      textStream: failing,
    })
    vi.spyOn(siteAuditLog, "logAssistantChatEvent").mockResolvedValue(undefined)
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(response.body).toContain("\"text\":\"partial\"")
    expect(response.body).toContain(`"message":"${chatFailedMessage}"`)
    expect(response.body).not.toContain("fallback answer")
  })

  it("still finishes the stream when the audit log throws synchronously", async () => {
    assistantMocks.prepareAssistantChatStream.mockResolvedValueOnce({
      ...prepared,
      textStream: streamOf(["hi"]),
    })
    vi.spyOn(siteAuditLog, "logAssistantChatEvent").mockImplementationOnce(() => {
      throw new Error("sync log failure")
    })
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "hello there" },
    })
    expect(response.body).toContain("\"text\":\"hi\"")
    expect(response.body).toContain("\"type\":\"done\"")
  })
})

describe("contact route failures", () => {
  const payload = {
    name: "Ada Lovelace",
    email: "ada@example.com",
    message: "Hello from the analytical engine era.",
    turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
  }

  it("rejects failed Turnstile checks and invalid bodies", async () => {
    const verify = vi.spyOn(turnstileVerify, "verifyTurnstileToken")
    verify.mockResolvedValueOnce({ ok: false, error: "Turnstile action mismatch", status: 403 })
    const app = await buildApp()
    const denied = await app.inject({
      method: "POST",
      url: "/api/contact",
      headers: { "x-real-ip": "198.51.100.1" },
      payload,
    })
    expect(denied.statusCode).toBe(403)
    expect(verify.mock.calls[0]?.[0].remoteIp).toBe("198.51.100.1")

    verify.mockResolvedValueOnce({ ok: true })
    const invalid = await app.inject({
      method: "POST",
      url: "/api/contact",
      headers: { "x-real-ip": "198.51.100.2" },
      payload: { ...payload, email: "not-an-email" },
    })
    expect(invalid.statusCode).toBe(400)
  })

  it("returns 502 when the provider fails", async () => {
    process.env.CONTACT_PROVIDER = "brevo"
    process.env.CONTACT_API_KEY = "xkeysib-test"
    process.env.CONTACT_FROM_EMAIL = "hello@limetry.org"
    process.env.CONTACT_TO_EMAIL = "hello@limetry.org"
    vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({ ok: true })
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("down", { status: 503 }))
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/contact",
      headers: { "x-real-ip": "198.51.100.3" },
      payload: { ...payload, formElapsedMs: 10_000 },
    })
    expect(response.statusCode).toBe(502)
    expect(response.json()).toEqual({ error: "Unable to send your message" })
  })

  it("rate limits repeated submits from one IP", async () => {
    vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({
      ok: false,
      error: "Turnstile token is required",
      status: 400,
    })
    const app = await buildApp()
    const statuses: number[] = []
    let retryAfter: string | undefined
    for (let i = 0; i < 6; i += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/api/contact",
        headers: { "x-forwarded-for": "203.0.113.99" },
        payload,
      })
      statuses.push(response.statusCode)
      retryAfter = response.headers["retry-after"] as string | undefined
    }
    expect(statuses.slice(0, 5)).toEqual([400, 400, 400, 400, 400])
    expect(statuses[5]).toBe(429)
    expect(Number(retryAfter)).toBeGreaterThan(0)
  })
})

describe("site audit metadata truncation", () => {
  it("shortens long strings, then replaces fields, then gives up", () => {
    const long = "x".repeat(5_000)
    const shortened = siteAuditLog.truncateSiteMetadata({ a: long, n: 1 }, 3_000)
    expect(shortened._truncated).toBe(true)
    expect(String(shortened.a).length).toBe(2_001)

    const replaced = siteAuditLog.truncateSiteMetadata({ a: long, b: "y".repeat(1_500) }, 1_000)
    expect(replaced.a).toBe("[truncated]")

    const hopeless = siteAuditLog.truncateSiteMetadata(
      { list: Array.from({ length: 500 }, (_, i) => i), a: long },
      100,
    )
    expect(hopeless).toEqual({ _truncated: true, note: "metadata exceeded Dynamo item budget" })
  })

  it("adds resource_id when provided", async () => {
    const send = vi.fn(async () => ({}))
    await siteAuditLog.putSiteAuditEvent(
      {
        tenantId: "site:limetry.org:contact",
        action: "contact.submit",
        resourceType: "contact",
        resourceId: "msg_1",
        retentionDays: 1,
      },
      { client: { send } as never, tableName: "audit" },
    )
    const command = (send.mock.calls[0] as unknown as [{ input: { Item: Record<string, unknown> } }])[0]
    expect(command.input.Item.resource_id).toEqual({ S: "msg_1" })
    expect(command.input.Item.actor_user_id ?? command.input.Item.actorUserId).toBeDefined()
  })
})
