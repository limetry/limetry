/**
 * Unit tests for the Limetry HTTP client helpers.
 */

import { afterEach, describe, expect, it, vi } from "vitest"

import { createLimetryClient } from "./limetry-client.js"

describe("createLimetryClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("POSTs JSON with bearer auth and strips trailing slash from baseUrl", async () => {
    const fetchMock = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>(
      async () => Response.json({ ok: true }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createLimetryClient({
      apiKey: "secret-key",
      baseUrl: "https://api.example.test/",
    })
    await expect(client.fetch("/v1/policy/evaluate", { a: 1 })).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("https://api.example.test/v1/policy/evaluate")
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer secret-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ a: 1 }),
    })
  })

  it("omits body for GET via fetch helper", async () => {
    const fetchMock = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>(
      async () => Response.json({ items: [] }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createLimetryClient({
      apiKey: "k",
      baseUrl: "https://api.example.test",
    })
    await client.fetch("/v1/audit", null, "GET")

    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      method: "GET",
      body: undefined,
    })
  })

  it("GETs with bearer auth via get()", async () => {
    const fetchMock = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>(
      async () => Response.json({ status: "pending" }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const client = createLimetryClient({
      apiKey: "tok",
      baseUrl: "https://api.example.test",
    })
    await expect(client.get("/v1/approvals?status=pending")).resolves.toEqual({
      status: "pending",
    })

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/v1/approvals?status=pending",
      { headers: { Authorization: "Bearer tok" } },
    )
  })
})
