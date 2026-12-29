/**
 * Express app factory and process bootstrap for `\@limetry/server`.
 *
 * Wires auth/user/rules/action routes, optional Postgres/Redis stores, static
 * landing page, health/metrics, and audit retention purge.
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import {
  isProductionRuntime,
  isTestEnv,
  resolveDevListenPort,
} from "@limetry/preflight"
import { AppVersion } from "@limetry/sdk"
import express, { type Express } from "express"
import { Redis } from "ioredis"
import { Pool } from "pg"

import type { ServerEnv } from "./env.js"
import {
  renderLandingHtml,
  resolveLandingAppOrigin,
  resolveLandingWebOrigin,
} from "./landing-links.js"
import { createBearerAuthMiddleware, requireScopes } from "./middleware/bearer-auth.js"
import { jsonApiErrorHandler, jsonApiNotFoundHandler } from "./middleware/json-errors.js"
import { createRequestContextMiddleware, logger, metrics } from "./observability.js"
import { runOssPreflight } from "./preflight.js"
import { createActionRoutes } from "./routes/actions.js"
import { createAuthRoutes } from "./routes/auth.js"
import { createCliSetupRoutes } from "./routes/cli-setup.js"
import { createRuleRoutes } from "./routes/rules.js"
import { createUserRoutes } from "./routes/users.js"
import { actionPolicySchema } from "./schemas/action.js"
import {
  type ApprovalStore,
  InMemoryApprovalStore,
} from "./services/approval-store.js"
import {
  type AuditStore,
  InMemoryAuditStore,
  PostgresAuditStore,
} from "./services/audit-store.js"
import { type GovernanceStateStore, InMemoryGovernanceStateStore } from "./services/governance-state-store.js"
import {
  InMemoryJwtRevocationStore,
  type JwtRevocationStore,
} from "./services/jwt-revocation-store.js"
import { type NonceStore, RedisNonceStore } from "./services/nonce-store.js"
import { InMemoryPolicyRegistry, type PolicyRegistry } from "./services/policy-registry.js"
import {
  migratePostgres,
  PostgresGovernanceStateStore,
  PostgresPolicyRegistry,
} from "./services/postgres-store.js"
import { PostgresUserService } from "./services/postgres-user-service.js"
import { SqliteStore } from "./services/sqlite-store.js"
import { InMemoryUserService, type UserService } from "./services/user-service.js"

/**
 * Dependency injection bag for {@link createApp}.
 */
export type CreateAppOptions = {
  /**
   * Validated server environment.
   */
  env: ServerEnv
  /**
   * User/token/rule persistence; defaults to in-memory.
   */
  userService?: UserService
  /**
   * Action/spending policy registry; defaults to in-memory.
   */
  policyRegistry?: PolicyRegistry
  /**
   * Per-agent evaluation state store; defaults to in-memory.
   */
  stateStore?: GovernanceStateStore
  /**
   * Audit event store; defaults to in-memory.
   */
  auditStore?: AuditStore
  /**
   * Pending approval store; defaults to in-memory.
   */
  approvalStore?: ApprovalStore
  /**
   * Replay-protection nonce store (Redis when `REDIS_URL` is set).
   */
  nonceStore?: NonceStore
  /**
   * JWT jti revocation store; defaults to in-memory.
   */
  jwtRevocationStore?: JwtRevocationStore
  /**
   * Explicit path to the static `public/` directory containing `index.html`.
   */
  publicDir?: string
  /**
   * Whether this process owns the root landing page. API Gateway Lambdas
   * disable it because the edge static origin owns `/`.
   */
  serveLanding?: boolean
}

/**
 * Resolves the static landing-page directory shipped with `\@limetry/server`.
 *
 * @param explicit - Optional absolute/relative directory override.
 * @returns Directory containing `index.html`, or `null` when none found.
 */
export function resolvePublicDir(explicit?: string): string | null {
  if (explicit && existsSync(join(explicit, "index.html"))) {
    return explicit
  }

  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, "..", "public"),
    join(process.cwd(), "public"),
    join(process.cwd(), "packages", "server", "public"),
  ]

  for (const candidate of candidates) {
    if (existsSync(join(candidate, "index.html"))) {
      return candidate
    }
  }

  return null
}

/**
 * Resolves the public origin for request-scoped API examples.
 *
 * @param request - Incoming Express request.
 * @returns Absolute request origin, or undefined when the host is unavailable.
 */
function resolveRequestOrigin(request: express.Request): string | undefined {
  const protocol = request.protocol
  const host = request.get("host")
  if (!host || (protocol !== "http" && protocol !== "https")) {
    return undefined
  }
  try {
    const origin = new URL(`${protocol}://${host}`)
    if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) {
      return undefined
    }
    return origin.origin
  } catch {
    return undefined
  }
}

function sendApiRoot(response: express.Response, origin: string | undefined, path = "/"): void {
  const base = origin ?? ""
  response.json({
    service: "limetry-api",
    version: AppVersion(),
    _links: {
      self: { href: `${base}${path}` },
      health: { href: `${base}/health` },
      openapi: { href: `${base}/openapi.json` },
      swagger: { href: `${base}/openapi` },
      api: { href: `${base}/v1` },
    },
  })
}

