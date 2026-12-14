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
})
