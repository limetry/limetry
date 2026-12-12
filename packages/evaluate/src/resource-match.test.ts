import { describe, expect, it } from "vitest"

import { matchesResourcePattern } from "./resource-match.js"

describe("matchesResourcePattern", () => {
  it("matches an identical resource and pattern", () => {
    expect(matchesResourcePattern("orders/123", "orders/123")).toBe(true)
  })

  it("rejects a different resource without a wildcard", () => {
    expect(matchesResourcePattern("orders/123", "orders/456")).toBe(false)
  })

  it("rejects a resource that merely starts with the pattern", () => {
    expect(matchesResourcePattern("orders/123/items", "orders/123")).toBe(false)
  })

  it("matches a wildcard prefix pattern", () => {
    expect(matchesResourcePattern("orders/123", "orders/*")).toBe(true)
  })

  it("rejects a resource outside the wildcard prefix", () => {
    expect(matchesResourcePattern("users/123", "orders/*")).toBe(false)
  })

  it("matches any resource against a bare wildcard", () => {
    expect(matchesResourcePattern("orders/123", "*")).toBe(true)
    expect(matchesResourcePattern("", "*")).toBe(true)
  })

  it("matches the prefix before the first wildcard only", () => {
    expect(matchesResourcePattern("orders/123/items/9", "orders/*/items/*")).toBe(true)
    expect(matchesResourcePattern("orders/123", "orders/*/items/*")).toBe(true)
    expect(matchesResourcePattern("users/123/items/9", "orders/*/items/*")).toBe(false)
  })

  it("matches an empty pattern only against an empty resource", () => {
    expect(matchesResourcePattern("", "")).toBe(true)
    expect(matchesResourcePattern("orders/123", "")).toBe(false)
  })

  it("rejects a resource shorter than the wildcard prefix", () => {
    expect(matchesResourcePattern("orders", "orders/*")).toBe(false)
  })

  it("matches a resource equal to the wildcard prefix", () => {
    expect(matchesResourcePattern("orders/", "orders/*")).toBe(true)
  })
})
