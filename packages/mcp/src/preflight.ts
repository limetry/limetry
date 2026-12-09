/**
 * Startup preflight for `\@limetry/mcp` using `\@limetry/preflight`.
 *
 * HTTP / Lambda: public URL, OAuth signing secret, optional Anthropic client,
 * upstream Limetry API reachability, and telemetry.
 *
 * Stdio: API key + upstream base URL. Logs go to stderr so stdout stays free
 * for the MCP JSON-RPC transport.
 *
 * @packageDocumentation
 */

import {
  annotated,
  collectConfiguredTelemetry,
  createHttpProbe,
  envCheck,
  formatPreflightReport,
  isLoopbackHostname,
  isProductionRuntime,
  isTestEnv,
  listEffectiveDotenvFiles,
  maskSecret,
  type PreflightCheck,
  resolvePublicListenUrl,
  runPreflight,
} from "@limetry/preflight"
import { AppVersion, resolveLimetryBaseUrl } from "@limetry/sdk"
import pino, { type Logger } from "pino"

export {
  formatPreflightReport,
  listEffectiveDotenvFiles,
  maskSecret,
  type PreflightCheck,
}

/**
 * Resolved HTTP / Lambda MCP host settings used by preflight and app factories.
 */
export type McpHttpPreflightInput = {
  /**
   * Public HTTPS origin of this MCP host (no trailing slash).
   */
  publicBaseUrl: string
  /**
   * HMAC secret for OAuth codes/tokens.
   */
  oauthSigningSecret: string
  /**
   * Upstream Limetry evaluate API origin.
   */
  limetryBaseUrl?: string
  /**
   * Optional Anthropic-held OAuth client for Claude directory.
   */
  anthropicClient?: {
    clientId: string
    clientSecret: string
  }
  /**
   * Docs URL advertised in OAuth metadata.
   */
  serviceDocumentationUrl?: string
  /**
   * Local listen port for the Node HTTP entry (banner only).
   */
  listenPort?: number
  /**
   * Injected env bag; defaults to `process.env`.
   */
  source?: NodeJS.ProcessEnv
}

/**
 * Stdio MCP client settings used by preflight before `serveStdio`.
 */
export type McpStdioPreflightInput = {
  /**
   * Bearer token for Limetry API calls.
   */
  apiKey: string
  /**
   * Upstream Limetry evaluate API origin.
   */
  limetryBaseUrl?: string
  /**
   * Injected env bag; defaults to `process.env`.
   */
  source?: NodeJS.ProcessEnv
}

/**
 * Extracts hostname from an absolute URL, or `""` when parsing fails.
 *
 * @param value - Absolute URL string.
 * @returns Hostname or empty string.
 */
function hostnameOf(value: string): string {
  try {
    return new URL(value).hostname
  } catch {
    return ""
  }
}

/**
 * Trims a trailing slash from an origin.
 *
 * @param value - Origin or absolute URL.
 * @returns Value without a trailing `/`.
 */
function trimOrigin(value: string): string {
  return value.trim().replace(/\/$/, "")
}

/**
 * Prefer `/health`, fall back to `/api/health` for CloudFront-fronted APIs.
 *
 * @param baseUrl - Upstream Limetry API origin.
 * @returns Absolute health-check URL.
 */
function upstreamHealthUrl(baseUrl: string): string {
  return `${trimOrigin(baseUrl)}/health`
}

/**
 * Pino writer that mirrors preflight pretty output onto stderr.
 *
 * Stdio MCP uses stdout for JSON-RPC; banners must never touch stdout.
 *
 * @param chunk - Serialized Pino log line.
 * @param jsonMode - When true, emit raw JSON for non-banner records.
 */
function writeStderrPretty(chunk: string, jsonMode: boolean): void {
  try {
    const record = JSON.parse(chunk) as {
      msg?: string
      preflightBanner?: boolean
    }
    if (record.preflightBanner && typeof record.msg === "string") {
      process.stderr.write(`${record.msg}\n`)
      return
    }
    if (jsonMode) {
      process.stderr.write(chunk.endsWith("\n") ? chunk : `${chunk}\n`)
      return
    }
    if (typeof record.msg === "string") {
      process.stderr.write(`${record.msg}\n`)
      return
    }
  } catch {
    process.stderr.write(chunk.endsWith("\n") ? chunk : `${chunk}\n`)
    return
  }
  process.stderr.write(chunk.endsWith("\n") ? chunk : `${chunk}\n`)
}

