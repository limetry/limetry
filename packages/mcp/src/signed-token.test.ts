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

describe("signed-token edge cases", () => {
  it("rejects short packets and non-object payloads", async () => {
    const { createCipheriv, createHash, randomBytes } = await import("node:crypto")
    expect(verifyToken("plain-token", "s")).toBeNull()
    expect(verifyToken(`${SEALED_TOKEN_PREFIX}${Buffer.alloc(10).toString("base64url")}`, "s")).toBeNull()

    // Seal a JSON array with the same scheme to reach the non-object branch.
    const sealArray = (secret: string) => {
      const key = createHash("sha256").update("limetry-mcp-oauth-v1\0").update(secret).digest()
      const iv = randomBytes(12)
      const cipher = createCipheriv("aes-256-gcm", key, iv)
      const body = Buffer.concat([cipher.update("[1,2]"), cipher.final()])
      return `${SEALED_TOKEN_PREFIX}${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`
    }
    expect(verifyToken(sealArray("s"), "s")).toBeNull()
  })

  it("compares secrets in constant time", async () => {
    const { safeEqualString } = await import("./oauth/signed-token.js")
    expect(safeEqualString("abc", "abc")).toBe(true)
    expect(safeEqualString("abc", "abd")).toBe(false)
    expect(safeEqualString("abc", "abcd")).toBe(false)
  })
})
