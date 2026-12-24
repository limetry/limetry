import { afterEach, describe, expect, it, vi } from "vitest"

import { brevoContactAdapter } from "./client/brevo.js"
import { resendContactAdapter } from "./client/resend.js"
import { resolveTurnstileSiteKey, TURNSTILE_TEST_SITEKEY_INVISIBLE } from "./client/turnstile.js"
import { createBrevoContactProvider } from "./contact/brevo.js"
import { createResendContactProvider } from "./contact/resend.js"
import { parseContactMessage } from "./contact/validate.js"
import { prefersHtml, renderAskApiStatusHtml } from "./presentation/status-html.js"
import { clientIpFromHeaders, consumeContactRateLimit } from "./turnstile/rate-limit.js"

const mailConfig = {
  apiKey: "test-key",
  fromEmail: "hello@limetry.org",
  fromName: "Limetry",
  toEmail: "team@limetry.org",
}

const message = {
  name: "Ada <Lovelace>",
  email: "ada@example.com",
  message: "Hello & \"welcome\" to the engine.",
  company: "Analytical",
  source: "contact-page",
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("status html", () => {
  it("renders a 404 page with an escaped path", () => {
    const html = renderAskApiStatusHtml("not-found", "/api/<x>&\"y\"")
    expect(html).toContain("<title>Limetry API — 404</title>")
    expect(html).toContain("Endpoint not in the policy catalog")
    expect(html).toContain("Requested: /api/&lt;x&gt;&amp;&quot;y&quot;")
  })

  it("renders a 500 page without a path block", () => {
    const html = renderAskApiStatusHtml("error")
    expect(html).toContain("<title>Limetry API — 500</title>")
    expect(html).toContain("Unexpected outcome in the audit trail")
    expect(html).not.toContain("Requested:")
  })

  it("prefers HTML only when text/html comes before JSON", () => {
    expect(prefersHtml(undefined)).toBe(false)
    expect(prefersHtml("application/json")).toBe(false)
    expect(prefersHtml("TEXT/HTML,*/*")).toBe(true)
    expect(prefersHtml("text/html, application/json")).toBe(true)
    expect(prefersHtml("application/json, text/html")).toBe(false)
  })
})

describe("client contact adapters", () => {
  it("posts fields to the configured endpoint and returns detail", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, detail: "sent" })))
    vi.stubGlobal("fetch", fetchMock)
    const result = await brevoContactAdapter.submit({
      fields: { name: "Ada" },
      config: { endpoint: "https://example.test/contact" },
    } as never)
    expect(result).toEqual({ ok: true, detail: "sent" })
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.test/contact",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Ada" }) }),
    )
  })

  it("defaults to /api/contact and surfaces server errors", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "nope" })))
    vi.stubGlobal("fetch", fetchMock)
    expect(await resendContactAdapter.submit({ fields: {} } as never)).toEqual({
      ok: false,
      error: "nope",
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/contact")
    expect(resendContactAdapter.id).toBe("resend")
  })

  it("uses a generic error for non-JSON failures and network errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad gateway", { status: 502 })))
    expect(await brevoContactAdapter.submit({ fields: {} } as never)).toEqual({
      ok: false,
      error: "Unable to send the form. Please try again.",
    })
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline")
    }))
    expect(await brevoContactAdapter.submit({ fields: {} } as never)).toEqual({
      ok: false,
      error: "Unable to send the form. Please try again.",
    })
  })
})

describe("client turnstile site key", () => {
  it("prefers configured keys and falls back outside production", () => {
    expect(resolveTurnstileSiteKey({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: " next " })).toBe("next")
    expect(resolveTurnstileSiteKey({ EXPO_PUBLIC_TURNSTILE_SITE_KEY: "expo" })).toBe("expo")
    expect(resolveTurnstileSiteKey({ NODE_ENV: "production" })).toBe("")
    expect(resolveTurnstileSiteKey({ NODE_ENV: "development" })).toBe(
      TURNSTILE_TEST_SITEKEY_INVISIBLE,
    )
    expect(typeof resolveTurnstileSiteKey()).toBe("string")
  })
})

