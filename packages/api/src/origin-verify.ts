/**
 * Optional check that a request came through the site's CDN.
 *
 * CloudFront adds a secret header to origin requests; when the matching env var
 * is set, requests without it are refused before any work is done.
 */

import { createHash, timingSafeEqual } from "node:crypto"

import type { FastifyInstance } from "fastify"

/** Header the CDN adds to origin requests. */
export const ORIGIN_VERIFY_HEADER = "x-limetry-origin-verify"

/** Routes that answer without the header so uptime checks can call the origin. */
const EXEMPT_ROUTES = new Set(["/health", "/api/health"])

/**
 * Resolves the expected header value.
 *
 * @param env - Process env or override map.
 * @returns Secret, or undefined when the check is off.
 */
export function resolveOriginVerifySecret(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return env.LIMETRY_ORIGIN_VERIFY_SECRET?.trim() || undefined
}

/**
 * Compares two strings in constant time, whatever their lengths.
 *
 * @param actual - Received value.
 * @param expected - Configured secret.
 * @returns True when equal.
 */
function safeEqual(actual: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(digest(actual), digest(expected))
}

/**
 * Refuses requests without the CDN header on every route except health checks.
 * Register before any other hook or route.
 *
 * @param app - Fastify instance.
 * @param secret - Expected header value.
 */
export function requireOriginVerification(app: FastifyInstance, secret: string): void {
  app.addHook("onRequest", async (request, reply) => {
    if (EXEMPT_ROUTES.has(request.routeOptions.url ?? "")) {
      return
    }
    const header = request.headers[ORIGIN_VERIFY_HEADER]
    if (typeof header !== "string" || !safeEqual(header, secret)) {
      return reply.status(403).send({
        error: "forbidden",
        message: "Call this API through the public site.",
      })
    }
  })
}
