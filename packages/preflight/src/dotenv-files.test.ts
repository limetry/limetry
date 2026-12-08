import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import {
  annotated,
  listEffectiveDotenvFiles,
  nextjsDotenvFilenames,
} from "./dotenv-files.js"

describe("nextjsDotenvFilenames", () => {
  it("excludes production files in development", () => {
    expect(nextjsDotenvFilenames("development")).toEqual([
      ".env.development.local",
      ".env.local",
      ".env.development",
      ".env",
    ])
    expect(nextjsDotenvFilenames("development")).not.toContain(".env.production")
  })

  it("excludes development files in production", () => {
    expect(nextjsDotenvFilenames("production")).toEqual([
      ".env.production.local",
      ".env.local",
      ".env.production",
      ".env",
    ])
    expect(nextjsDotenvFilenames("production")).not.toContain(".env.development")
  })
})

describe("dotenv file listing", () => {
  it("reports Vercel project environment", () => {
    expect(listEffectiveDotenvFiles({ VERCEL: "1" })).toBe("Vercel project environment (dotenvx skipped)")
  })

  it("lists only development-effective dotenv files", () => {
    const dir = mkdtempSync(join(tmpdir(), "preflight-"))
    writeFileSync(join(dir, ".env"), "FOO=1\n")
    writeFileSync(join(dir, ".env.local"), "FOO=2\n")
    writeFileSync(join(dir, ".env.production"), "FOO=3\n")
    expect(listEffectiveDotenvFiles({ NODE_ENV: "development" }, dir)).toBe(
      ".env.local, .env",
    )
    expect(listEffectiveDotenvFiles({ NODE_ENV: "development" }, dir)).not.toContain(
      ".env.production",
    )
  })

  it("lists production-effective dotenv files when NODE_ENV=production", () => {
    const dir = mkdtempSync(join(tmpdir(), "preflight-prod-"))
    writeFileSync(join(dir, ".env"), "FOO=1\n")
    writeFileSync(join(dir, ".env.production"), "FOO=3\n")
    writeFileSync(join(dir, ".env.development"), "FOO=2\n")
    expect(listEffectiveDotenvFiles({ NODE_ENV: "production" }, dir)).toBe(
      ".env.production, .env",
    )
    expect(listEffectiveDotenvFiles({ NODE_ENV: "production" }, dir)).not.toContain(
      ".env.development",
    )
  })

  it("reports process.env only when none exist", () => {
    const dir = mkdtempSync(join(tmpdir(), "preflight-empty-"))
    expect(listEffectiveDotenvFiles({ NODE_ENV: "development" }, dir)).toBe(
      "none (process.env only)",
    )
  })
})

describe("annotated", () => {
  it("marks values that came from defaults", () => {
    expect(annotated("LIMETRY_API_PORT", "3810", {})).toBe("3810  (from default)")
    expect(annotated("LIMETRY_API_PORT", "3810", { LIMETRY_API_PORT: "3810" })).toBe("3810")
  })
})
