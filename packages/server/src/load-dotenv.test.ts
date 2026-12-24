import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { loadDotenv } from "./load-dotenv.js"

describe("loadDotenv", () => {
  let dir = ""

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "server-dotenv-"))
    writeFileSync(join(dir, "package.json"), "{}\n")
    writeFileSync(join(dir, ".env"), "NODE_ENV=development\nLIMETRY_TEST_DOTENV=from-file\n")
    vi.stubEnv("VERCEL", undefined)
    vi.stubEnv("LIMETRY_TEST_DOTENV", "from-process")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(dir, { recursive: true, force: true })
  })

  it.each(["production", ""])("keeps NODE_ENV=%j from the process and overrides the rest", (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv)
    loadDotenv(dir)
    expect(process.env.NODE_ENV).toBe(nodeEnv)
    expect(process.env.LIMETRY_TEST_DOTENV).toBe("from-file")
  })

  it("reads NODE_ENV from the file when the process has none", () => {
    vi.stubEnv("NODE_ENV", undefined)
    loadDotenv(dir)
    expect(process.env.NODE_ENV).toBe("development")
  })
})
