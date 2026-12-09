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
 *
 * @returns Nothing.
 */
export function loadDotenv(): void {
  loadMonorepoDotenv({ path: repoRoot, overload: true })
}
