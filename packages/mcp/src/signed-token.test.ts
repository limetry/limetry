/**
 * Unit tests for HMAC-signed OAuth tokens.
 */

import { describe, expect, it } from "vitest"

import { isExpired, signToken, verifyToken } from "./oauth/signed-token.js"

describe("signed-token", () => {
  it("round-trips a payload", () => {
    const token = signToken({ typ: "access", limetry_token: "secret", exp: 9_999_999_999 }, "test-secret")
    const payload = verifyToken(token, "test-secret")
    expect(payload).toMatchObject({ typ: "access", limetry_token: "secret" })
  })

  it("rejects a tampered token", () => {
    const token = signToken({ typ: "access" }, "test-secret")
    expect(verifyToken(`${token}x`, "test-secret")).toBeNull()
    expect(verifyToken(token, "other-secret")).toBeNull()
  })

  it("detects expiry", () => {
    expect(isExpired({ exp: 1 }, 2)).toBe(true)
    expect(isExpired({ exp: 10 }, 2)).toBe(false)
    expect(isExpired({}, 2)).toBe(true)
  })
})