/**
 * Reads the Swagger UI document and points it at the requested OpenAPI spec.
 *
 * @param publicDir - Directory containing the packaged documentation assets.
 * @param specPath - URL path served by the current documentation route.
 * @returns Swagger UI HTML.
 */
function readSwaggerPage(publicDir: string, specPath: string): string {
  const swaggerPage = join(publicDir, "openapi.html")
  if (!existsSync(swaggerPage)) {
    return ""
  }
  return readFileSync(swaggerPage, "utf8")
    .replaceAll("__APP_VERSION__", AppVersion())
    .replace('url: "/openapi.yaml"', `url: "${specPath}"`)
}

/**
 * Injects the product AppVersion into a served OpenAPI JSON document.
 *
 * @param raw - File contents of openapi.json.
 * @returns JSON string with `info.x-limetry-app-version` set.
 */
function withAppVersionOpenApiJson(raw: string): string {
  try {
    const document = JSON.parse(raw) as {
      info?: Record<string, unknown>
    }
    document.info = {
      ...(document.info ?? {}),
      "x-limetry-app-version": AppVersion(),
    }
    return `${JSON.stringify(document, null, 2)}\n`
  } catch {
    return raw
  }
}

/**
 * Builds the Express application with JSON parsing, request context, optional
 * static landing page, health/metrics, and all HTTP route modules.
 *
 * @param options - Env plus optional store overrides for tests.
 * @returns Configured Express app (not listening).
 */
export function createApp(options: CreateAppOptions): Express {
  const userService = options.userService ?? new InMemoryUserService()
  const policyRegistry = options.policyRegistry ?? new InMemoryPolicyRegistry()
  const auditStore = options.auditStore ?? new InMemoryAuditStore()
  const approvalStore = options.approvalStore ?? new InMemoryApprovalStore()
  if (options.env.LOAD_TEST_POLICY_JSON) {
    try {
      const policy = actionPolicySchema.parse(JSON.parse(options.env.LOAD_TEST_POLICY_JSON))
      void policyRegistry.registerPolicy("default", policy)
    } catch (error) {
      logger.warn(
        { error },
        "load-test policy seed was invalid and was ignored",
      )
    }
  }

  const app = express()
  app.set(
    "trust proxy",
    (address: string) => address === "127.0.0.1"
      || address === "::1"
      || address === "::ffff:127.0.0.1",
  )
  app.use(express.json({ limit: "1mb" }))
  app.use(createRequestContextMiddleware())
  app.use((_request, _response, next) => {
    metrics.incrementRequests()
    next()
  })

  const publicDir = resolvePublicDir(options.publicDir)
  app.get(["/api-root", "/__api-root"], (request, response) => {
    sendApiRoot(response, resolveRequestOrigin(request), "/api-root")
  })
  if (publicDir && options.serveLanding !== false) {
    app.get("/", (request, response) => {
      if (request.query.format === "json" || request.accepts(["html", "json"]) === "json") {
        sendApiRoot(response, resolveRequestOrigin(request))
        return
      }
      const html = renderLandingHtml(
        readFileSync(join(publicDir, "index.html"), "utf8"),
        {
          appVersion: AppVersion(),
          appOrigin: resolveLandingAppOrigin(),
          apiOrigin: resolveRequestOrigin(request),
          webOrigin: resolveLandingWebOrigin(),
        },
      )
      response.type("html").send(html)
    })
  } else {
    app.get("/", (request, response) => {
      sendApiRoot(response, resolveRequestOrigin(request))
    })
  }

  if (publicDir) {
    const serveSwaggerPage = (specPath: string, response: express.Response) => {
      const html = readSwaggerPage(publicDir, specPath)
      if (!html) {
        response.redirect(302, specPath)
        return
      }
      response.type("html").send(html)
    }

    app.get("/openapi", (_request, response) => {
      serveSwaggerPage("/openapi.yaml", response)
    })

    app.get("/v1/docs", (_request, response) => {
      serveSwaggerPage("/v1/openapi.yaml", response)
    })

    const serveOpenApiYaml = (_request: express.Request, response: express.Response) => {
      const filePath = join(publicDir, "openapi.yaml")
      if (!existsSync(filePath)) {
        response.status(404).json({ error: "openapi_yaml_missing" })
        return
      }
      response.type("text/yaml").send(readFileSync(filePath, "utf8"))
    }

    app.get("/openapi.yaml", serveOpenApiYaml)
    app.get("/v1/openapi.yaml", serveOpenApiYaml)

    const serveOpenApiJson = (_request: express.Request, response: express.Response) => {
      const filePath = join(publicDir, "openapi.json")
      if (!existsSync(filePath)) {
        response.status(404).json({ error: "openapi_json_missing" })
        return
      }
      response.type("json").send(withAppVersionOpenApiJson(readFileSync(filePath, "utf8")))
    }

    app.get("/openapi.json", serveOpenApiJson)
    app.get("/v1/openapi.json", serveOpenApiJson)

    app.use(express.static(publicDir, {
      index: false,
      fallthrough: true,
    }))
  }

  const jwtRevocationStore =
    options.jwtRevocationStore ?? new InMemoryJwtRevocationStore()

  app.get("/health", (_request, response) => {
    response.status(200).json({
      ok: true,
      service: "limetry-server",
      version: AppVersion(),
    })
  })

  app.get(
    "/metrics",
    createBearerAuthMiddleware(options.env, userService),
    requireScopes("metrics:read"),
    (_request, response) => {
      response.status(200).json({ ok: true, metrics: metrics.snapshot() })
    },
  )

  createAuthRoutes(app, options.env, userService, jwtRevocationStore)
  createCliSetupRoutes(app, userService)
  createUserRoutes(app, options.env, userService, jwtRevocationStore)
  createRuleRoutes(app, options.env, userService, jwtRevocationStore)

  createActionRoutes(app, {
    env: options.env,
    policyRegistry,
    auditStore,
    approvalStore,
    stateStore: options.stateStore ?? new InMemoryGovernanceStateStore(),
    userService,
  })

  app.use(jsonApiNotFoundHandler)
  app.use(jsonApiErrorHandler)

  return app
}

