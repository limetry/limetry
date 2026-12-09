/**
 * Dotenv file discovery and default-value annotation for preflight context lines.
 *
 * Listing matches `@dotenvx/dotenvx` `convention: "nextjs"` so development
 * never claims `.env.production` is effective, and production never claims
 * `.env.development`.
 */

import { existsSync } from "node:fs"
import { join, relative, resolve } from "node:path"

/**
 * Dotenv basenames dotenvx loads for Next.js convention at a given `NODE_ENV`.
 *
 * Order matches dotenvx `helpers/conventions.js` for `nextjs` (most specific
 * first). Discovery only reports files that exist.
 *
 * @param nodeEnv - Canonical env name. Defaults to ambient
 *   `DOTENV_ENV || NODE_ENV` only when the caller omits the argument; the body
 *   never re-reads `process.env`.
 * @returns Candidate dotenv filenames for that environment.
 */
export function nextjsDotenvFilenames(
  nodeEnv: string | undefined = process.env.DOTENV_ENV || process.env.NODE_ENV,
): string[] {
  const canonicalEnv = (nodeEnv || "development").trim() || "development"
  const names = [
    `.env.${canonicalEnv}.local`,
  ]
  if (canonicalEnv !== "test") {
    names.push(".env.local")
  }
  names.push(`.env.${canonicalEnv}`, ".env")
  return names
}

/**
 * Human-readable list of dotenv files that dotenvx would load from `cwd` upward
 * for the current Next.js convention env, or a Vercel note when `source.VERCEL`
 * is set.
 *
 * @param source - Injected env bag (`VERCEL`, `NODE_ENV`, `DOTENV_ENV`).
 * @param cwd - Starting directory for upward dotenv discovery; defaults to `process.cwd()`.
 * @returns Comma-separated relative paths, a Vercel note, or `"none (process.env only)"`.
 */
export function listEffectiveDotenvFiles(
  source: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): string {
  if (source.VERCEL) {
    return "Vercel project environment (dotenvx skipped)"
  }
  const names = nextjsDotenvFilenames(source.DOTENV_ENV || source.NODE_ENV)
  const roots = [cwd, join(cwd, ".."), join(cwd, "../..")]
  const found: string[] = []
  const seen = new Set<string>()
  for (const root of roots) {
    for (const name of names) {
      const absolute = resolve(root, name)
      if (!existsSync(absolute) || seen.has(absolute)) {
        continue
      }
      seen.add(absolute)
      found.push(relative(cwd, absolute) || name)
    }
  }
  return found.length > 0 ? found.join(", ") : "none (process.env only)"
}

/**
 * Appends ` (from default)` when `name` is unset/blank on `source`.
 * Use for context lines that show resolved values that may not come from env.
 *
 * @param name - Env key to inspect on `source`.
 * @param display - Display text for the resolved value.
 * @param source - Injected env bag; defaults to `process.env` at call site.
 * @returns `display`, optionally annotated when the key is unset.
 */
export function annotated(
  name: string,
  display: string,
  source: NodeJS.ProcessEnv = process.env,
): string {
  const raw = source[name]
  if (raw === undefined || raw.trim() === "") {
    return `${display}  (from default)`
  }
  return display
}