describe("server contact providers", () => {
  it("sends through Brevo with escaped HTML rows", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      new Response(JSON.stringify({ messageId: "brevo-1" }), { status: 201 }))
    vi.stubGlobal("fetch", fetchMock)
    const provider = createBrevoContactProvider(mailConfig)
    expect(provider.id).toBe("brevo")
    expect(await provider.send(message)).toEqual({ ok: true, messageId: "brevo-1" })
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe("https://api.brevo.com/v3/smtp/email")
    const body = JSON.parse(String(init?.body)) as { htmlContent: string, replyTo: unknown }
    expect(body.htmlContent).toContain("Ada &lt;Lovelace&gt;")
    expect(body.htmlContent).toContain("Company")
    expect(body.htmlContent).toContain("Source")
    expect(body.replyTo).toEqual({ email: "ada@example.com", name: "Ada <Lovelace>" })
  })

  it("reports Brevo failures with detail or status", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("quota exceeded", { status: 429 })))
    const provider = createBrevoContactProvider(mailConfig)
    const minimal = { name: "Ada", email: "ada@example.com", message: "Hello there friend" }
    expect(await provider.send(minimal)).toEqual({ ok: false, status: 429, error: "quota exceeded" })

    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })))
    expect(await provider.send(minimal)).toEqual({
      ok: false,
      status: 500,
      error: "Brevo responded with 500",
    })

    vi.stubGlobal("fetch", vi.fn(async () => new Response("not json", { status: 200 })))
    expect(await provider.send(minimal)).toEqual({ ok: true, messageId: undefined })
  })

  it("sends through Resend with a named sender and text body", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      new Response(JSON.stringify({ id: "re_1" })))
    vi.stubGlobal("fetch", fetchMock)
    const provider = createResendContactProvider(mailConfig)
    expect(provider.id).toBe("resend")
    expect(await provider.send(message)).toEqual({ ok: true, messageId: "re_1" })
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe("https://api.resend.com/emails")
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-key" })
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body.from).toBe("Limetry <hello@limetry.org>")
    expect(body.text).toContain("Company: Analytical")
    expect(body.text).toContain("Source: contact-page")
    expect(body.html).toContain("&amp; &quot;welcome&quot;")
  })

  it("reports Resend failures and handles a bare sender", async () => {
    const provider = createResendContactProvider({ ...mailConfig, fromName: "" })
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      new Response("", { status: 422 }))
    vi.stubGlobal("fetch", fetchMock)
    const minimal = { name: "Ada", email: "ada@example.com", message: "Hello there friend" }
    expect(await provider.send(minimal)).toEqual({
      ok: false,
      status: 422,
      error: "Resend responded with 422",
    })
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>
    expect(body.from).toBe("hello@limetry.org")
    expect(String(body.text)).not.toContain("Company:")

    vi.stubGlobal("fetch", vi.fn(async () => new Response("invalid from", { status: 400 })))
    expect(await provider.send(minimal)).toEqual({ ok: false, status: 400, error: "invalid from" })

    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })))
    expect(await provider.send(minimal)).toEqual({ ok: true, messageId: undefined })
  })
})

describe("contact validation edge cases", () => {
  const valid = { name: "Ada", email: "ada@example.com", message: "Hello there friend" }

  it("rejects non-objects and each oversized field", () => {
    expect(parseContactMessage(null)).toEqual({ ok: false, error: "Expected a JSON object" })
    expect(parseContactMessage("text")).toEqual({ ok: false, error: "Expected a JSON object" })
    expect(parseContactMessage({ ...valid, email: `${"a".repeat(250)}@x.io` })).toMatchObject({
      ok: false,
      error: "A valid email is required",
    })
    expect(parseContactMessage({ ...valid, company: "c".repeat(161) })).toMatchObject({
      error: "Company must be at most 160 characters",
    })
    expect(parseContactMessage({ ...valid, source: "s".repeat(81) })).toMatchObject({
      error: "Source must be at most 80 characters",
    })
    expect(parseContactMessage({ ...valid, name: 7, email: 7, message: 7 })).toMatchObject({
      ok: false,
    })
  })
})

describe("contact rate limit", () => {
  it("blocks after the max within the window and reports retry-after", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"))
    const key = `test:${Math.random()}`
    expect(consumeContactRateLimit({ key, max: 2, windowMs: 10_000 })).toEqual({ allowed: true })
    expect(consumeContactRateLimit({ key, max: 2, windowMs: 10_000 })).toEqual({ allowed: true })
    vi.advanceTimersByTime(2_500)
    expect(consumeContactRateLimit({ key, max: 2, windowMs: 10_000 })).toEqual({
      allowed: false,
      retryAfterSec: 8,
    })
    vi.advanceTimersByTime(8_000)
    expect(consumeContactRateLimit({ key, max: 2, windowMs: 10_000 })).toEqual({ allowed: true })
  })

  it("uses defaults and an unknown key for blanks", () => {
    for (let i = 0; i < 5; i += 1) {
      consumeContactRateLimit({ key: "   " })
    }
    const blocked = consumeContactRateLimit({ key: "" })
    expect(blocked.allowed).toBe(false)
  })

  it("reads client IPs from proxy headers in priority order", () => {
    expect(clientIpFromHeaders({ "cloudfront-viewer-address": "1.2.3.4:5678" })).toBe("1.2.3.4")
    expect(clientIpFromHeaders({ "cloudfront-viewer-address": "2001:db8:0:1::5:5678" })).toBe(
      "2001:db8:0:1::5",
    )
    expect(clientIpFromHeaders({ "cloudfront-viewer-address": ":99" })).toBe(":99")
    expect(clientIpFromHeaders({ "x-forwarded-for": " 5.6.7.8 , 9.9.9.9" })).toBe("5.6.7.8")
    expect(clientIpFromHeaders({ "x-forwarded-for": " ," })).toBe("unknown")
    expect(clientIpFromHeaders({ "x-forwarded-for": ["10.0.0.1, 10.0.0.2"] })).toBe("10.0.0.1")
    expect(clientIpFromHeaders({ "x-forwarded-for": [" ,x"] })).toBe("unknown")
    expect(clientIpFromHeaders({ "x-real-ip": "11.11.11.11" })).toBe("11.11.11.11")
    expect(clientIpFromHeaders({})).toBe("unknown")
  })
})