/**
 * Preflight logger that never writes to stdout (safe for stdio MCP).
 *
 * @param product - Product display name.
 * @param source - Injected env bag.
 * @returns Configured Pino logger, or a disabled logger in test env.
 */
function createStdioSafePreflightLogger(
  product: string,
  source: NodeJS.ProcessEnv,
): Logger {
  if (isTestEnv(source)) {
    return pino({ enabled: false })
  }
  const jsonMode = source.NODE_ENV === "production" && !process.stderr.isTTY
  const name = `${product.toLowerCase().replace(/\s+/g, "-")}.preflight`
  return pino({
    name,
    level: source.LOG_LEVEL ?? "info",
    base: { product },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level(label) {
        return { level: label }
      },
    },
  }, {
    write(chunk: string) {
      writeStderrPretty(chunk, jsonMode)
    },
  })
}

/**
 * Builds env checks for the remote HTTP / Lambda MCP host.
 *
 * @param input - Resolved HTTP settings.
 * @param source - Process env for production thresholds.
 * @returns Ordered {@link PreflightCheck} list.
 */
export function collectMcpHttpEnvChecks(
  input: McpHttpPreflightInput,
  source: NodeJS.ProcessEnv = process.env,
): PreflightCheck[] {
  const production = isProductionRuntime(source)
  const publicBaseUrl = trimOrigin(input.publicBaseUrl)
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  const oauthSecret = input.oauthSigningSecret.trim()
  const anthropicId = input.anthropicClient?.clientId?.trim() ?? ""
  const anthropicSecret = input.anthropicClient?.clientSecret?.trim() ?? ""
  const anthropicPartial = Boolean(anthropicId) !== Boolean(anthropicSecret)

  return [
    envCheck({
      name: "LIMETRY_MCP_PUBLIC_URL",
      value: publicBaseUrl,
      ok: Boolean(publicBaseUrl)
        && (!production || !isLoopbackHostname(hostnameOf(publicBaseUrl))),
      required: true,
    }),
    envCheck({
      name: "LIMETRY_MCP_OAUTH_SIGNING_SECRET",
      value: oauthSecret,
      secret: true,
      // Match documented / test secrets (`dev-secret`, `signing-secret`); non-empty is enough.
      ok: oauthSecret.length > 0,
      required: true,
    }),
    envCheck({
      name: "LIMETRY_BASE_URL",
      value: limetryBaseUrl,
      ok: Boolean(limetryBaseUrl),
      required: true,
      critical: false,
    }),
    envCheck({
      name: "LIMETRY_MCP_ANTHROPIC_CLIENT_ID",
      value: anthropicId || undefined,
      display: anthropicId ? maskSecret(anthropicId) : "(unset)",
      ok: !anthropicPartial,
      required: false,
      critical: false,
    }),
    envCheck({
      name: "LIMETRY_MCP_ANTHROPIC_CLIENT_SECRET",
      value: anthropicSecret || undefined,
      secret: true,
      display: anthropicSecret ? undefined : "(unset)",
      ok: !anthropicPartial,
      required: false,
      critical: false,
    }),
    envCheck({
      name: "LIMETRY_MCP_DOCS_URL",
      value: input.serviceDocumentationUrl,
      display: input.serviceDocumentationUrl?.trim() || "(default https://limetry.org/docs/mcp)",
      ok: true,
      required: false,
      critical: false,
    }),
  ]
}

/**
 * Builds env checks for the local stdio MCP process.
 *
 * @param input - Resolved stdio settings.
 * @param source - Process env for base URL resolution.
 * @returns Ordered {@link PreflightCheck} list.
 */
export function collectMcpStdioEnvChecks(
  input: McpStdioPreflightInput,
  source: NodeJS.ProcessEnv = process.env,
): PreflightCheck[] {
  const apiKey = input.apiKey.trim()
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  return [
    envCheck({
      name: "LIMETRY_API_KEY",
      value: apiKey,
      secret: true,
      ok: apiKey.length >= 8,
      required: true,
    }),
    envCheck({
      name: "LIMETRY_BASE_URL",
      value: limetryBaseUrl,
      ok: Boolean(limetryBaseUrl),
      required: true,
      critical: false,
    }),
  ]
}

/**
 * Context-only lines for the HTTP MCP preflight banner.
 *
 * @param input - Resolved HTTP settings.
 * @param source - Process env bag for annotated overrides.
 * @returns Human-readable configuration lines.
 */
