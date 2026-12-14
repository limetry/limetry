import { describe, expect, it } from "vitest"

import { assessContactSpam, looksLikeRandomToken } from "./spam.js"

describe("looksLikeRandomToken", () => {
  it("flags random mixed-case letter strings", () => {
    expect(looksLikeRandomToken("rKKISazfTqbAtXllWEoup")).toBe(true)
    expect(looksLikeRandomToken("zxDMEtgCbjEOeNlQmLeeZvtj")).toBe(true)
    expect(looksLikeRandomToken("VTDASgyZeJkdHcrUyngwPBj")).toBe(true)
  })

  it("leaves real names and words alone", () => {
    for (const value of ["Ada Lovelace", "McDonald", "eBayMotorsUSA", "McDonaldsMcCafe", "DeShawn", "Hello"]) {
      expect(looksLikeRandomToken(value)).toBe(false)
    }
  })
})

describe("assessContactSpam", () => {
  const realFields = ["Ada Lovelace", "Analytical Engines", "We would like a demo of the policy engine."]

  it("passes a normal submission", () => {
    expect(assessContactSpam({ honeypot: "", elapsedMs: 25_000, textFields: realFields })).toEqual([])
  })

  it("passes a submission from an older client without the new fields", () => {
    expect(assessContactSpam({ textFields: realFields })).toEqual([])
  })

  it("flags a filled honeypot", () => {
    expect(assessContactSpam({ honeypot: "https://spam.example", elapsedMs: 25_000, textFields: realFields }))
      .toEqual(["honeypot"])
  })

  it("flags a submit faster than a person can type", () => {
    expect(assessContactSpam({ elapsedMs: 400, textFields: realFields })).toEqual(["too_fast"])
  })

  it("flags random text", () => {
    expect(assessContactSpam({
      elapsedMs: 25_000,
      textFields: ["rKKISazfTqbAtXllWEoup", "zxDMEtgCbjEOeNlQmLeeZvtj", "zXmgWoAkaWRtxmbgQpLx"],
    })).toEqual(["random_text"])
  })

  it("ignores empty and missing text fields", () => {
    expect(assessContactSpam({ elapsedMs: 25_000, textFields: [undefined, "  ", "Ada Lovelace"] })).toEqual([])
  })

  it("lets one handle-like field through when the rest looks real and timing is known", () => {
    expect(assessContactSpam({
      elapsedMs: 25_000,
      textFields: ["rKKISazfTqbAtXllWEoup", "We would like a demo of the policy engine."],
    })).toEqual([])
  })

  it("flags one random field when it is the only text or timing is unknown", () => {
    expect(assessContactSpam({ elapsedMs: 25_000, textFields: ["rKKISazfTqbAtXllWEoup"] })).toEqual(["random_text"])
    expect(assessContactSpam({
      elapsedMs: Number.NaN,
      textFields: ["rKKISazfTqbAtXllWEoup", "We would like a demo of the policy engine."],
    })).toEqual(["random_text"])
  })
})
