#!/usr/bin/env node
/**
 * Bundles the remote Limetry MCP Lambda into packages/mcp/lambda-bundle.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import * as esbuild from "esbuild"

const __dirname = dirname(fileURLToPath(import.meta.url))
const packageRoot = join(__dirname, "..")
const repoRoot = join(packageRoot, "../..")
const outDir = join(packageRoot, "lambda-bundle")
const productVersion = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")).version
if (typeof productVersion !== "string" || !productVersion.trim()) {
  throw new Error("limetry/package.json is missing version")
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

await esbuild.build({
  entryPoints: [join(packageRoot, "src", "lambda.ts")],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  outfile: join(outDir, "lambda.js"),
  sourcemap: true,
  banner: {
    js: `var __LIMETRY_PRODUCT_VERSION__=${JSON.stringify(productVersion.trim())};var __import_meta_url=require("url").pathToFileURL(__filename).href;`,
  },
  define: {
    "import.meta.url": "__import_meta_url",
    __LIMETRY_PRODUCT_VERSION__: JSON.stringify(productVersion.trim()),
  },
  external: [
    "@aws-sdk/*",
  ],
  logLevel: "info",
})

writeFileSync(
  join(outDir, "package.json"),
  JSON.stringify(
    {
      name: "limetry-mcp-lambda",
      private: true,
      main: "lambda.js",
    },
    null,
    2,
  ),
)

writeFileSync(
  join(outDir, "README.md"),
  [
    "# Limetry MCP Lambda bundle",
    "",
    "Built by `yarn workspace @limetry/mcp build:lambda`.",
    "Runtime: Hono (`hono/aws-lambda`) + `@modelcontextprotocol/server` v2 Streamable HTTP.",
    "Handler export: `lambda.handler` (API Gateway HTTP API payload 2.0).",
    "Deployed as `mcp.limetry.org` (and `mcp.dev.limetry.org`) by limetry-enterprise core infra.",
    "",
  ].join("\n"),
)

if (!existsSync(join(outDir, "lambda.js"))) {
  throw new Error("MCP lambda bundle missing lambda.js after esbuild")
}

console.log(`Wrote ${outDir}`)
