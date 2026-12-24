/**
 * Dotenv bootstrap for `\@limetry/server` process entrypoints.
 */

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { loadMonorepoDotenv } from "@limetry/preflight"

/**
 * Absolute path to the limetry monorepo root (three levels above this file).
 */
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..")

/**
 * Loads the monorepo root `.env` via `@dotenvx/dotenvx` without logging.
 *
 * Uses Next.js convention so development does not load `.env.production`, and
 * `overload: true` so repo `.env` wins over stale debugger / shell exports.
 * `NODE_ENV` is the exception: a value already in the process environment is
 * kept, so a `.env` file cannot switch a deployment to development mode.
 *
 * @param path - Directory holding the `.env` files; defaults to the repo root.
 * @returns Nothing.
 */
export function loadDotenv(path = repoRoot): void {
  const nodeEnv = process.env.NODE_ENV
  loadMonorepoDotenv({ path, overload: true })
  if (nodeEnv !== undefined) {
    process.env.NODE_ENV = nodeEnv
  }
}
