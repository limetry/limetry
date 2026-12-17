import { existsSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  spawnSync: vi.fn(() => ({ status: 0 })),
  loadMonorepoDotenv: vi.fn(),
  queries: [] as string[],
  queryError: null as Error | null,
  end: vi.fn(async () => undefined),
  clientOptions: [] as unknown[],
}))

vi.mock("node:child_process", () => ({ spawnSync: mocks.spawnSync }))
vi.mock("@limetry/preflight", () => ({ loadMonorepoDotenv: mocks.loadMonorepoDotenv }))
vi.mock("pg", () => ({
  Client: class {
    constructor(options: unknown) {
      mocks.clientOptions.push(options)
    }
    async connect() {
      return undefined
    }
    async end() {
      await mocks.end()
    }
    async query(sql: string) {
      if (mocks.queryError) {
        throw mocks.queryError
      }
      mocks.queries.push(sql)
      return { rows: [] }
    }
  },
}))

const ENV_KEYS = [
  "HOME",
  "DATABASE_DIALECT",
  "USE_POSTGRES_STORE",
  "DATABASE_URL",
  "DATABASE_SCHEMA_NAME",
  "SQLITE_DATABASE_PATH",
  "ALLOW_DB_DESTROY",
] as const

const savedArgv = process.argv
const savedEnv: Record<string, string | undefined> = {}
let fakeHome = ""

/**
 * Imports lifecycle.ts with a command and waits for main() to settle.
 *
 * HOME always points at a fresh temp directory so no path can reach the real
 * home folder.
 *
 * @param command - argv[2] passed to the script.
 * @param env - Env overrides for this run.
 * @returns Exit code (undefined on success) and console output.
 */
async function runLifecycle(command: string | undefined, env: Record<string, string>) {
  for (const key of ENV_KEYS) {
    delete process.env[key]
  }
  process.env.HOME = fakeHome
  Object.assign(process.env, env)
  process.argv = ["node", "lifecycle.ts", ...(command ? [command] : [])]

  // main() always ends in exactly one console.log (success) or process.exit (failure),
  // so either call marks completion.
  let finish: (code: number | undefined) => void = () => undefined
  const finished = new Promise<number | undefined>((resolve) => {
    finish = resolve
  })
  const log = vi.spyOn(console, "log").mockImplementation(() => finish(undefined))
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    finish(code)
    return undefined as never
  }) as typeof process.exit)

  vi.resetModules()
  await import("./lifecycle.js")
  const exitCode = await finished
  const result = {
    exitCode,
    logs: log.mock.calls.map((call) => String(call[0])),
    errors: error.mock.calls.map((call) => String(call[0])),
  }
  vi.restoreAllMocks()
  return result
}

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key]
  }
  fakeHome = mkdtempSync(join(tmpdir(), "limetry-db-home-"))
  mocks.spawnSync.mockReset()
  mocks.spawnSync.mockReturnValue({ status: 0 })
  mocks.loadMonorepoDotenv.mockReset()
  mocks.queries.length = 0
  mocks.queryError = null
  mocks.clientOptions.length = 0
  mocks.end.mockClear()
})

afterEach(() => {
  process.argv = savedArgv
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = savedEnv[key]
    }
  }
  vi.restoreAllMocks()
})

describe("lifecycle postgres", () => {
  it("creates the schema and pushes tables on setup", async () => {
    const result = await runLifecycle("setup", {
      DATABASE_DIALECT: "postgresql",
      DATABASE_URL: " postgres://localhost:5432/limetry ",
      DATABASE_SCHEMA_NAME: "evaluate_test",
    })
    expect(result.exitCode).toBeUndefined()
    expect(mocks.loadMonorepoDotenv).toHaveBeenCalledOnce()
    expect(mocks.clientOptions).toEqual([{ connectionString: "postgres://localhost:5432/limetry" }])
    expect(mocks.queries).toEqual(["CREATE SCHEMA IF NOT EXISTS evaluate_test"])
    expect(mocks.end).toHaveBeenCalledOnce()
    expect(mocks.spawnSync).toHaveBeenCalledWith(
      "yarn",
      ["exec", "drizzle-kit", "push", "--force", "--config", "drizzle.postgres.config.ts"],
      expect.objectContaining({ stdio: "inherit" }),
    )
    expect(result.logs).toContain("Created Postgres schema evaluate_test")
  })

  it("closes the client when the schema query fails", async () => {
    mocks.queryError = new Error("permission denied")
    const setup = await runLifecycle("setup", {
      DATABASE_DIALECT: "postgresql",
      DATABASE_URL: "postgres://localhost/limetry",
    })
    expect(setup.exitCode).toBe(1)
    expect(setup.errors).toContain("permission denied")
    expect(mocks.spawnSync).not.toHaveBeenCalled()

    const destroy = await runLifecycle("destroy", {
      DATABASE_DIALECT: "postgresql",
      DATABASE_URL: "postgres://localhost/limetry",
    })
    expect(destroy.exitCode).toBe(1)
    expect(mocks.end).toHaveBeenCalledTimes(2)
  })

  it("drops the schema on destroy for a loopback database", async () => {
    const result = await runLifecycle("destroy", {
      USE_POSTGRES_STORE: "true",
      DATABASE_URL: "postgres://127.0.0.1/limetry",
    })
    expect(result.exitCode).toBeUndefined()
    expect(mocks.queries).toEqual(["DROP SCHEMA IF EXISTS evaluate CASCADE"])
    expect(mocks.spawnSync).not.toHaveBeenCalled()
    expect(result.logs).toContain("Dropped Postgres schema evaluate")
  })

  it("refuses to destroy a remote database without the override", async () => {
    const result = await runLifecycle("destroy", {
      DATABASE_DIALECT: "postgres",
      DATABASE_URL: "postgres://db.example.com/limetry",
    })
    expect(result.exitCode).toBe(1)
    expect(mocks.queries).toEqual([])
    expect(result.errors[0]).toMatch(/ALLOW_DB_DESTROY/)
  })

  it("fails setup and destroy when DATABASE_URL is missing", async () => {
    const setup = await runLifecycle("setup", { DATABASE_DIALECT: "postgresql" })
    expect(setup.exitCode).toBe(1)
    expect(setup.errors).toContain("DATABASE_URL environment variable is not set")

    const destroy = await runLifecycle("destroy", {
      DATABASE_DIALECT: "postgresql",
      DATABASE_URL: "   ",
    })
    expect(destroy.exitCode).toBe(1)
    expect(destroy.errors).toContain("DATABASE_URL environment variable is not set")
  })

  it("reports a drizzle-kit push failure", async () => {
    mocks.spawnSync.mockReturnValue({ status: 1 })
    const result = await runLifecycle("setup", {
      DATABASE_DIALECT: "postgresql",
      DATABASE_URL: "postgres://localhost/limetry",
    })
    expect(result.exitCode).toBe(1)
    expect(result.errors).toContain("drizzle-kit push failed")
  })
})

