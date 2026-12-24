/**
 * Zod-validated process environment for `\@limetry/server`.
 *
 * Enforces bearer/JWT strength outside development/test, supports SQLite for
 * single-process self-hosting, and resolves the HMAC secret used for decision
 * receipts.
 */

import { z } from "zod"

/**
 * Placeholder JWT secrets rejected outside development/test.
 */
const WEAK_JWT_SECRETS = new Set([
  "your-jwt-secret-change-in-production",
  "your-super-secret-jwt-key-min-32-characters-long-change-in-prod",
])

/**
 * Placeholder bearer tokens rejected outside development/test.
 */
const WEAK_BEARER_TOKENS = new Set([
  "replace-with-secure-bearer-token",
  "your-secure-bearer-token-here",
])

/**
 * Placeholder decision HMAC secrets rejected outside development/test.
 */
const WEAK_DECISION_SECRETS = new Set([
  "your-decision-hmac-secret-change-in-production",
])

/**
 * Coerces blank strings to `undefined` so optional URL fields parse cleanly.
 *
 * @param val - Raw env value.
 * @returns `undefined` when blank; otherwise the original value.
 */
const emptyStringToUndefined = (val: unknown): unknown =>
  typeof val === "string" && val.trim() === "" ? undefined : val

/**
 * Schema for server configuration read from `process.env` (or a test bag).
 */
const envSchema = z.object({
  LIMETRY_API_PORT: z.coerce.number().int().positive().default(3810),
  LIMETRY_API_PATH_PREFIX: z.string().regex(/^\/?[\w/-]*$/).default(""),
  LIMETRY_BEARER_TOKEN: z.string().min(16),
  DATABASE_URL: z.string().url().default("postgresql://localhost:5432/limetry"),
  DATABASE_SCHEMA_NAME: z.preprocess(
    emptyStringToUndefined,
    z.string().regex(/^[a-z_][a-z0-9_]*$/, "DATABASE_SCHEMA_NAME must be a lowercase identifier").default("evaluate"),
  ),
  SQLITE_DATABASE_PATH: z.string().min(1).default("~/.limetry/limetry.sqlite"),
  JWT_SECRET: z.string().min(32),
  REPLAY_WINDOW_MS: z.coerce.number().int().positive().default(300_000),
  THROTTLE_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(5),
  LOAD_TEST_POLICY_JSON: z.preprocess(
    emptyStringToUndefined,
    z.string().optional(),
  ),
  REDIS_URL: z.preprocess(
    emptyStringToUndefined,
    z.string().url().optional(),
  ),
  USE_POSTGRES_STORE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  /**
   * Default audit retention shape when ActionPolicy.audit_mode is unset.
   */
  LIMETRY_DEFAULT_AUDIT_MODE: z.enum(["minimal", "forensics"]).default("minimal"),
  /**
   * Days to keep rows in limetry_audit_log when Postgres store is enabled.
   * Set to 0 to disable automatic purge.
   */
  LIMETRY_AUDIT_RETENTION_DAYS: z.coerce.number().int().nonnegative().default(90),
  LIMETRY_AUDIT_PURGE_INTERVAL_MS: z.coerce.number().int().positive().default(3_600_000),
  DECISION_HMAC_SECRET: z.preprocess(
    emptyStringToUndefined,
    z.string().min(32).optional(),
  ),
})

/**
 * Parsed and validated `\@limetry/server` environment.
 */
export type ServerEnv = z.infer<typeof envSchema>

/**
 * Returns whether `NODE_ENV` explicitly selects local development or test.
 *
 * An unset or unrecognized value is treated as a deployment.
 *
 * @param nodeEnv - Value of `NODE_ENV`.
 * @returns `true` only for exactly `development` or `test`.
 */
export function isLocalEnvironment(nodeEnv: string | undefined): boolean {
  return nodeEnv === "development" || nodeEnv === "test"
}