/**
 * Builds a fully wired Express app (SQLite, Postgres, or Redis stores when configured)
 * without binding a TCP port. Used by both the long-running server and Lambda.
 *
 * @param env - Validated server environment.
 * @returns Express app and optional Postgres pool for retention purge.
 * @throws When preflight fails hard, Postgres migrate fails, or Redis ping fails.
 */
export async function prepareApp(
  env: ServerEnv,
  appOptions: Pick<CreateAppOptions, "serveLanding"> = {},
): Promise<{
  app: Express
  postgresPool?: Pool
  sqliteStore?: SqliteStore
}> {
  await runOssPreflight(env)
  const options: CreateAppOptions = { env }
  let postgresPool: Pool | undefined
  let sqliteStore: SqliteStore | undefined

  if (env.USE_POSTGRES_STORE) {
    const pool = new Pool({ connectionString: env.DATABASE_URL })
    await migratePostgres(pool, env.DATABASE_SCHEMA_NAME)
    postgresPool = pool
    options.policyRegistry = new PostgresPolicyRegistry(pool)
    options.stateStore = new PostgresGovernanceStateStore(pool)
    options.userService = new PostgresUserService(pool)
    options.auditStore = new PostgresAuditStore(pool)
  } else {
    sqliteStore = SqliteStore.open(env.SQLITE_DATABASE_PATH)
    options.policyRegistry = sqliteStore.policyRegistry
    options.stateStore = sqliteStore.governanceStateStore
    options.userService = sqliteStore.userService
    options.auditStore = sqliteStore.auditStore
    options.approvalStore = sqliteStore.approvalStore
  }

  if (env.REDIS_URL) {
    const redis = new Redis(env.REDIS_URL, {
      enableReadyCheck: true,
      maxRetriesPerRequest: 3,
    })
    await redis.ping()
    options.nonceStore = new RedisNonceStore(redis)
    const { RedisJwtRevocationStore } = await import("./services/jwt-revocation-store.js")
    options.jwtRevocationStore = new RedisJwtRevocationStore(redis)
  }

  return { app: createApp({ ...options, ...appOptions }), postgresPool, sqliteStore }
}

/**
 * Prepares the app, optionally starts audit retention purge, and listens on
 * `LIMETRY_API_PORT` (with local port hop when preferred port is busy).
 *
 * @param env - Validated server environment (mutated when port hops).
 * @returns Node HTTP server from `app.listen`.
 * @throws When {@link prepareApp} fails or listen fails.
 */
export async function startServer(env: ServerEnv) {
  const hop = await resolveDevListenPort(env.LIMETRY_API_PORT, {
    enabled: !isTestEnv(process.env) && !isProductionRuntime(process.env),
  })
  if (hop.changed) {
    logger.warn(
      { preferred: hop.preferred, port: hop.port },
      "preferred listen port in use; hopping",
    )
    env.LIMETRY_API_PORT = hop.port
    process.env.LIMETRY_API_PORT = String(hop.port)
  }

  const { app, postgresPool, sqliteStore } = await prepareApp(env)

  if (
    postgresPool &&
    env.LIMETRY_AUDIT_RETENTION_DAYS > 0 &&
    process.env.NODE_ENV !== "test"
  ) {
    const { startOssAuditRetentionPurge } = await import("./services/audit-retention.js")
    startOssAuditRetentionPurge(postgresPool, {
      retentionDays: env.LIMETRY_AUDIT_RETENTION_DAYS,
      intervalMs: env.LIMETRY_AUDIT_PURGE_INTERVAL_MS,
    })
  }

  const server = app.listen(env.LIMETRY_API_PORT, () => {
    logger.info({ port: env.LIMETRY_API_PORT, version: AppVersion() }, "server.listening")
  })
  server.once("close", () => sqliteStore?.close())
  return server
}
