/**
 * Compact HMAC-signed tokens for Lambda-friendly OAuth (no shared session store).
 *
 * @packageDocumentation
 */

import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Signs a JSON payload with HMAC-SHA256.
 *
 * @param payload - JSON-serializable claims.
 * @param secret - Shared signing secret.
 * @returns `base64url(payload).base64url(sig)` token.
 */
export function signToken(payload: Record<string, unknown>, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  // codeql[js/insufficient-password-hash]: HMAC-SHA256 authenticates token bytes; not password storage.
  const sig = createHmac("sha256", secret).update(body).digest("base64url")
  return `${body}.${sig}`
}

/**
 * Verifies and parses a token from {@link signToken}.
 *
 * @param token - Compact token.
 * @param secret - Shared signing secret.
 * @returns Parsed payload, or `null` when invalid.
 */
export function verifyToken(
  token: string,
  secret: string,
): Record<string, unknown> | null {
  const parts = token.split(".")
  if (parts.length !== 2) {
    return null
  }
  const [body, sig] = parts
  if (!body || !sig) {
    return null
  }
  // codeql[js/insufficient-password-hash]: HMAC verify for signed tokens; not password storage.
  const expected = createHmac("sha256", secret).update(body).digest("base64url")
  const left = Buffer.from(sig)
  const right = Buffer.from(expected)
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Returns true when `exp` (unix seconds) is missing or in the past.
 *
 * @param payload - Token claims.
 * @param nowSec - Current unix time in seconds.
 * @returns Whether the token is expired.
 */
export function isExpired(
  payload: Record<string, unknown>,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  const exp = payload.exp
  if (typeof exp !== "number") {
    return true
  }
  return exp <= nowSec
}