describe("lifecycle sqlite", () => {
  it("creates the directory and pushes tables for an absolute path", async () => {
    const dir = mkdtempSync(join(tmpdir(), "limetry-db-"))
    const file = join(dir, "nested", "limetry.sqlite")
    const result = await runLifecycle("setup", {
      DATABASE_DIALECT: "sqlite",
      SQLITE_DATABASE_PATH: file,
    })
    expect(result.exitCode).toBeUndefined()
    expect(existsSync(join(dir, "nested"))).toBe(true)
    expect(process.env.SQLITE_DATABASE_PATH).toBe(file)
    expect(mocks.spawnSync).toHaveBeenCalledWith(
      "yarn",
      ["exec", "drizzle-kit", "push", "--force", "--config", "drizzle.sqlite.config.ts"],
      expect.anything(),
    )
    expect(result.logs).toContain(`Created SQLite database ${file}`)
  })

  it("deletes the database file and its sidecars", async () => {
    const dir = mkdtempSync(join(tmpdir(), "limetry-db-"))
    const file = join(dir, "limetry.sqlite")
    for (const suffix of ["", "-wal", "-shm"]) {
      writeFileSync(`${file}${suffix}`, "x")
    }
    const result = await runLifecycle("destroy", { SQLITE_DATABASE_PATH: file })
    expect(result.exitCode).toBeUndefined()
    for (const suffix of ["", "-wal", "-shm"]) {
      expect(existsSync(`${file}${suffix}`)).toBe(false)
    }
    expect(result.logs).toContain(`Deleted SQLite database ${file}`)
  })

  it("skips :memory: databases for setup and destroy", async () => {
    const setup = await runLifecycle("setup", { SQLITE_DATABASE_PATH: ":memory:" })
    expect(setup.logs).toContain("SQLite :memory: databases are created by the server process")
    const destroy = await runLifecycle("destroy", { SQLITE_DATABASE_PATH: ":memory:" })
    expect(destroy.logs).toContain("SQLite :memory: databases have nothing to delete")
    expect(mocks.spawnSync).not.toHaveBeenCalled()
  })

  it("expands ~ paths against the temp HOME", async () => {
    const nested = await runLifecycle("setup", { SQLITE_DATABASE_PATH: "~/data/x.sqlite" })
    expect(nested.logs).toContain(`Created SQLite database ${join(fakeHome, "data/x.sqlite")}`)
    expect(existsSync(join(fakeHome, "data"))).toBe(true)

    const bare = await runLifecycle("setup", { SQLITE_DATABASE_PATH: "~" })
    expect(bare.logs).toContain(`Created SQLite database ${fakeHome}`)

    const fallback = await runLifecycle("setup", {})
    expect(fallback.logs).toContain(
      `Created SQLite database ${join(fakeHome, ".limetry", "limetry.sqlite")}`,
    )
  })

  it("resolves relative paths from the repo root", async () => {
    const result = await runLifecycle("setup", {
      SQLITE_DATABASE_PATH: "packages/db/node_modules/.cache/lifecycle-test.sqlite",
    })
    expect(result.logs[0]).toMatch(
      /packages\/db\/node_modules\/\.cache\/lifecycle-test\.sqlite$/,
    )
  })
})

describe("lifecycle usage", () => {
  it("prints usage for an unknown command", async () => {
    const result = await runLifecycle(undefined, {})
    expect(result.exitCode).toBe(1)
    expect(result.errors).toContain("Usage: tsx src/lifecycle.ts setup|destroy")
  })

  it("stringifies non-Error failures", async () => {
    mocks.loadMonorepoDotenv.mockImplementationOnce(() => {
      throw "env broke"
    })
    const result = await runLifecycle("setup", {})
    expect(result.exitCode).toBe(1)
    expect(result.errors).toContain("env broke")
  })
})
