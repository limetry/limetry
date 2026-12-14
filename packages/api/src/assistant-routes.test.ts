import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { clearCorpusCache, loadAssistantEnv } from "@limetry/assistant"
import type { FastifyInstance } from "fastify"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createApiApp } from "./create-app.js"
import * as siteAuditLog from "./site-audit-log.js"
import * as turnstileVerify from "./turnstile/verify.js"

const corpusPath = resolve(
  fileURLToPath(new URL("./fixtures/minimal-corpus.json", import.meta.url)),
)

function testEnv(overrides: Record<string, string | boolean | number> = {}) {
  return loadAssistantEnv({
    LIMETRY_ASSISTANT_BACKEND: "memory",
    LIMETRY_ASSISTANT_CORPUS_PATH: corpusPath,
    LIMETRY_ASSISTANT_PUBLIC: "true",
    ...Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [key, String(value)]),
    ),
  })
}

const apps: FastifyInstance[] = []

async function buildApp(
  overrides: Record<string, string | boolean | number> = {},
): Promise<FastifyInstance> {
  clearCorpusCache()
  const app = await createApiApp(testEnv(overrides))
  await app.ready()
  apps.push(app)
  return app
}

afterEach(async () => {
  while (apps.length > 0) {
    const app = apps.pop()
    if (app) {
      await app.close()
    }
  }
})

describe("Ask Limetry chat routes", () => {
  it("answers publicly from the memory corpus with citations", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "How do I self-host Limetry?" },
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.ok).toBe(true)
    expect(body.backend).toBe("memory")
    expect(body.answer).toBeTruthy()
    expect(body.answer).not.toMatch(/Based on Limetry docs related to/)
    expect(Array.isArray(body.sources)).toBe(true)
    expect(body.sources.length).toBeGreaterThan(0)
    expect(body.sources[0].sourcePath).toBeTruthy()
    expect(body.sources[0].href).toBeTruthy()
  })

  it("streams SSE meta, delta, and done events", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant/stream",
      payload: { message: "What is data minimization?" },
    })

    expect(response.statusCode).toBe(200)
    expect(String(response.headers["content-type"])).toMatch(/text\/event-stream/)
    const body = response.body
    expect(body).toContain("\"type\":\"meta\"")
    expect(body).toContain("\"type\":\"delta\"")
    expect(body).toContain("\"type\":\"done\"")
  })

  it("rejects empty messages", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "" },
    })
    expect(response.statusCode).toBe(400)
  })

  it("serves OpenAPI JSON and redirects legacy docs paths", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "GET",
      url: "/api/assistant/openapi.json",
    })
    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.openapi).toMatch(/^3\./)
    expect(body.paths["/api/assistant"]).toBeTruthy()
    expect(body.paths["/api/contact"]).toBeTruthy()
    expect(body.paths["/api/health"]).toBeTruthy()

    const legacyJson = await app.inject({
      method: "GET",
      url: "/api/assistant/docs/json",
    })
    expect(legacyJson.statusCode).toBe(302)
    expect(legacyJson.headers.location).toBe("/api/assistant/openapi.json")

    const legacyUi = await app.inject({
      method: "GET",
      url: "/api/assistant/docs",
    })
    expect(legacyUi.statusCode).toBe(302)
    expect(legacyUi.headers.location).toBe("/openapi/assistant/")
  })

  it("returns 405 JSON for GET on POST-only chat routes", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "GET",
      url: "/api/assistant",
      headers: { accept: "application/json" },
    })
    expect(response.statusCode).toBe(405)
    expect(response.json().error).toBe("method_not_allowed")
  })

  it("serves /api/health for same-origin CloudFront checks", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "GET",
      url: "/api/health",
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().ok).toBe(true)
    expect(response.json().service).toBe("ask-limetry")
  })

  it("requires bearer auth when LIMETRY_ASSISTANT_PUBLIC is false", async () => {
    const app = await buildApp({
      LIMETRY_ASSISTANT_PUBLIC: "false",
      LIMETRY_ASSISTANT_BEARER_TOKEN: "test-secret",
    })
    const denied = await app.inject({
      method: "POST",
      url: "/api/assistant",
      payload: { message: "How do I self-host Limetry?" },
    })
    expect(denied.statusCode).toBe(401)
    expect(denied.json().error).toBe("assistant_auth_required")

    const allowed = await app.inject({
      method: "POST",
      url: "/api/assistant",
      headers: { authorization: "Bearer test-secret" },
      payload: { message: "How do I self-host Limetry?" },
    })
    expect(allowed.statusCode).toBe(200)
    expect(allowed.json().ok).toBe(true)
  })

  it("logs successful Ask turns via site audit helper", async () => {
    const logSpy = vi.spyOn(siteAuditLog, "logAssistantChatEvent").mockResolvedValue()
    try {
      const app = await buildApp()
      const response = await app.inject({
        method: "POST",
        url: "/api/assistant",
        payload: { message: "How do I self-host Limetry?" },
      })
      expect(response.statusCode).toBe(200)
      expect(logSpy).toHaveBeenCalledTimes(1)
      expect(logSpy.mock.calls[0][0]).toMatchObject({
        message: "How do I self-host Limetry?",
        backend: "memory",
      })
      expect(String(logSpy.mock.calls[0][0].answer)).toBeTruthy()
    } finally {
      logSpy.mockRestore()
    }
  })

  it("still returns 200 when site audit logging fails", async () => {
    const logSpy = vi
      .spyOn(siteAuditLog, "logAssistantChatEvent")
      .mockRejectedValue(new Error("dynamo down"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const app = await buildApp()
      const response = await app.inject({
        method: "POST",
        url: "/api/assistant",
        payload: { message: "How do I self-host Limetry?" },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().ok).toBe(true)
      expect(logSpy).toHaveBeenCalled()
    } finally {
      logSpy.mockRestore()
      errorSpy.mockRestore()
    }
  })
})

