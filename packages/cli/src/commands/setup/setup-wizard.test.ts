import { existsSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

import { DEFAULT_LIMETRY_CLOUD_BASE_URL } from "@limetry/sdk"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const home = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mkdtempSync } = require("node:fs") as typeof import("node:fs")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tmpdir } = require("node:os") as typeof import("node:os")
  const dir = mkdtempSync(`${tmpdir()}/limetry-setup-home-`)
  process.env.HOME = dir
  process.env.USERPROFILE = dir
  return dir
})

const prompt = vi.hoisted(() => vi.fn())
vi.mock("inquirer", () => ({ default: { prompt } }))

const openMock = vi.hoisted(() => vi.fn())
vi.mock("open", () => ({ default: openMock }))

const browserLogin = vi.hoisted(() => vi.fn())
vi.mock("../auth/browser.js", () => ({ clerkAuthProvider: { id: "clerk", login: browserLogin } }))

const tokenCreate = vi.hoisted(() => vi.fn())
vi.mock("../token/create.js", () => ({ tokenCreateCommand: tokenCreate }))

const localToken = vi.hoisted(() => vi.fn())
vi.mock("./local-token.js", () => ({ createLocalCliToken: localToken }))

import { setupCommand } from "./index.js"
import { resolveSetupTarget } from "./resolve-target.js"

const configPath = join(home, ".limetry", "config.json")

class ExitError extends Error {}

let responder: (url: string) => Response
let fetchUrls: string[] = []
let logs: string[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

/** Queue inquirer answers keyed by question name. */
function answers(values: Record<string, unknown>): void {
  prompt.mockImplementation(async (questions: Array<{ name: string }>) => {
    const name = questions[0]!.name
    if (!(name in values)) throw new Error(`Unexpected prompt: ${name}`)
    return { [name]: values[name] }
  })
}

beforeEach(() => {
  fetchUrls = []
  logs = []
  responder = () => json({ service: "limetry-server" })
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
    fetchUrls.push(String(input))
    return responder(String(input))
  }))
  vi.spyOn(process, "exit").mockImplementation((() => {
    throw new ExitError()
  }) as never)
  const capture = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "))
  }
  vi.spyOn(console, "log").mockImplementation(capture)
  vi.spyOn(console, "error").mockImplementation(capture)
  vi.spyOn(process.stdout, "write").mockImplementation(() => true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  prompt.mockReset()
  openMock.mockReset()
  browserLogin.mockReset()
  tokenCreate.mockReset()
  localToken.mockReset()
  rmSync(join(home, ".limetry"), { recursive: true, force: true })
})

describe("resolveSetupTarget", () => {
  it("uses cloud defaults with --yes", async () => {
    const result = await resolveSetupTarget({ yes: true })
    expect(result.target).toBe("cloud")
    expect(result.baseUrl).not.toMatch(/\/$/)
    expect(prompt).not.toHaveBeenCalled()
  })

  it("asks for target and URL, validating the URL", async () => {
    answers({ target: "oss", url: " http://localhost:3810/ " })
    const result = await resolveSetupTarget()
    expect(result).toEqual({ target: "oss", baseUrl: "http://localhost:3810" })
    const validate = prompt.mock.calls[1]![0][0].validate as (input: string) => true | string
    expect(validate("http://ok")).toBe(true)
    expect(validate("not a url")).toMatch(/Enter a valid URL/)
  })

  it("defaults the URL prompt to the cloud API for cloud targets", async () => {
    answers({ target: "cloud", url: DEFAULT_LIMETRY_CLOUD_BASE_URL })
    await resolveSetupTarget()
    expect(prompt.mock.calls[1]![0][0].default).toBeTruthy()
  })
})

