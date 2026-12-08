import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import { loadMonorepoDotenv } from "./load-dotenv.js"

describe("loadMonorepoDotenv", () => {
  const original = { ...process.env }

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in original)) {
        delete process.env[key]
      }
    }
    Object.assign(process.env, original)
  })

  it("skips loading on Vercel", () => {
    process.env.VERCEL = "1"
    process.env.LIMETRY_TEST_DOTENV = "from-platform"
    const dir = mkdtempSync(join(tmpdir(), "preflight-dotenv-vercel-"))
    writeFileSync(join(dir, "package.json"), "{}\n")
    writeFileSync(join(dir, ".env"), "LIMETRY_TEST_DOTENV=from-file\n")
    loadMonorepoDotenv({ path: dir, source: { VERCEL: "1" } })
    expect(process.env.LIMETRY_TEST_DOTENV).toBe("from-platform")
  })

  it("loads .env but not .env.production in development", () => {
    delete process.env.VERCEL
    process.env.NODE_ENV = "development"
    delete process.env.LIMETRY_TEST_DOTENV
    delete process.env.LIMETRY_TEST_PROD_ONLY
    const dir = mkdtempSync(join(tmpdir(), "preflight-dotenv-dev-"))
    writeFileSync(join(dir, "package.json"), "{}\n")
    writeFileSync(join(dir, ".env"), "LIMETRY_TEST_DOTENV=from-env\n")
    writeFileSync(join(dir, ".env.production"), "LIMETRY_TEST_PROD_ONLY=prod\nLIMETRY_TEST_DOTENV=from-production\n")
    loadMonorepoDotenv({ path: dir, overload: true, source: { NODE_ENV: "development" } })
    expect(process.env.LIMETRY_TEST_DOTENV).toBe("from-env")
    expect(process.env.LIMETRY_TEST_PROD_ONLY).toBeUndefined()
  })
})
