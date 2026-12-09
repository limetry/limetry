/**
 * Next.js config for `\@limetry/web`: MDX via fumadocs, optional static export,
 * monorepo dotenv loading, and sync preflight before production builds.
 */
import { spawnSync } from "node:child_process"
import { EventEmitter } from "node:events"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { loadMonorepoDotenv } from "@limetry/preflight"
import { withSentryConfig } from "@sentry/nextjs/config"
import { createMDX } from "fumadocs-mdx/next"
import type { NextConfig } from "next"

EventEmitter.defaultMaxListeners = 30

const dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(dirname, "../..")

const buildNodeEnv = process.env.NODE_ENV
loadMonorepoDotenv({ path: repoRoot })
if (buildNodeEnv !== undefined) {
  Object.assign(process.env, { NODE_ENV: buildNodeEnv })
}

/**
 * Static/prod builds often load the local `.env` (localhost Cloud URL). Never
 * ship loopback `NEXT_PUBLIC_CLOUD_WEB_URL` outside development.
 */
if (
  process.env.NODE_ENV !== "development"
  && /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])/i.test(
    process.env.NEXT_PUBLIC_CLOUD_WEB_URL ?? "",
  )
) {
  process.env.NEXT_PUBLIC_CLOUD_WEB_URL = "https://limetry.com"
}

/**
 * Runs package preflight in a child process unless skip/export/test flags apply.
 *
 * Inherits monorepo `.env` (including `NEXT_PUBLIC_SENTRY_DSN` / PostHog) so
 * telemetry probes run the same way as the portal and OSS API.
 */
function runWebPreflightSync(): void {
  if (
    process.env.LIMETRY_SKIP_PREFLIGHT === "1"
    || process.env.LIMETRY_STATIC_EXPORT === "1"
    || process.env.NODE_ENV === "test"
  ) {
    return
  }
  const building = process.env.NEXT_PHASE === "phase-production-build"
    || process.env.NEXT_PHASE === "phase-export"
    || process.argv.includes("build")
  const script = path.join(dirname, "scripts/run-preflight.mjs")
  const result = spawnSync(process.execPath, [script], {
    cwd: dirname,
    env: {
      ...process.env,
      ...(building && !process.env.NEXT_PHASE
        ? { NEXT_PHASE: "phase-production-build" }
        : {}),
    },
    stdio: "inherit",
  })
  if ((result.status ?? 1) !== 0 && process.env.NODE_ENV === "production" && !building) {
    throw new Error("Web preflight failed")
  }
}

runWebPreflightSync()

const withMDX = createMDX()

const staticExport = process.env.LIMETRY_STATIC_EXPORT === "1"

/**
 * Base Next config: MDX, optional static export, docs/pricing redirects.
 */
const config: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pino", "@limetry/preflight"],
  // Transpile only the drawer subpath graph from @limetry/ui (DOM implementation).
  // Do not pull the RN-first main barrel into this package.
  transpilePackages: ["@limetry/ui", "@limetry/api"],
  ...(staticExport
    ? {
      output: "export" as const,
      images: { unoptimized: true },
    }
    : {
      async redirects() {
        return [
          {
            source: "/docs",
            destination: "/docs/introduction",
            permanent: false,
          },
          ...(process.env.NEXT_PUBLIC_IS_CLOUD_ENABLED === "true"
            ? [
              {
                source: "/pricing",
                destination: `${(process.env.NEXT_PUBLIC_CLOUD_WEB_URL || "https://limetry.com").replace(/\/$/, "")}/pricing`,
                permanent: false,
              },
            ]
            : []),
        ]
      },
      async rewrites() {
        /**
         * Local `@limetry/api` (Ask Limetry + contact). Prefer `LIMETRY_API_ORIGIN`
         * / `API_PORT`; keep `LIMETRY_ASSISTANT_*` as aliases for older env files.
         */
        const apiOrigin = (
          process.env.LIMETRY_API_ORIGIN
          || process.env.LIMETRY_ASSISTANT_ORIGIN
          || `http://127.0.0.1:${
            process.env.API_PORT
            || process.env.ASSISTANT_PORT
            || "3815"
          }`
        ).replace(/\/$/, "")
        return [
          {
            source: "/api/assistant",
            destination: `${apiOrigin}/api/assistant`,
          },
          {
            source: "/api/assistant/stream",
            destination: `${apiOrigin}/api/assistant/stream`,
          },
          {
            source: "/api/assistant/openapi.json",
            destination: `${apiOrigin}/api/assistant/openapi.json`,
          },
          {
            source: "/api/assistant/docs",
            destination: `${apiOrigin}/api/assistant/docs`,
          },
          {
            source: "/api/assistant/docs/json",
            destination: `${apiOrigin}/api/assistant/docs/json`,
          },
          {
            source: "/api/contact",
            destination: `${apiOrigin}/api/contact`,
          },
          {
            source: "/api/health",
            destination: `${apiOrigin}/api/health`,
          },
        ]
      },
    }),
}

export default withSentryConfig(withMDX(config), {
  org: "disrupt-dev",

  project: "limetry-open-web",

  silent: !process.env.CI,

  widenClientFileUpload: true,

  /**
   * `tunnelRoute` needs a Next server rewrite. Static exports have no server,
   * so omit the tunnel when `LIMETRY_STATIC_EXPORT=1`.
   */
  ...(staticExport ? {} : { tunnelRoute: "/monitoring" }),

  webpack: {
    automaticVercelMonitors: true,
    treeshake: {
      removeDebugLogging: true,
    },
  },
})
