import { afterEach, describe, expect, it, vi } from "vitest"

import { loadEnv } from "./env.js"

describe("server environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(["development", "test"])("applies local default secrets when NODE_ENV is %s", (nodeEnv) => {
    const env = loadEnv({ NODE_ENV: nodeEnv })

    expect(env.LIMETRY_BEARER_TOKEN).toBeTruthy()
    expect(env.JWT_SECRET).toBeTruthy()
  })

  it.each([undefined, "", "staging", "Development", "production"])(
    "requires operator secrets when NODE_ENV is %j",
    (nodeEnv) => {
      vi.stubEnv("NODE_ENV", undefined)

      expect(() => loadEnv({ NODE_ENV: nodeEnv })).toThrow(
        /LIMETRY_BEARER_TOKEN, JWT_SECRET, DECISION_HMAC_SECRET must be set.*NODE_ENV=development/,
      )
    },
  )

  it("rejects placeholder and short secrets when NODE_ENV is unset", () => {
    vi.stubEnv("NODE_ENV", undefined)

    expect(() =>
      loadEnv({
        LIMETRY_BEARER_TOKEN: "replace-with-secure-bearer-token",
        JWT_SECRET: "short-secret",
        DECISION_HMAC_SECRET: "deployed-decision-secret-at-least-32-chars",
      }),
    ).toThrow(/^LIMETRY_BEARER_TOKEN, JWT_SECRET must be set/)
  })

  it.each([
    "your-secure-bearer-token-min-16-chars",
    "your-secure-bearer-token-min-32-chars",
    "your-decision-hmac-secret-min-32-chars",
    "your-super-secret-jwt-key-min-32-characters-long-change-in-prod",
    "Replace-With-a-unique-value-of-32-characters",
  ])("rejects the documentation placeholder %s for every secret", (placeholder) => {
    expect(() =>
      loadEnv({
        NODE_ENV: "production",
        LIMETRY_BEARER_TOKEN: placeholder,
        JWT_SECRET: placeholder,
        DECISION_HMAC_SECRET: placeholder,
      }),
    ).toThrow(/^LIMETRY_BEARER_TOKEN, JWT_SECRET, DECISION_HMAC_SECRET must be set/)
  })

  it("accepts strong secrets when NODE_ENV is unset", () => {
    vi.stubEnv("NODE_ENV", undefined)
    const env = loadEnv({
      LIMETRY_BEARER_TOKEN: "deployed-bearer-token-at-least-32-chars",
      JWT_SECRET: "deployed-jwt-secret-at-least-32-characters",
      DECISION_HMAC_SECRET: "deployed-decision-secret-at-least-32-chars",
    })

    expect(env.USE_POSTGRES_STORE).toBe(false)
  })

  it("treats empty string optional variables as undefined", () => {
    const env = loadEnv({
      NODE_ENV: "development",
      LIMETRY_BEARER_TOKEN: "test-bearer-token-at-least-16",
      JWT_SECRET: "your-jwt-secret-change-in-production",
      REDIS_URL: "",
      DECISION_HMAC_SECRET: "",
    })

    expect(env.REDIS_URL).toBeUndefined()
    expect(env.DECISION_HMAC_SECRET).toBeUndefined()
  })

  it("parses valid REDIS_URL when provided", () => {
    const env = loadEnv({
      NODE_ENV: "development",
      LIMETRY_BEARER_TOKEN: "test-bearer-token-at-least-16",
      JWT_SECRET: "your-jwt-secret-change-in-production",
      REDIS_URL: "redis://localhost:6379",
    })

    expect(env.REDIS_URL).toBe("redis://localhost:6379")
  })

  it("allows durable SQLite storage in production", () => {
    const env = loadEnv({
      NODE_ENV: "production",
      LIMETRY_BEARER_TOKEN: "production-bearer-token-at-least-32-chars",
      JWT_SECRET: "production-jwt-secret-at-least-32-characters",
      DECISION_HMAC_SECRET: "production-decision-secret-at-least-32-chars",
      SQLITE_DATABASE_PATH: "/var/lib/limetry/limetry.sqlite",
      USE_POSTGRES_STORE: "false",
    })

    expect(env.SQLITE_DATABASE_PATH).toBe("/var/lib/limetry/limetry.sqlite")
    expect(env.DATABASE_SCHEMA_NAME).toBe("evaluate")
  })

  it("rejects an unsafe database schema name", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "development",
        LIMETRY_BEARER_TOKEN: "test-bearer-token-at-least-16",
        JWT_SECRET: "your-jwt-secret-change-in-production",
        DATABASE_SCHEMA_NAME: "evaluate;drop",
      }),
    ).toThrow("DATABASE_SCHEMA_NAME")
  })

  it("requires a dedicated decision HMAC secret in production", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "production",
        LIMETRY_BEARER_TOKEN: "production-bearer-token-at-least-32-chars",
        JWT_SECRET: "production-jwt-secret-at-least-32-characters",
        DATABASE_URL: "postgresql://limetry:limetry@db.example.com:5432/limetry",
        USE_POSTGRES_STORE: "true",
      }),
    ).toThrow("DECISION_HMAC_SECRET must be set")
  })

  it("rejects loopback DATABASE_URL in production", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "production",
        LIMETRY_BEARER_TOKEN: "production-bearer-token-at-least-32-chars",
        JWT_SECRET: "production-jwt-secret-at-least-32-characters",
        DECISION_HMAC_SECRET: "production-decision-secret-at-least-32-chars",
        DATABASE_URL: "postgresql://postgres:password@localhost:5432/limetry",
        USE_POSTGRES_STORE: "true",
      }),
    ).toThrow("non-loopback Postgres")
  })
})
