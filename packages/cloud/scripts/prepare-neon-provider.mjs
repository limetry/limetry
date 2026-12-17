import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { cpSync, mkdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

const require = createRequire(import.meta.url)
const cloudRoot = resolve(import.meta.dirname, "..")
const providerRoot = resolve(cloudRoot, "..", "pulumi-neon")
const providerBin = join(providerRoot, "bin")
const installedPackage = dirname(require.resolve("@pulumi/neon/package.json"))
const typescript = require.resolve("typescript/bin/tsc")

execFileSync(process.execPath, [typescript, "-p", join(providerRoot, "tsconfig.json")], {
  cwd: providerRoot,
  stdio: "inherit",
})

mkdirSync(providerBin, { recursive: true })
cpSync(join(providerRoot, "package.json"), join(providerBin, "package.json"))
cpSync(providerBin, join(installedPackage, "bin"), { recursive: true })
