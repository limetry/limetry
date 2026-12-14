import { describe, expect, it } from "vitest"

import { CONTACT_HONEYPOT_FIELD, CONTACT_HONEYPOT_STYLE, contactGuardFields } from "./contact-form-guard"

describe("contactGuardFields", () => {
  it("sends the honeypot value and the rounded fill time", () => {
    expect(contactGuardFields("", 1_000.4, 9_500.9)).toEqual({ website: "", formElapsedMs: 8_501 })
    expect(contactGuardFields("https://spam.example", 0, 200)).toEqual({
      website: "https://spam.example",
      formElapsedMs: 200,
    })
  })

  it("leaves out the fill time when the mount time is unknown", () => {
    expect(contactGuardFields("", null, 5_000)).toEqual({ website: "" })
  })

  it("treats a missing or non-text honeypot as empty and never sends a negative time", () => {
    expect(contactGuardFields(null, 5_000, 4_000)).toEqual({ website: "", formElapsedMs: 0 })
  })

  it("names and hides the honeypot field off screen", () => {
    expect(CONTACT_HONEYPOT_FIELD).toBe("website")
    expect(CONTACT_HONEYPOT_STYLE).toMatchObject({ position: "absolute", overflow: "hidden" })
  })
})
