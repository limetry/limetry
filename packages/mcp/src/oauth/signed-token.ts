/**
 * Authenticated-encrypted OAuth tokens for Lambda-friendly MCP auth.
 *
 * Payloads (including Limetry API keys) are sealed with AES-256-GCM so browser
 * redirects and client-held access tokens cannot recover secrets by decoding.
 *
 * @packageDocumentation
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"

/** Compact sealed-token prefix (version 1). */
export const SEALED_TOKEN_PREFIX = "lm1."

/**
 * Derives a 256-bit AES key from the OAuth signing secret.
 *
 * @param secret - Shared OAuth signing secret.
 * @returns 32-byte key.
 */
function deriveKey(secret: string): Buffer {
  // Domain-separated digest of the deployment secret (not password storage).
  // codeql[js/insufficient-password-hash]: key derivation for AES-GCM; secret is a
  // high-entropy deployment credential, not a user password.
  return createHash("sha256")
    .update("limetry-mcp-oauth-v1\0")
    .update(secret)
    .digest()
}

/**
 * Seals a JSON payload with AES-256-GCM.
 *
 * @param payload - JSON-serializable claims.
 * @param secret - Shared signing/encryption secret.
 * @returns Compact `lm1.` token.
 */
export function signToken(payload: Record<string, unknown>, secret: string): string {
  const key = deriveKey(secret)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8")
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  const packed = Buffer.concat([iv, ciphertext, tag])
  return `${SEALED_TOKEN_PREFIX}${packed.toString("base64url")}`
}

/**
 * Opens and verifies a token from {@link signToken}.
 *
 * @param token - Compact sealed token.
 * @param secret - Shared signing/encryption secret.
 * @returns Parsed payload, or `null` when invalid.
 */
export function verifyToken(
  token: string,
  secret: string,
): Record<string, unknown> | null {
  if (!token.startsWith(SEALED_TOKEN_PREFIX)) {
    return null
  }
  const packedB64 = token.slice(SEALED_TOKEN_PREFIX.length)
  let packed: Buffer
  try {
    packed = Buffer.from(packedB64, "base64url")
  } catch {
    return null
  }
  // iv (12) + tag (16) + at least 1 byte ciphertext
  if (packed.length < 12 + 16 + 1) {
    return null
  }
  const iv = packed.subarray(0, 12)
  const tag = packed.subarray(packed.length - 16)
  const ciphertext = packed.subarray(12, packed.length - 16)
  try {
    const key = deriveKey(secret)
    const decipher = createDecipheriv("aes-256-gcm", key, iv)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    const parsed = JSON.parse(plaintext.toString("utf8")) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Returns whether a bearer string looks like one of our sealed OAuth tokens.
 *
 * @param token - Raw Authorization bearer value.
 * @returns True when the token uses the sealed-token envelope.
 */
export function isSealedTokenShape(token: string): boolean {
  return token.startsWith(SEALED_TOKEN_PREFIX)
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

/**
 * Constant-time string equality for short secrets.
 *
 * @param left - First string.
 * @param right - Second string.
 * @returns Whether both strings are equal.
 */
export function safeEqualString(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) {
    return false
  }
  return timingSafeEqual(a, b)
}