describe("setupCommand (self-hosted)", () => {
  it("exits when the API is down", async () => {
    answers({ target: "oss", url: "http://localhost:3810" })
    responder = () => json({}, 503)
    await expect(setupCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("Could not connect")

    responder = () => {
      throw new Error("ECONNREFUSED")
    }
    await expect(setupCommand()).rejects.toThrow(ExitError)
  })

  it("saves a pasted bearer token after verifying it", async () => {
    answers({ target: "oss", url: "http://api.internal:3810", credential: "paste", key: "  a-very-long-bearer-token  " })
    await setupCommand()
    expect(fetchUrls).toEqual(["http://api.internal:3810/health", "http://api.internal:3810/v1/rules"])
    expect(JSON.parse(readFileSync(configPath, "utf8"))).toEqual({
      baseUrl: "http://api.internal:3810",
      apiKey: "a-very-long-bearer-token",
    })
    const keyQuestion = prompt.mock.calls.find((call) => call[0][0].name === "key")![0][0]
    expect(keyQuestion.validate("short")).toMatch(/at least 16/)
    expect(keyQuestion.validate("x".repeat(16))).toBe(true)
    const credentialQuestion = prompt.mock.calls.find((call) => call[0][0].name === "credential")![0][0]
    expect(credentialQuestion.default).toBe("paste")
  })

  it("refuses to save a rejected or unverifiable token", async () => {
    answers({ target: "oss", url: "http://localhost:3810", credential: "paste", key: "x".repeat(20) })
    responder = (url) => (url.endsWith("/health") ? json({ service: "limetry-server" }) : json({}, 401))
    await expect(setupCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("rejected")
    expect(existsSync(configPath)).toBe(false)

    responder = (url) => {
      if (url.endsWith("/health")) return json({ service: "limetry-server" })
      throw new Error("timeout")
    }
    await expect(setupCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("Could not verify")
  })

  it("creates a browser token for loopback APIs", async () => {
    answers({ target: "oss", url: "http://localhost:3810", credential: "browser" })
    localToken.mockResolvedValue("local-token")
    await setupCommand()
    expect(localToken).toHaveBeenCalledWith("http://localhost:3810")
    expect(JSON.parse(readFileSync(configPath, "utf8")).apiKey).toBe("local-token")
    const credentialQuestion = prompt.mock.calls.find((call) => call[0][0].name === "credential")![0][0]
    expect(credentialQuestion.default).toBe("browser")
  })

  it("rejects browser token setup for remote APIs", async () => {
    answers({ target: "oss", url: "https://api.example.com", credential: "browser" })
    await expect(setupCommand()).rejects.toThrow(ExitError)
    expect(localToken).not.toHaveBeenCalled()
  })
})

describe("setupCommand (cloud)", () => {
  beforeEach(() => {
    responder = () => json({ service: "limetry-enterprise" })
  })

  it("runs non-interactively with --yes", async () => {
    await setupCommand({ yes: true })
    expect(browserLogin).toHaveBeenCalledWith(expect.any(String), expect.any(String))
    expect(prompt).not.toHaveBeenCalled()
    expect(logs.join("\n")).toContain("Portal Tokens (UI fallback)")
  })

  it("asks for a portal URL on custom cloud hosts, mints a token and opens the portal", async () => {
    answers({ target: "cloud", url: "https://cloud.example.com", portalUrl: " https://app.example.com ", mint: true, openPortal: true })
    await setupCommand()
    expect(browserLogin).toHaveBeenCalledWith("https://cloud.example.com", "https://app.example.com")
    expect(tokenCreate).toHaveBeenCalledWith({ name: "agent", scopes: ["policy:evaluate", "actions:record"] })
    expect(openMock).toHaveBeenCalledWith("https://app.example.com/app/tokens")
  })

  it("detects a cloud API behind an OSS choice and skips minting", async () => {
    answers({ target: "oss", url: "http://localhost:3999", portalUrl: "http://localhost:3830", mint: false, openPortal: false })
    await setupCommand()
    const output = logs.join("\n")
    expect(output).toContain("This URL is Limetry Cloud")
    expect(output).toContain("Create one in the portal: http://localhost:3830/app/tokens/create")
    expect(output).toContain("Portal Tokens: http://localhost:3830/app/tokens")
    expect(tokenCreate).not.toHaveBeenCalled()
    expect(openMock).not.toHaveBeenCalled()
  })
})
