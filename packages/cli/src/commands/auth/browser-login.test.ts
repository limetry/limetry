import { rmSync } from "node:fs"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const home = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mkdtempSync } = require("node:fs") as typeof import("node:fs")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tmpdir } = require("node:os") as typeof import("node:os")
  const dir = mkdtempSync(`${tmpdir()}/limetry-browser-home-`)
  process.env.HOME = dir
  process.env.USERPROFILE = dir
  return dir
})

/** How the fake browser responds to the authorize/setup URL it is opened with. */
const browser = vi.hoisted(() => ({
  behave: async (_href: string): Promise<void> => {},
}))
vi.mock("open", () => ({ default: vi.fn((href: string) => browser.behave(href)) }))

import { getConfig } from "../../utils/config.js"
import { createLocalCliToken } from "../setup/local-token.js"
import { browserLoginCommand, clerkAuthProvider } from "./browser.js"

const realFetch = globalThis.fetch
let apiResponder: (url: string, body: unknown) => Response
let apiCalls: Array<{ url: string; body: unknown }> = []
let callbackStatuses: number[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

/** Simulates the browser hitting the loopback redirect URI. */
async function hitCallback(href: string, params: (state: string) => Record<string, string>, path = "/oauth/callback") {
  const url = new URL(href)
  const redirect = new URL(url.searchParams.get("redirect_uri")!)
  const state = url.searchParams.get("state")!
  const target = new URL(path, redirect)
  for (const [key, value] of Object.entries(params(state))) target.searchParams.set(key, value)
  const response = await realFetch(target)
  callbackStatuses.push(response.status)
  await response.text()
}

beforeEach(() => {
  apiCalls = []
  callbackStatuses = []
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input)
    if (url.startsWith("http://127.0.0.1:")) return realFetch(input, init)
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    apiCalls.push({ url, body })
    return apiResponder(url, body)
  }))
  vi.spyOn(console, "log").mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  rmSync(join(home, ".limetry"), { recursive: true, force: true })
})

describe("browserLoginCommand", () => {
  it("runs the PKCE flow and saves the cloud session", async () => {
    browser.behave = async (href) => {
      const url = new URL(href)
      expect(url.pathname).toBe("/cli/authorize")
      expect(url.searchParams.get("code_challenge_method")).toBe("S256")
      await hitCallback(href, () => ({}), "/elsewhere")
      await hitCallback(href, (state) => ({ code: "auth-code", state }))
    }
    apiResponder = () => json({
      accessToken: "access",
      refreshToken: "refresh",
      tokenType: "Bearer",
      expiresIn: 3600,
      baseUrl: "",
      user: { id: "u1", email: "ada@example.com", tenantId: "t1" },
    })

    const config = await clerkAuthProvider.login("https://api.example.com/", "https://app.example.com/")
    expect(callbackStatuses).toEqual([404, 200])
    expect(apiCalls[0]!.url).toBe("https://api.example.com/v1/auth/cli/token")
    expect(apiCalls[0]!.body).toMatchObject({ clientId: "limetry-cli", code: "auth-code" })
    expect((apiCalls[0]!.body as { codeVerifier: string }).codeVerifier.length).toBeGreaterThan(40)
    expect(config).toMatchObject({
      baseUrl: "https://api.example.com/",
      apiKey: "access",
      authProvider: "cloud",
      tenantId: "t1",
      email: "ada@example.com",
    })
    expect(getConfig()?.refreshToken).toBe("refresh")
  })

  it("rejects when the browser reports an error", async () => {
    browser.behave = (href) => hitCallback(href, () => ({ error: "access_denied" }))
    await expect(browserLoginCommand("https://api", "https://app")).rejects.toThrow(/access_denied/)
    expect(callbackStatuses).toEqual([400])
  })

  it("rejects a callback with the wrong state", async () => {
    browser.behave = (href) => hitCallback(href, () => ({ code: "c", state: "forged" }))
    await expect(browserLoginCommand("https://api", "https://app")).rejects.toThrow(/Invalid browser authentication state/)
  })

  it("surfaces token exchange failures", async () => {
    browser.behave = (href) => hitCallback(href, (state) => ({ code: "c", state }))
    apiResponder = () => new Response("bad code", { status: 400 })
    await expect(browserLoginCommand("https://api", "https://app")).rejects.toThrow()
  })
})

describe("createLocalCliToken", () => {
  it("exchanges the browser setup code for a CLI token", async () => {
    browser.behave = async (href) => {
      expect(new URL(href).pathname).toBe("/cli/setup")
      await hitCallback(href, () => ({}), "/nope")
      await hitCallback(href, () => ({ code: "c", state: "wrong" }))
      await hitCallback(href, (state) => ({ code: "setup-code", state }))
    }
    apiResponder = () => json({ token: "cli-token" })
    expect(await createLocalCliToken("http://localhost:3810/")).toBe("cli-token")
    expect(callbackStatuses).toEqual([404, 400, 200])
    expect(apiCalls[0]).toEqual({ url: "http://localhost:3810/v1/setup/cli-token/exchange", body: { code: "setup-code" } })
  })

  it("fails when the code is rejected or no token comes back", async () => {
    browser.behave = (href) => hitCallback(href, (state) => ({ code: "c", state }))
    apiResponder = () => json({}, 400)
    await expect(createLocalCliToken("http://localhost:3810")).rejects.toThrow("The setup code was rejected")
    apiResponder = () => json({})
    await expect(createLocalCliToken("http://localhost:3810")).rejects.toThrow("did not return a CLI token")
  })
})
