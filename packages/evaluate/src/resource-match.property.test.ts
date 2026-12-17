import fc from "fast-check"
import { describe, it } from "vitest"

import { matchesResourcePattern } from "./resource-match.js"

/** Strings without `*`, so they are literal patterns. */
const literal = fc.string().filter((value) => !value.includes("*"))

describe("matchesResourcePattern (property-based)", () => {
  it("matches a literal pattern only against the identical resource", () => {
    fc.assert(
      fc.property(fc.string(), literal, (resource, pattern) => {
        return matchesResourcePattern(resource, pattern) === (resource === pattern)
      }),
    )
  })

  it("matches every resource against a bare wildcard", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (resource, suffix) => {
        return matchesResourcePattern(resource, `*${suffix}`)
      }),
    )
  })

  it("matches any resource that extends a wildcard pattern's prefix", () => {
    fc.assert(
      fc.property(literal, fc.string(), fc.string(), (prefix, rest, tail) => {
        return matchesResourcePattern(`${prefix}${rest}`, `${prefix}*${tail}`)
      }),
    )
  })

  it("rejects resources that do not start with the wildcard prefix", () => {
    fc.assert(
      fc.property(literal, fc.string(), fc.string(), (prefix, resource, tail) => {
        fc.pre(!resource.startsWith(prefix))
        return !matchesResourcePattern(resource, `${prefix}*${tail}`)
      }),
    )
  })

  it("never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (resource, pattern) => {
        return typeof matchesResourcePattern(resource, pattern) === "boolean"
      }),
    )
  })
})
