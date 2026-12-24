import type { Server } from "node:http"
import type { AddressInfo } from "node:net"

import { afterEach, describe, expect, it, vi } from "vitest"

const browser = vi.hoisted(() => ({
  open: async (_href: string): Promise<void> => {},
}))
vi.mock("open", () => ({ default: (href: string) => browser.open(href) }))

import { createApp } from "../../../../server/src/create-app.js"
import { loadEnv } from "../../../../server/src/env.js"
import { createLocalCliToken } from "./local-token.js"

/** Opens the setup page and submits its form with the headers a browser sends. */
async function confirmInBrowser(href: string): Promise<void> {
  const page = await fetch(href)
  expect(page.status).toBe(200)
  const html = await page.text()
  const action = /action="([^"]+)"/.exec(html)?.[1] ?? ""
  const fields = [...html.matchAll(/name="([^"]+)" value="([^"]*)"/g)]
    .map(([, name, value]) => [name ?? "", value ?? ""])
  const callback = await fetch(new URL(action, href), {
    method: "POST",
    headers: { Origin: new URL(href).origin, "Sec-Fetch-Site": "same-origin" },
    body: new URLSearchParams(fields),
  })
  expect(callback.status).toBe(200)
  expect(await callback.text()).toContain("CLI token created")
}

describe("createLocalCliToken against the server", () => {
  let server: Server | undefined

  afterEach(async () => {
    vi.restoreAllMocks()
    await new Promise((resolve) => server ? server.close(resolve) : resolve(undefined))
  })

  it.each(["localhost", "127.0.0.1"])("returns a working token through %s", async (host) => {
    vi.spyOn(console, "log").mockImplementation(() => {})
    const app = createApp({ env: loadEnv({ NODE_ENV: "test" }) })
    const listening = app.listen(0)
    server = listening
    await new Promise((resolve) => listening.once("listening", resolve))
    const baseUrl = `http://${host}:${(listening.address() as AddressInfo).port}`
    browser.open = confirmInBrowser

    const token = await createLocalCliToken(baseUrl)

    const rules = await fetch(`${baseUrl}/v1/rules`, { headers: { Authorization: `Bearer ${token}` } })
    expect(rules.status).toBe(200)
  })
})
