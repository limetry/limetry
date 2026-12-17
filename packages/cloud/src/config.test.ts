import { describe, expect, it } from "vitest"

import {
  buildServerEnvironment,
  buildServerlessConfig,
  parseDatabaseProvider,
  parseDnsProvider,
  parseServerlessProvider,
} from "./config"

/** Verifies portable serverless configuration and runtime environment helpers. */
describe("serverless configuration", () => {
  /** Verifies supported provider parsing and invalid provider rejection. */
  it("parses supported serverless providers", () => {
    expect(parseServerlessProvider(undefined)).toBe("aws")
    expect(parseServerlessProvider("gcp")).toBe("gcp")
    expect(parseServerlessProvider("azure")).toBe("azure")
    expect(() => parseServerlessProvider("unknown")).toThrow("Unsupported serverless provider")
  })

  /** Verifies provider-specific serverless defaults. */
  it("builds provider-specific defaults", () => {
    expect(buildServerlessConfig({ cloudProvider: "aws" })).toMatchObject({
      cloudProvider: "aws",
      location: "us-west-2",
      databaseProvider: "sqlite",
      managedDatabase: false,
      sqliteDatabasePath: "/tmp/limetry.sqlite",
    })
    expect(buildServerlessConfig({ allowPublicDatabase: true }).allowPublicDatabase).toBe(true)
    expect(buildServerlessConfig({ cloudProvider: "gcp" })).toMatchObject({
      location: "us-central1",
      memoryMb: 512,
    })
    expect(buildServerlessConfig({ cloudProvider: "azure" })).toMatchObject({
      location: "westus2",
      memoryMb: 512,
    })
  })

  /** Verifies custom API hostnames are normalized and infer their DNS zone. */
  it("normalizes custom API domains", () => {
    expect(buildServerlessConfig({ apiDomain: "https://API.dev.example.com/" })).toMatchObject({
      apiDomain: "api.dev.example.com",
      apiDomainZone: "example.com",
      manageDns: true,
    })
    expect(buildServerlessConfig({
      apiDomain: "api.dev.example.com",
      dnsResourceGroupName: "dns",
    })).toMatchObject({
      manageDns: true,
      dnsResourceGroupName: "dns",
    })
    expect(buildServerlessConfig({
      apiDomain: "api.dev.example.com",
      manageDns: false,
    })).toMatchObject({
      manageDns: false,
      manualDnsValidated: false,
    })
    expect(buildServerlessConfig({
      apiDomain: "api.dev.example.com",
      manageDns: false,
      manualDnsValidated: true,
    }).manualDnsValidated).toBe(true)
    expect(buildServerlessConfig({
      apiHostedZoneId: "Z1234567890ABC",
    }).apiHostedZoneId).toBe("Z1234567890ABC")
    expect(() => buildServerlessConfig({ apiDomain: "https://example.com/path" }))
      .toThrow("apiDomain")
  })

  /** Verifies serverless sizing validation. */
  it("validates instance sizing", () => {
    expect(() => buildServerlessConfig({ minInstances: -1 })).toThrow("minInstances")
    expect(() => buildServerlessConfig({ maxInstances: 0 })).toThrow("maxInstances")
    expect(() => buildServerlessConfig({ maxInstances: 1, minInstances: 2 })).toThrow("maxInstances")
    expect(() => buildServerlessConfig({ memoryMb: 64 })).toThrow("memoryMb")
  })

  /** Verifies SQLite and cloud-managed Postgres runtime environments. */
  it("builds persistence-specific server environments", () => {
    const sqliteConfig = buildServerlessConfig({ databaseProvider: "sqlite" })
    const managedConfig = buildServerlessConfig({ databaseProvider: "cloud" })
    const secrets = {
      bearerToken: "bearer",
      decisionHmacSecret: "hmac",
      jwtSecret: "jwt",
    }

    expect(buildServerEnvironment(sqliteConfig, secrets)).toMatchObject({
      SQLITE_DATABASE_PATH: "/tmp/limetry.sqlite",
      USE_POSTGRES_STORE: "false",
    })
    expect(buildServerEnvironment(managedConfig, secrets)).toMatchObject({
      USE_POSTGRES_STORE: "true",
    })
    expect(buildServerEnvironment(managedConfig, secrets)).not.toHaveProperty(
      "LIMETRY_ASSISTANT_BACKEND",
    )
  })

  /** Verifies DNS provider defaults and Cloudflare selection. */
  it("selects DNS providers by configuration", () => {
    expect(parseDnsProvider(undefined, undefined, false)).toBe("native")
    expect(parseDnsProvider(undefined, undefined, true)).toBe("native")
    expect(parseDnsProvider("cloudflare", undefined, true)).toBe("cloudflare")
    expect(parseDnsProvider(undefined, true, true)).toBe("cloudflare")
    expect(buildServerlessConfig({
      apiDomain: "api.example.com",
      dnsProvider: "cloudflare",
    }).dnsProvider).toBe("cloudflare")
  })

  /** Verifies database provider defaults and legacy aliases. */
  it("selects database providers by configuration", () => {
    expect(parseDatabaseProvider(undefined)).toBe("sqlite")
    expect(parseDatabaseProvider(undefined, false)).toBe("sqlite")
    expect(parseDatabaseProvider(undefined, true)).toBe("cloud")
    expect(parseDatabaseProvider("cloud")).toBe("cloud")
    expect(parseDatabaseProvider("rds")).toBe("cloud")
    expect(() => parseDatabaseProvider("neon")).toThrow("no longer supported")
    expect(buildServerlessConfig({
      cloudProvider: "gcp",
      databaseProvider: "cloud",
    }).databaseProvider).toBe("cloud")
  })
})
