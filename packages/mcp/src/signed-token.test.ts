/**
 * Unit tests for AES-GCM sealed OAuth tokens.
 */

import { describe, expect, it } from "vitest"

import {
  isExpired,
  isSealedTokenShape,
  SEALED_TOKEN_PREFIX,
  signToken,
  verifyToken,
} from "./oauth/signed-token.js"

describe("signed-token", () => {
  it("round-trips a payload without exposing plaintext claims", () => {
    const token = signToken(
      { typ: "access", limetry_token: "secret", exp: 9_999_999_999 },
      "test-secret",
    )
    expect(token.startsWith(SEALED_TOKEN_PREFIX)).toBe(true)
    expect(token.includes("secret")).toBe(false)
    expect(Buffer.from(token.slice(SEALED_TOKEN_PREFIX.length), "base64url").toString("utf8"))
      .not.toContain("secret")
    const payload = verifyToken(token, "test-secret")
    expect(payload).toMatchObject({ typ: "access", limetry_token: "secret" })
  })

  it("rejects a tampered token", () => {
    const token = signToken({ typ: "access", exp: 9_999_999_999 }, "test-secret")
    expect(verifyToken(`${token}x`, "test-secret")).toBeNull()
    expect(verifyToken(token, "other-secret")).toBeNull()
    expect(isSealedTokenShape(token)).toBe(true)
    expect(isSealedTokenShape("limetry_static_key")).toBe(false)
  })

  it("detects expiry", () => {
    expect(isExpired({ exp: 1 }, 2)).toBe(true)
    expect(isExpired({ exp: 10 }, 2)).toBe(false)
    expect(isExpired({}, 2)).toBe(true)
  })
})