/**
 * Requires strong, non-placeholder secrets for a deployed server.
 *
 * @param source - Env bag supplied by the operator, before any defaults.
 * @param nodeEnv - Value of `NODE_ENV`, reported in the error.
 * @returns Nothing.
 * @throws Error naming every secret that is missing, short, or a placeholder.
 */
function assertStrongSecrets(source: NodeJS.ProcessEnv, nodeEnv: string | undefined): void {
  const placeholders: Record<string, Set<string>> = {
    LIMETRY_BEARER_TOKEN: WEAK_BEARER_TOKENS,
    JWT_SECRET: WEAK_JWT_SECRETS,
    DECISION_HMAC_SECRET: WEAK_DECISION_SECRETS,
  }
  const rejected = Object.entries(placeholders)
    .filter(([name, weak]) => {
      const value = source[name]?.trim() ?? ""
      return value.length < 32 || weak.has(value)
    })
    .map(([name]) => name)

  if (rejected.length > 0) {
    throw new Error(
      `${rejected.join(", ")} must be set to a unique value of at least 32 characters outside development/test `
        + `(NODE_ENV is ${nodeEnv ? `"${nodeEnv}"` : "unset"}). `
        + "Generate each with `openssl rand -hex 32`, or set NODE_ENV=development for local use.",
    )
  }
}

/**
 * Resolves the HMAC secret used to sign decision receipts.
 *
 * Prefers `DECISION_HMAC_SECRET`, falling back to `JWT_SECRET`.
 *
 * @param env - Validated server environment.
 * @returns Secret string of at least 32 characters when env is valid.
 */
export function decisionReceiptSecret(env: ServerEnv): string {
  return env.DECISION_HMAC_SECRET ?? env.JWT_SECRET
}

/**
 * Returns true when a URL hostname is a loopback address.
 *
 * @param value - Absolute URL string.
 * @returns `true` for localhost / 127.0.0.1 / ::1; `false` on parse failure.
 */
function isLoopbackUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]"
  } catch {
    return false
  }
}

/**
 * Parses and validates server environment from a process-env bag.
 *
 * When `NODE_ENV` is exactly `development` or `test`, missing
 * `LIMETRY_BEARER_TOKEN` / `JWT_SECRET` receive weak local defaults. Any other
 * value, including unset, rejects missing or weak secrets and requires
 * `DECISION_HMAC_SECRET`. Postgres is validated when
 * explicitly selected; otherwise the durable SQLite store is used.
 *
 * @param source - Env bag to parse; defaults to `process.env`.
 * @returns Validated {@link ServerEnv}.
 * @throws Error When Zod parse fails or production-strength checks fail.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  const sourceWithDefaults: NodeJS.ProcessEnv = { ...source }
  const nodeEnv = sourceWithDefaults.NODE_ENV ?? process.env.NODE_ENV
  if (nodeEnv === "test" && !sourceWithDefaults.SQLITE_DATABASE_PATH) {
    sourceWithDefaults.SQLITE_DATABASE_PATH = ":memory:"
  }
  if (isLocalEnvironment(nodeEnv)) {
    sourceWithDefaults.LIMETRY_BEARER_TOKEN ||= "replace-with-secure-bearer-token"
    sourceWithDefaults.JWT_SECRET ||= "your-jwt-secret-change-in-production"
  } else {
    assertStrongSecrets(source, nodeEnv)
  }

  const parsed = envSchema.safeParse(sourceWithDefaults)

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ")

    throw new Error(`Invalid server environment: ${details}`)
  }

  if (
    nodeEnv === "production" &&
    parsed.data.USE_POSTGRES_STORE &&
    (!source.DATABASE_URL || isLoopbackUrl(parsed.data.DATABASE_URL))
  ) {
    throw new Error(
      "DATABASE_URL must be set to a non-loopback Postgres host in production",
    )
  }

  return parsed.data
}