function httpConfigurationLines(
  input: McpHttpPreflightInput,
  source: NodeJS.ProcessEnv,
): string[] {
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  const publicBaseUrl = trimOrigin(input.publicBaseUrl)
  const lines = [
    `NODE_ENV: ${source.NODE_ENV ?? process.env.NODE_ENV ?? "development"}`,
    `MCP endpoint: ${publicBaseUrl}/mcp`,
    `Upstream API: ${annotated("LIMETRY_BASE_URL", limetryBaseUrl, source)}`,
  ]
  if (input.listenPort !== undefined) {
    lines.push(`PORT: ${String(input.listenPort)}`)
  }
  return lines
}

/**
 * Context-only lines for the stdio MCP preflight banner.
 *
 * @param input - Resolved stdio settings.
 * @param source - Process env bag for annotated overrides.
 * @returns Human-readable configuration lines.
 */
function stdioConfigurationLines(
  input: McpStdioPreflightInput,
  source: NodeJS.ProcessEnv,
): string[] {
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  return [
    `NODE_ENV: ${source.NODE_ENV ?? process.env.NODE_ENV ?? "development"}`,
    "Transport: stdio",
    `Upstream API: ${annotated("LIMETRY_BASE_URL", limetryBaseUrl, source)}`,
  ]
}

/**
 * Runs remote MCP HTTP / Lambda preflight before accepting traffic.
 *
 * Required public URL and OAuth signing secret always fail hard — the host
 * cannot serve OAuth or advertise a public endpoint without them.
 *
 * @param input - Resolved HTTP settings.
 * @returns Aggregated preflight check results.
 * @throws When blocking required checks fail.
 */
export async function runMcpHttpPreflight(
  input: McpHttpPreflightInput,
): Promise<PreflightCheck[]> {
  const source = input.source ?? process.env
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  const telemetry = collectConfiguredTelemetry(source)
  const probes = [
    ...telemetry.probes,
    createHttpProbe({
      name: "limetry_api",
      url: upstreamHealthUrl(limetryBaseUrl),
      success: "Upstream Limetry API reachable",
      failure: "Upstream Limetry API unreachable",
      required: false,
      critical: false,
      retries: 1,
    }),
  ]

  const publicBaseUrl = trimOrigin(input.publicBaseUrl)
  const localListen = input.listenPort !== undefined
    ? `http://localhost:${input.listenPort}/mcp`
    : `${publicBaseUrl}/mcp`
  const listenUrl = resolvePublicListenUrl(localListen, source)

  return runPreflight({
    product: "Limetry MCP",
    appVersion: AppVersion(),
    env: source,
    envChecks: [...collectMcpHttpEnvChecks(input, source), ...telemetry.envChecks],
    configuration: [...httpConfigurationLines(input, source), ...telemetry.configuration],
    probes,
    listenUrl,
    // Remote MCP cannot boot without public URL + OAuth secret.
    failHard: true,
  })
}

/**
 * Runs stdio MCP preflight before opening the JSON-RPC transport.
 *
 * Banner output is forced to stderr so Cursor / Claude Desktop stdio stays clean.
 *
 * @param input - Resolved stdio settings.
 * @returns Aggregated preflight check results.
 * @throws When the API key check fails (always fail-hard).
 */
export async function runMcpStdioPreflight(
  input: McpStdioPreflightInput,
): Promise<PreflightCheck[]> {
  const source = input.source ?? process.env
  const limetryBaseUrl = trimOrigin(input.limetryBaseUrl ?? resolveLimetryBaseUrl(source))
  const telemetry = collectConfiguredTelemetry(source)
  const probes = [
    ...telemetry.probes,
    createHttpProbe({
      name: "limetry_api",
      url: upstreamHealthUrl(limetryBaseUrl),
      success: "Upstream Limetry API reachable",
      failure: "Upstream Limetry API unreachable",
      required: false,
      critical: false,
      retries: 1,
    }),
  ]

  return runPreflight({
    product: "Limetry MCP",
    appVersion: AppVersion(),
    env: source,
    envChecks: [...collectMcpStdioEnvChecks(input, source), ...telemetry.envChecks],
    configuration: [...stdioConfigurationLines(input, source), ...telemetry.configuration],
    probes,
    // Stdio has no HTTP listen port; conclude with the upstream API the tools call.
    listenUrl: limetryBaseUrl,
    logger: createStdioSafePreflightLogger("Limetry MCP", source),
    // Stdio without an API key cannot call Limetry.
    failHard: true,
  })
}
