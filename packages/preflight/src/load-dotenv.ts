/**
 * Shared monorepo dotenv bootstrap matching `@dotenvx/dotenvx` Next.js convention.
 *
 * Adapters pass the repo root `path`. Skips loading on Vercel (platform env).
 */

import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Options for {@link loadMonorepoDotenv}.
 */
export type LoadMonorepoDotenvOptions = {
  /**
   * Directory containing `.env` / `.env.local` / `.env.<NODE_ENV>` files.
   * Usually the monorepo root.
   */
  path: string
  /**
   * When true, repo dotenv wins over ambient process env (debugger / shell).
   * Defaults to `true`.
   */
  overload?: boolean
  /**
   * Injected env bag for `VERCEL` detection; defaults to `process.env`.
   */
  source?: NodeJS.ProcessEnv
}

const here = dirname(fileURLToPath(import.meta.url))

/**
 * Loads dotenv files via `@dotenvx/dotenvx` with `convention: "nextjs"`.
 *
 * In `NODE_ENV=development` this loads `.env`, `.env.local`, and
 * `.env.development*` — not `.env.production`.
 *
 * `@dotenvx/dotenvx` is an optional peer; when missing, this is a no-op so
 * published consumers without dotenvx still import `@limetry/preflight`.
 *
 * @param options - Repo root path and overload policy.
 * @returns Nothing.
 */
export function loadMonorepoDotenv(options: LoadMonorepoDotenvOptions): void {
  const source = options.source ?? process.env
  if (source.VERCEL) {
    return
  }

  try {
    const require = createRequire(import.meta.url)
    const dotenvx = require(
      require.resolve("@dotenvx/dotenvx", {
        paths: [options.path, join(here, "../.."), process.cwd()],
      }),
    ) as {
      config: (opts: Record<string, unknown>) => unknown
    }
    dotenvx.config({
      path: options.path,
      convention: "nextjs",
      quiet: true,
      overload: options.overload ?? true,
    })
  } catch {
    // Optional peer — callers that need dotenv must depend on @dotenvx/dotenvx.
  }
}
