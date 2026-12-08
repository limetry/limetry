#!/usr/bin/env node
/**
 * Builds workspace packages that export `dist/` when those artifacts are missing.
 *
 * Fresh clones link packages via Yarn workspaces but do not compile TypeScript.
 * Call from postinstall and before local dev scripts so tsx / Node can resolve
 * workspace package dist outputs. Published npm consumers already ship dist.
 *
 * Skip with LIMETRY_SKIP_ENSURE_DISTS=1.
 */

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

/**
 * Leaf → dependent build order for packages whose `main`/`exports` point at dist.
 */
const PACKAGES = [
  { workspace: "@limetry/sdk", marker: "packages/sdk/dist/index.js" },
  { workspace: "@limetry/evaluate", marker: "packages/evaluate/dist/index.js" },
  { workspace: "@limetry/preflight", marker: "packages/preflight/dist/index.js" },
  { workspace: "@limetry/assistant", marker: "packages/assistant/dist/index.js" },
  { workspace: "@limetry/api", marker: "packages/api/dist/index.js" },
  { workspace: "@limetry/ui", marker: "packages/ui/dist/index.js" },
]

/**
 * @param {string} workspace - Yarn workspace name.
 * @returns Nothing.
 */
function buildWorkspace(workspace) {
  console.log(`[ensure-dists] building ${workspace}…`)
  const result = spawnSync("yarn", ["workspace", workspace, "build"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  })
  if (result.status !== 0) {
    throw new Error(`Failed to build ${workspace} (exit ${result.status ?? 1})`)
  }
}

function main() {
  if (process.env.LIMETRY_SKIP_ENSURE_DISTS === "1") {
    return
  }
  const missing = PACKAGES.filter((pkg) => !existsSync(join(root, pkg.marker)))
  if (missing.length === 0) {
    return
  }
  console.log(
    `[ensure-dists] missing dist for: ${missing.map((pkg) => pkg.workspace).join(", ")}`,
  )
  for (const pkg of missing) {
    buildWorkspace(pkg.workspace)
  }
}

main()
