import { describe, expect, it } from "vitest"

import { toFormspreeFields } from "./formspree.js"

describe("toFormspreeFields", () => {
  it("sends a filled honeypot as Formspree's _gotcha field", () => {
    expect(toFormspreeFields({ email: "bot@example.com", website: "http://spam.example", formElapsedMs: 200 }))
      .toEqual({ email: "bot@example.com", _gotcha: "http://spam.example" })
  })

  it("leaves out an empty honeypot and the fill time", () => {
    expect(toFormspreeFields({ email: "ada@example.com", website: "", formElapsedMs: 9000 }))
      .toEqual({ email: "ada@example.com" })
  })
})
