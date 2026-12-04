#!/usr/bin/env node
/**
 * Collect per-package lcov reports for Codecov under packages/<name>/coverage/lcov.info.
 *
 * Disables Vitest coverage thresholds so full-src reports do not fail critical-path
 * gates configured in package vitest.config.ts files.
 */

import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

/** Vitest workspaces that produce coverage. */
const VITEST_PACKAGES = [
  "sdk",
  "server",
  "cli",
  "ci",
  "sql",
  "shopify",
  "preflight",
  "evaluate",
  "ui",
  "db",
  // assistant before api — api tests import @limetry/assistant package entry
  "assistant",
  "api",
  "cloud",
  "mcp",
]

/**
 * Runs a command and exits non-zero on failure (unless allowFailure).
 *
 * @param {string} command - Executable.
 * @param {string[]} args - Arguments.
 * @param {import("node:child_process").SpawnSyncOptions & { allowFailure?: boolean }} [options]
 *   Spawn options; set allowFailure to continue after a non-zero exit.
 * @returns {number} Exit status.
 */
function run(command, args, options = {}) {
  const { allowFailure = false, ...spawnOptions } = options
  console.log("\n> " + command + " " + args.join(" "))
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
    ...spawnOptions,
  })
  const status = result.status ?? 1
  if (status !== 0) {
    if (allowFailure) {
      console.error(`Continuing after failure (${status}): ${command} ${args.join(" ")}`)
      return status
    }
    process.exit(status)
  }
  return 0
}

/**
 * Vitest coverage args that write lcov without enforcing package thresholds.
 *
 * @returns {string[]} CLI args.
 */
function vitestCoverageArgs() {
  return [
    "run",
    "--coverage",
    "--coverage.reporter=lcov",
    "--coverage.reporter=text-summary",
    "--coverage.reportsDirectory=coverage",
    "--coverage.include=src/**/*.{ts,tsx,js,jsx,mjs,cjs}",
    "--coverage.exclude=**/*.{test,spec}.{ts,tsx,js,jsx}",
    "--coverage.exclude=**/node_modules/**",
    "--coverage.exclude=**/dist/**",
    "--coverage.exclude=**/.DS_Store",
    "--coverage.thresholds.lines=0",
    "--coverage.thresholds.functions=0",
    "--coverage.thresholds.statements=0",
    "--coverage.thresholds.branches=0",
  ]
}

for (const name of VITEST_PACKAGES) {
  const workspace = "@limetry/" + name
  if (name === "server") {
    run("yarn", ["workspace", workspace, "sync:openapi"], { allowFailure: true })
  }
  const args = ["workspace", workspace, "exec", "vitest", ...vitestCoverageArgs()]
  if (name === "cli") {
    args.push("--passWithNoTests")
  }
  // Soft-fail per package so one broken workspace (e.g. cloud/@pulumi/neon under
  // coverage remapping) does not block Codecov artifacts for the rest.
  run("yarn", args, { allowFailure: true })
}

mkdirSync(join(root, "packages/web/coverage"), { recursive: true })
run("yarn", [
  "exec",
  "c8",
  "--reporter=lcov",
  "--reports-dir=packages/web/coverage",
  "--exclude=**/*.{test,spec}.ts",
  "--exclude=**/node_modules/**",
  "yarn",
  "workspace",
  "@limetry/web",
  "test",
], { allowFailure: true })

mkdirSync(join(root, "packages/sdk-python/coverage"), { recursive: true })
run("python3", [
  "-m",
  "pytest",
  "packages/sdk-python/tests",
  "-q",
  "--cov=limetry",
  "--cov-report=lcov:packages/sdk-python/coverage/lcov.info",
  "--cov-report=term-missing:skip-covered",
], { allowFailure: true })

const reports = [
  ...VITEST_PACKAGES.map((name) => `packages/${name}/coverage/lcov.info`),
  "packages/web/coverage/lcov.info",
  "packages/sdk-python/coverage/lcov.info",
]
const found = reports.filter((path) => existsSync(join(root, path)))
console.log(`\nCollected ${found.length} coverage reports:`)
for (const path of found) {
  console.log(`  - ${path}`)
}
if (found.length === 0) {
  console.error("No lcov.info files were produced.")
  process.exit(1)
}
if (!existsSync(join(root, "packages/mcp/coverage/lcov.info"))) {
  console.error("Required packages/mcp/coverage/lcov.info was not produced.")
  process.exit(1)
}