describe("contact routes", () => {
  it("returns 412 when Brevo is not configured", async () => {
    const previous = {
      CONTACT_PROVIDER: process.env.CONTACT_PROVIDER,
      CONTACT_API_KEY: process.env.CONTACT_API_KEY,
    }
    delete process.env.CONTACT_PROVIDER
    delete process.env.CONTACT_API_KEY
    const verifySpy = vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({
      ok: true,
    })
    try {
      const app = await buildApp()
      const response = await app.inject({
        method: "POST",
        url: "/api/contact",
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        },
      })
      expect(response.statusCode).toBe(412)
      expect(response.json().error).toMatch(/not configured/i)
    } finally {
      verifySpy.mockRestore()
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = value
        }
      }
    }
  })

  it("returns 405 JSON for GET /api/contact", async () => {
    const app = await buildApp()
    const response = await app.inject({
      method: "GET",
      url: "/api/contact",
      headers: { accept: "application/json" },
    })
    expect(response.statusCode).toBe(405)
    expect(response.headers.allow).toBe("POST")
    expect(response.json().error).toBe("method_not_allowed")
  })

  it("logs successful contact submits and stays 200 if logging throws", async () => {
    const previous = {
      CONTACT_PROVIDER: process.env.CONTACT_PROVIDER,
      CONTACT_API_KEY: process.env.CONTACT_API_KEY,
      CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL,
      CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL,
    }
    process.env.CONTACT_PROVIDER = "brevo"
    process.env.CONTACT_API_KEY = "xkeysib-test"
    process.env.CONTACT_FROM_EMAIL = "hello@limetry.org"
    process.env.CONTACT_TO_EMAIL = "hello@limetry.org"

    const verifySpy = vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({
      ok: true,
    })
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ messageId: "msg_1" }), { status: 201 }),
    )
    const logSpy = vi
      .spyOn(siteAuditLog, "logContactSubmitEvent")
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("dynamo down"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      const app = await buildApp()
      const ok = await app.inject({
        method: "POST",
        url: "/api/contact",
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
          source: "contact-page",
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        },
      })
      expect(ok.statusCode).toBe(200)
      expect(ok.json().ok).toBe(true)
      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "ada@example.com",
          provider: "brevo",
        }),
      )

      const stillOk = await app.inject({
        method: "POST",
        url: "/api/contact",
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        },
      })
      expect(stillOk.statusCode).toBe(200)
      expect(stillOk.json().ok).toBe(true)
    } finally {
      verifySpy.mockRestore()
      fetchSpy.mockRestore()
      logSpy.mockRestore()
      errorSpy.mockRestore()
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = value
        }
      }
    }
  })

  it("answers flagged contact submits with success but sends nothing", async () => {
    const verifySpy = vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({
      ok: true,
    })
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const logSpy = vi.spyOn(siteAuditLog, "logContactSubmitEvent").mockResolvedValue(undefined)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      const app = await buildApp()
      const response = await app.inject({
        method: "POST",
        url: "/api/contact",
        headers: { "x-forwarded-for": "203.0.113.77" },
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
          website: "https://spam.example",
          formElapsedMs: 25_000,
        },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().ok).toBe(true)
      expect(fetchSpy).not.toHaveBeenCalled()
      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({ flagged: true, spamReasons: "honeypot" }),
      )
    } finally {
      verifySpy.mockRestore()
      fetchSpy.mockRestore()
      logSpy.mockRestore()
      warnSpy.mockRestore()
    }
  })

  it("still answers a flagged submit when the audit log write fails", async () => {
    const verifySpy = vi.spyOn(turnstileVerify, "verifyTurnstileToken").mockResolvedValue({
      ok: true,
    })
    const logSpy = vi.spyOn(siteAuditLog, "logContactSubmitEvent").mockRejectedValue(new Error("db down"))
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      const app = await buildApp()
      const response = await app.inject({
        method: "POST",
        url: "/api/contact",
        headers: { "x-forwarded-for": "203.0.113.78" },
        payload: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          message: "Hello from the analytical engine era.",
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
          formElapsedMs: 150,
        },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({ ok: true, messageId: null })
      expect(errorSpy).toHaveBeenCalledWith("[api] contact site-audit log failed", expect.any(Error))
    } finally {
      verifySpy.mockRestore()
      logSpy.mockRestore()
      warnSpy.mockRestore()
      errorSpy.mockRestore()
    }
  })
})
