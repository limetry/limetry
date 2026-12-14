import { afterEach, describe, expect, it, vi } from "vitest"

import { formspreeContactAdapter, toFormspreeFields } from "./formspree.js"

const real = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  message: "We would like to talk about an enterprise plan.",
}

describe("toFormspreeFields", () => {
  it("sends a real submission without the spam-check fields", () => {
    expect(toFormspreeFields({ ...real, website: "", formElapsedMs: 9000 })).toEqual(real)
  })

  it("drops a submission with a filled honeypot", () => {
    expect(toFormspreeFields({ ...real, website: "http://spam.example", formElapsedMs: 9000 })).toBeNull()
  })

  it("drops a submission sent faster than a person can type", () => {
    expect(toFormspreeFields({ ...real, formElapsedMs: 200 })).toBeNull()
  })

  it("drops random-letter submissions", () => {
    expect(toFormspreeFields({
      ...real,
      name: "rKKISazfTqbAtXllWEoup",
      message: "zxDMEtgCbjEOeNlQmLeeZvtj",
      formElapsedMs: 9000,
    })).toBeNull()
  })
})

describe("formspreeContactAdapter", () => {
  const config = { formspreeFormId: "abc123" }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it("reports a missing form id", async () => {
    vi.stubEnv("NEXT_PUBLIC_FORMSPREE_FORM_ID", "")
    vi.stubEnv("EXPO_PUBLIC_FORMSPREE_FORM_ID", "")
    const result = await formspreeContactAdapter.submit({ fields: real })
    expect(result.ok).toBe(false)
  })

  it("answers flagged submissions normally without calling Formspree", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const result = await formspreeContactAdapter.submit({
      fields: { ...real, website: "http://spam.example" },
      config,
    })
    expect(result).toEqual({ ok: true, detail: "Contact form received" })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("posts real submissions without the spam-check fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }))
    const result = await formspreeContactAdapter.submit({
      fields: { ...real, website: "", formElapsedMs: 9000 },
      config,
    })
    expect(result.ok).toBe(true)
    expect(fetchSpy).toHaveBeenCalledWith("https://formspree.io/f/abc123", expect.objectContaining({
      method: "POST",
      body: JSON.stringify(real),
    }))
  })

  it("reports a Formspree error or a network failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("{}", { status: 422 }))
    expect((await formspreeContactAdapter.submit({ fields: real, config })).ok).toBe(false)
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("offline"))
    expect((await formspreeContactAdapter.submit({ fields: real, config })).ok).toBe(false)
  })
})
