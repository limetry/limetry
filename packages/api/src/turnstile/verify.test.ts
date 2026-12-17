import { afterEach, describe, expect, it, vi } from "vitest"

import { TURNSTILE_DUMMY_TOKEN, TURNSTILE_TEST_SECRET_PASS } from "./keys.js"
import {
  isTurnstileTestSecret,
  parseTurnstileHostnames,
  resolveTurnstileSecret,
  verifyTurnstileToken,
} from "./verify.js"

const FAKE_REAL_SECRET = "fake-test-turnstile-secret"

function mockSiteverify(payload: unknown, ok = true): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok,
      json: async () => payload,
    })),
  )
}

describe("verifyTurnstileToken", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("accepts the Cloudflare test secret when siteverify omits action", async () => {
    mockSiteverify({
      success: true,
      hostname: "example.com",
      "error-codes": [],
      metadata: { result_with_testing_key: true },
    })

    const result = await verifyTurnstileToken({
      token: TURNSTILE_DUMMY_TOKEN,
      secret: TURNSTILE_TEST_SECRET_PASS,
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })

    expect(result).toEqual({ ok: true })
  })

  it("rejects the test secret when siteverify reports failure", async () => {
    mockSiteverify({
      success: false,
      "error-codes": ["invalid-input-response"],
    })

    const result = await verifyTurnstileToken({
      token: TURNSTILE_DUMMY_TOKEN,
      secret: TURNSTILE_TEST_SECRET_PASS,
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })

    expect(result).toEqual({
      ok: false,
      error: "Turnstile verification failed (invalid-input-response)",
      status: 403,
    })
  })

  it("rejects a real secret when action is missing or mismatched", async () => {
    mockSiteverify({
      success: true,
      hostname: "limetry.org",
    })

    const missing = await verifyTurnstileToken({
      token: "valid-token",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["limetry.org"]),
    })
    expect(missing).toEqual({
      ok: false,
      error: "Turnstile action mismatch",
      status: 403,
    })

    mockSiteverify({
      success: true,
      action: "other",
      hostname: "limetry.org",
    })

    const wrong = await verifyTurnstileToken({
      token: "valid-token",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["limetry.org"]),
    })
    expect(wrong).toEqual({
      ok: false,
      error: "Turnstile action mismatch",
      status: 403,
    })
  })

  it("rejects a real secret when hostname is not in the allowlist", async () => {
    mockSiteverify({
      success: true,
      action: "contact",
      hostname: "evil.example",
    })

    const result = await verifyTurnstileToken({
      token: "valid-token",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["limetry.org"]),
    })

    expect(result).toEqual({
      ok: false,
      error: "Turnstile hostname mismatch",
      status: 403,
    })
  })

  it("rejects a real secret when no hostnames are configured", async () => {
    mockSiteverify({
      success: true,
      action: "contact",
      hostname: "limetry.org",
    })

    const result = await verifyTurnstileToken({
      token: "valid-token",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })

    expect(result).toEqual({
      ok: false,
      error: "Turnstile hostnames are not configured",
      status: 403,
    })
  })

  it("accepts a real secret when action and hostname match", async () => {
    mockSiteverify({
      success: true,
      action: "contact",
      hostname: "WWW.LIMETRY.COM",
    })

    const result = await verifyTurnstileToken({
      token: "valid-token",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["www.limetry.com"]),
      remoteIp: "203.0.113.10",
    })

    expect(result).toEqual({ ok: true })
  })

  it("rejects missing secret, empty token, and oversized token without fetching", async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)

    expect(await verifyTurnstileToken({
      token: "tok",
      secret: "",
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })).toEqual({ ok: false, error: "Turnstile is not configured", status: 403 })

    expect(await verifyTurnstileToken({
      token: "",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })).toEqual({ ok: false, error: "Turnstile token is required", status: 400 })

    expect(await verifyTurnstileToken({
      token: "x".repeat(2049),
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(),
    })).toEqual({ ok: false, error: "Turnstile token is invalid", status: 400 })

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("returns 502 when siteverify fails with a non-ok HTTP status or network error", async () => {
    mockSiteverify({}, false)
    expect(await verifyTurnstileToken({
      token: "tok",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["limetry.org"]),
    })).toEqual({ ok: false, error: "Turnstile verification unavailable", status: 502 })

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down")
    }))
    expect(await verifyTurnstileToken({
      token: "tok",
      secret: FAKE_REAL_SECRET,
      expectedAction: "contact",
      expectedHostnames: new Set(["limetry.org"]),
    })).toEqual({ ok: false, error: "Turnstile verification unavailable", status: 502 })
  })
})

describe("turnstile helpers", () => {
  it("identifies the Cloudflare always-pass test secret", () => {
    expect(isTurnstileTestSecret(TURNSTILE_TEST_SECRET_PASS)).toBe(true)
    expect(isTurnstileTestSecret(FAKE_REAL_SECRET)).toBe(false)
  })

  it("falls back to the test secret outside production and fails closed in production", () => {
    expect(resolveTurnstileSecret({ NODE_ENV: "development" })).toBe(TURNSTILE_TEST_SECRET_PASS)
    expect(resolveTurnstileSecret({ NODE_ENV: "production" })).toBe("")
    expect(resolveTurnstileSecret({ NODE_ENV: "development", LIMETRY_STATIC_EXPORT: "1" })).toBe("")
    expect(resolveTurnstileSecret({ NODE_ENV: "production", TURNSTILE_SECRET_KEY: FAKE_REAL_SECRET })).toBe(FAKE_REAL_SECRET)
  })

  it("parses comma-separated hostnames case-insensitively", () => {
    expect([...parseTurnstileHostnames(" Limetry.org, , www.limetry.com ")]).toEqual([
      "limetry.org",
      "www.limetry.com",
    ])
    expect(parseTurnstileHostnames(undefined).size).toBe(0)
  })
})
