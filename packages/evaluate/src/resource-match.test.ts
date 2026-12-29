import { describe, expect, it } from "vitest"

import { isResourceAllowed, isResourceRestricted, matchesResourcePattern, resourceKey } from "./resource-match.js"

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

describe("isResourceAllowed", () => {
  it.each([
    ["file:/work/src/a.ts", "file:/work/*"],
    ["file:/work/src/../a.ts", "file:/work/*"],
    ["file:/work/100% done.md", "file:/work/*"],
    ["file:/work//a.ts", "file:/work/*"],
    ["https://api.example.com/a//b?next=../../..", "https://api.example.com/a//*"],
    ["orders/../users/1", "orders/../users/1"],
    ["file:/work/.config", "file:/work/.*"],
    ["anything at all", "*"],
  ])("allows %s under %s", (resource, pattern) => {
    expect(isResourceAllowed(resource, pattern)).toBe(true)
  })

  it.each([
    ["file:/work/../etc/shadow", "file:/work/*"],
    ["file:/work/%2e%2e/etc/shadow", "file:/work/*"],
    ["file:/work/%252e%252e%252fetc", "file:/work/*"],
    ["file:/work/..\\..\\etc", "file:/work/*"],
    ["file:/work/a?/../../etc/shadow", "file:/work/*"],
    ["https://api.example.com/v1/%3F/%2e%2e/%2e%2e/admin", "https://api.example.com/v1/*"],
    ["orders/../users/1", "orders/*"],
    ["git:origin/feature/x:refs/heads/main", "git:origin/feature/*"],
    [" file:/work/a.ts", "file:/work/*"],
    ["File:/Work/a.ts", "file:/work/*"],
  ])("does not allow %s under %s", (resource, pattern) => {
    expect(isResourceAllowed(resource, pattern)).toBe(false)
  })
})

describe("isResourceRestricted", () => {
  it.each([
    ["file:/work/./.env", "file:/work/.env*"],
    ["file:/work//.ENV.local", "file:/work/.env*"],
    ["file:/work/src/../.git/config", "file:/work/.git/*"],
    ["git:origin/refs/heads/main", "git:origin/main"],
    ["git:origin/+HEAD:main", "git:origin/main"],
    ["git:origin/heads/main", "git:origin/main"],
    ["vendor: Blocked-co", "vendor:blocked-*"],
    ["vendor:blo\u200bcked-co", "vendor:blocked-*"],
    ["vendor:\uff42locked-co", "vendor:blocked-*"],
    ["orders/1", "Orders/*"],
  ])("restricts %s under %s", (resource, pattern) => {
    expect(isResourceRestricted(resource, pattern)).toBe(true)
  })

  it.each([
    ["git:origin/feature/main", "git:origin/main"],
    ["git:origin/main-hotfix", "git:origin/main"],
    ["file:/work/src/env.ts", "file:/work/.env*"],
    ["vendor:not-blocked-co", "vendor:blocked-*"],
    ["git:origin", "git:origin/main"],
  ])("does not restrict %s under %s", (resource, pattern) => {
    expect(isResourceRestricted(resource, pattern)).toBe(false)
  })
})

describe("resourceKey", () => {
  it("gives spellings of one target the same key", () => {
    expect(resourceKey("vendor: ACME%20Co")).toBe(resourceKey("vendor:acme co"))
    expect(resourceKey("file:/a/./b/")).toBe("file:/a/b/")
    expect(resourceKey("vendor:%E0%A4%A")).toBe("vendor:%e0%a4%a")
    expect(resourceKey("file:/..")).toBe("file:/")
  })
})
