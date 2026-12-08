#!/usr/bin/env node
/**
 * Fast MCP remote smoke: local ephemeral server and/or deployed URL.
 *
 * Env:
 * - LIMETRY_MCP_SMOKE_URL (default https://mcp.limetry.org) — skip with LIMETRY_MCP_SMOKE_SKIP_REMOTE=1
 * - LIMETRY_MCP_SMOKE_LOCAL=0 to skip local in-process checks
 */

import { createServer } from "node:http"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { getRequestListener } from "@hono/node-server"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const remoteUrl = (process.env.LIMETRY_MCP_SMOKE_URL ?? "https://mcp.limetry.org").replace(/\/$/, "")
const skipRemote = process.env.LIMETRY_MCP_SMOKE_SKIP_REMOTE === "1"
const skipLocal = process.env.LIMETRY_MCP_SMOKE_LOCAL === "0"

/** @type {{ name: string, ok: boolean, detail?: string }[]} */
const results = []

/**
 * @param {string} name
 * @param {() => Promise<void>} fn
 */
async function check(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`PASS  ${name}`)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    results.push({ name, ok: false, detail })
    console.error(`FAIL  ${name}: ${detail}`)
  }
}

/**
 * @param {string} base
 */
async function smokeAgainstBase(base) {
  await check(`${base} health`, async () => {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(8_000) })
    if (res.status !== 200) throw new Error(`status ${res.status}`)
    const body = await res.json()
    if (!body?.ok || body.service !== "limetry-mcp") {
      throw new Error(`unexpected body ${JSON.stringify(body)}`)
    }
  })

  await check(`${base} oauth metadata`, async () => {
    const res = await fetch(`${base}/.well-known/oauth-authorization-server`, {
      signal: AbortSignal.timeout(8_000),
    })
    if (res.status !== 200) throw new Error(`status ${res.status}`)
    const body = await res.json()
    if (!body?.authorization_endpoint || !body?.token_endpoint) {
      throw new Error("missing oauth endpoints")
    }
  })

  await check(`${base} /mcp unauthorized`, async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "initialize", id: 1, params: {} }),
      signal: AbortSignal.timeout(8_000),
    })
    if (res.status !== 401) throw new Error(`expected 401, got ${res.status}`)
  })

  await check(`${base} consent page`, async () => {
    const res = await fetch(
      `${base}/authorize/consent?client_id=smoke&redirect_uri=https%3A%2F%2Fexample.com%2Fcb&code_challenge=abc`,
      { signal: AbortSignal.timeout(8_000) },
    )
    if (res.status !== 200) throw new Error(`status ${res.status}`)
    const html = await res.text()
    if (!html.includes("Connect Limetry") || !html.includes("limetry_token")) {
      throw new Error("consent html missing expected markers")
    }
  })
}

async function runLocal() {
  const distApp = join(root, "dist/create-http-app.js")
  let createLimetryMcpHttpApp
  try {
    ;({ createLimetryMcpHttpApp } = await import(pathToFileURL(distApp).href))
  } catch {
    // Fall back to vitest/ts path via package source through yarn workspace build requirement.
    throw new Error(`Missing ${distApp}; run yarn workspace @limetry/mcp build first`)
  }

  const app = createLimetryMcpHttpApp({
    publicBaseUrl: "https://mcp.smoke.local",
    oauthSigningSecret: "smoke-secret",
    limetryBaseUrl: "https://api.smoke.local",
  })

  const server = createServer(getRequestListener(app.fetch))
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") {
    throw new Error("failed to bind local smoke server")
  }
  const base = `http://127.0.0.1:${address.port}`
  try {
    await smokeAgainstBase(base)
    await check(`${base} index`, async () => {
      const res = await fetch(`${base}/`, {
        headers: { host: "127.0.0.1" },
        signal: AbortSignal.timeout(8_000),
      })
      if (res.status !== 200) throw new Error(`status ${res.status}`)
      const html = await res.text()
      if (!html.includes("Limetry MCP")) throw new Error("missing index title")
    })
  } finally {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections()
    }
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
}

async function main() {
  const started = Date.now()
  if (!skipLocal) {
    await runLocal()
  }
  if (!skipRemote) {
    await smokeAgainstBase(remoteUrl)
  }

  const failed = results.filter((r) => !r.ok)
  const passed = results.length - failed.length
  const coveragePct = results.length === 0 ? 0 : Math.round((passed / results.length) * 100)
  console.log(
    `\nMCP smoke: ${passed}/${results.length} checks passed (${coveragePct}%) in ${Date.now() - started}ms`,
  )
  if (failed.length > 0 || coveragePct < 80) {
    process.exitCode = 1
  }
}

await main()
