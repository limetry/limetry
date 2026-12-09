/**
 * Dotenv bootstrap for `\@limetry/mcp` process entrypoints.
 *
 * @packageDocumentation
 */

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { loadMonorepoDotenv } from "@limetry/preflight"

/**
 * Absolute path to the limetry monorepo root (three levels above this file).
 */
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..")

/**
 * Loads monorepo dotenv with Next.js convention (skips `.env.production` in development).
 *
 * @returns Nothing.
 */
export function loadDotenv(): void {
  loadMonorepoDotenv({ path: repoRoot, overload: true })
}
