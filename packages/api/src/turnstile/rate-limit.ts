/**
 * Lightweight in-process rate limits for the public contact and Ask Limetry
 * endpoints.
 *
 * Complements Turnstile: tokens are single-use, but direct API abuse and
 * token-farming still need a cheap ceiling before Brevo/Resend.
 *
 * Lambda instances are ephemeral — this is best-effort per isolate, not a
 * global Redis throttle. Prefer Redis later if abuse volume requires it.
 */

import { isIPv6 } from "node:net"

/** Most clients tracked by one limiter before the least recent is dropped. */
const DEFAULT_MAX_KEYS = 10_000

export type ContactRateLimitOptions = {
  /** Max requests per window (default 5). */
  max?: number
  /** Window length in ms (default 60_000). */
  windowMs?: number
  /** Key — usually client IP. */
  key: string
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false, retryAfterSec: number }

/**
 * Creates a sliding-window limiter with its own bounded set of clients.
 *
 * @param maxKeys - Most clients tracked at once.
 * @returns Function that records an attempt and says whether it is allowed.
 */
export function createRateLimiter(
  maxKeys = DEFAULT_MAX_KEYS,
): (options: ContactRateLimitOptions) => RateLimitResult {
  const buckets = new Map<string, number[]>()
  return (options) => {
    const max = options.max ?? 5
    const windowMs = options.windowMs ?? 60_000
    const now = Date.now()
    const key = options.key.trim() || "unknown"
    const timestamps = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs)
    // Re-insert so Map order runs from least to most recently seen.
    buckets.delete(key)
    buckets.set(key, timestamps)
    if (buckets.size > maxKeys) {
      const oldestKey = buckets.keys().next().value
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey)
      }
    }
    if (timestamps.length >= max) {
      const oldest = timestamps[0] ?? now
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))
      return { allowed: false, retryAfterSec }
    }
    timestamps.push(now)
    return { allowed: true }
  }
}

/**
 * Returns whether the key is allowed and records the attempt when allowed.
 */
export const consumeContactRateLimit = createRateLimiter()

/**
 * Reads the IP from a `CloudFront-Viewer-Address` value (`ip:port`; IPv6 is not
 * bracketed, so only the last segment is the port).
 *
 * @param value - Header value.
 * @returns IP address without the port.
 */
function viewerAddressIp(value: string): string {
  return value.replace(/:\d+$/, "") || value
}

/**
 * Groups an address for rate limiting: IPv4 as is, IPv6 by /64, because one
 * subscriber normally controls a whole /64.
 *
 * @param ip - Client IP address.
 * @returns Stable key for the client.
 */
export function rateLimitClientKey(ip: string): string {
  const address = ip.replace(/^::ffff:(?=\d+\.)/i, "").replace(/%.*$/, "")
  if (!isIPv6(address)) {
    return address
  }
  const [head = "", tail] = address.toLowerCase().split("::")
  const groups = head ? head.split(":") : []
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(":") : []
    // A dotted IPv4 tail fills two groups.
    const tailLength = tailGroups.length + (tail.includes(".") ? 1 : 0)
    groups.push(...Array<string>(8 - groups.length - tailLength).fill("0"), ...tailGroups)
  }
  const prefix = groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16))
  return `${prefix.join(":")}::/64`
}

/**
 * Client address that the caller cannot choose.
 *
 * @param request - Socket address (Lambda source IP) and headers.
 * @param isOriginVerified - True when the request is known to come from CloudFront.
 * @returns CloudFront's viewer address when it can be trusted; else the socket address.
 */
export function trustedClientIp(
  request: { ip: string, headers: Record<string, string | string[] | undefined> },
  isOriginVerified: boolean,
): string {
  const viewer = request.headers["cloudfront-viewer-address"]
  if (isOriginVerified && typeof viewer === "string" && viewer.length > 0) {
    return viewerAddressIp(viewer)
  }
  return request.ip
}

/**
 * Best-effort client IP from common proxy headers.
 */
export function clientIpFromHeaders(
  headers: Record<string, string | string[] | undefined>,
): string {
  const cf = headers["cloudfront-viewer-address"]
  if (typeof cf === "string" && cf.length > 0) {
    // e.g. "1.2.3.4:12345"
    return viewerAddressIp(cf)
  }
  const forwarded = headers["x-forwarded-for"]
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0]?.trim() || "unknown"
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(",")[0]?.trim() || "unknown"
  }
  const realIp = headers["x-real-ip"]
  if (typeof realIp === "string" && realIp.length > 0) {
    return realIp
  }
  return "unknown"
}
