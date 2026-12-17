import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { matchesResourcePattern } from "./resource-match.js"

/** Strings without `*`, so they are literal patterns. */
const literal = fc.string().filter((value) => !value.includes("*"))

describe("matchesResourcePattern (property-based)", () => {
  it("matches a literal pattern only against the identical resource", () => {
    fc.assert(
      fc.property(fc.string(), literal, (resource, pattern) => {
        expect(matchesResourcePattern(resource, pattern)).toBe(resource === pattern)
      }),
    )
  })

  it("matches every resource against a bare wildcard", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (resource, suffix) => {
        expect(matchesResourcePattern(resource, `*${suffix}`)).toBe(true)
      }),
    )
  })

  it("matches any resource that extends a wildcard pattern's prefix", () => {
    fc.assert(
      fc.property(literal, fc.string(), fc.string(), (prefix, rest, tail) => {
        expect(matchesResourcePattern(`${prefix}${rest}`, `${prefix}*${tail}`)).toBe(true)
      }),
    )
  })

  it("rejects resources that do not start with the wildcard prefix", () => {
    fc.assert(
      fc.property(literal, fc.string(), fc.string(), (prefix, resource, tail) => {
        fc.pre(!resource.startsWith(prefix))
        expect(matchesResourcePattern(resource, `${prefix}*${tail}`)).toBe(false)
      }),
    )
  })

  it("never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (resource, pattern) => {
        expect(typeof matchesResourcePattern(resource, pattern)).toBe("boolean")
      }),
    )
  })
})
