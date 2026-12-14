import { describe, expect, it } from "vitest"

import { toFormspreeFields } from "./formspree.js"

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
