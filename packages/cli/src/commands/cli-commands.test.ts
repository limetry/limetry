import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const home = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mkdtempSync } = require("node:fs") as typeof import("node:fs")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tmpdir } = require("node:os") as typeof import("node:os")
  const dir = mkdtempSync(`${tmpdir()}/limetry-cli-home-`)
  process.env.HOME = dir
  process.env.USERPROFILE = dir
  return dir
})

const prompt = vi.hoisted(() => vi.fn())
vi.mock("inquirer", () => ({ default: { prompt } }))

const browserLogin = vi.hoisted(() => vi.fn())
vi.mock("./auth/browser.js", () => ({
  clerkAuthProvider: { id: "clerk", login: browserLogin },
  browserLoginCommand: browserLogin,
}))

import {
  authenticatedFetch,
  clearPersistedSession,
  ensureAuthenticatedConfig,
  refreshCloudSession,
} from "../utils/auth.js"
import { type CliConfig, getConfig, promptForEmail, promptForPassword, requireAuth, saveConfig } from "../utils/config.js"
import { loginCommand } from "./auth/login.js"
import { authEnvCommand, authLogoutCommand, authStatusCommand } from "./auth/session.js"
import {
  approvalsListCommand,
  approvalsResolveCommand,
  auditTailCommand,
  doctorCommand,
  evalCommand,
  policyApplyCommand,
} from "./governance/index.js"
import { tokenCreateCommand } from "./token/create.js"
import { tokenListCommand } from "./token/list.js"
import { tokenRevokeCommand } from "./token/revoke.js"
import { tokenScopeCommand } from "./token/scope.js"

const configPath = join(home, ".limetry", "config.json")

class ExitError extends Error {
  constructor(readonly code: number | undefined) {
    super(`process.exit(${code})`)
  }
}

type FetchCall = { url: string; init: RequestInit }
let fetchCalls: FetchCall[] = []
let responder: (call: FetchCall) => Response | Promise<Response>
let logs: string[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

function writeConfig(config: Partial<CliConfig> & Record<string, unknown>): void {
  mkdirSync(join(home, ".limetry"), { recursive: true })
  writeFileSync(configPath, JSON.stringify(config))
}

const ossConfig = { baseUrl: "http://localhost:3810/", apiKey: "oss-token", authProvider: "oss" as const, tenantId: "t1" }

beforeEach(() => {
  fetchCalls = []
  logs = []
  responder = () => json({})
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const call = { url: String(input), init }
    fetchCalls.push(call)
    return responder(call)
  }))
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new ExitError(code)
  }) as never)
  const capture = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "))
  }
  vi.spyOn(console, "log").mockImplementation(capture)
  vi.spyOn(console, "error").mockImplementation(capture)
  writeConfig(ossConfig)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  prompt.mockReset()
  browserLogin.mockReset()
  rmSync(join(home, ".limetry"), { recursive: true, force: true })
})

function authHeader(call: FetchCall): string | null {
  return new Headers(call.init.headers).get("Authorization")
}

describe("config persistence", () => {
  it("saves config with private permissions and reads it back", () => {
    rmSync(join(home, ".limetry"), { recursive: true, force: true })
    expect(getConfig()).toBeNull()
    saveConfig({ baseUrl: "https://x", apiKey: "k" })
    expect(getConfig()).toEqual({ baseUrl: "https://x", apiKey: "k" })
    expect(statSync(configPath).mode & 0o777).toBe(0o600)
  })

  it("rejects malformed config files", () => {
    writeFileSync(configPath, JSON.stringify({ baseUrl: 1 }))
    expect(getConfig()).toBeNull()
    writeFileSync(configPath, "not json")
    expect(getConfig()).toBeNull()
  })

  it("logs instead of throwing when the config cannot be written", () => {
    rmSync(join(home, ".limetry"), { recursive: true, force: true })
    writeFileSync(join(home, ".limetry"), "a file where the directory should be")
    try {
      saveConfig({ baseUrl: "https://x", apiKey: "k" })
      expect(logs.join("\n")).toContain("Failed to save config")
    } finally {
      rmSync(join(home, ".limetry"), { force: true })
    }
  })

  it("requireAuth exits when there is no usable token", () => {
    writeConfig({ baseUrl: "https://x", apiKey: "" })
    expect(() => requireAuth()).toThrow(ExitError)
    writeConfig({ baseUrl: "https://x", apiKey: "k" })
    expect(requireAuth().apiKey).toBe("k")
  })

  it("prompts for email and password", async () => {
    prompt.mockResolvedValueOnce({ email: "a@b.co" }).mockResolvedValueOnce({ password: "pw" })
    expect(await promptForEmail()).toBe("a@b.co")
    const validate = prompt.mock.calls[0]![0][0].validate as (input: string) => true | string
    expect(validate("a@b.co")).toBe(true)
    expect(validate("nope")).toBe("Invalid email")
    expect(await promptForPassword()).toBe("pw")
  })
})

describe("auth utilities", () => {
  it("returns an existing config without logging in", async () => {
    expect((await ensureAuthenticatedConfig()).apiKey).toBe("oss-token")
    expect(browserLogin).not.toHaveBeenCalled()
  })

  it("exits for OSS configs without a token", async () => {
    writeConfig({ ...ossConfig, apiKey: "" })
    await expect(ensureAuthenticatedConfig()).rejects.toThrow(ExitError)
  })

  it("starts a browser login when no config exists", async () => {
    rmSync(configPath)
    browserLogin.mockImplementation(async () => {
      writeConfig({ baseUrl: "https://cloud", apiKey: "fresh", authProvider: "cloud" })
    })
    expect((await ensureAuthenticatedConfig()).apiKey).toBe("fresh")
  })

  it("exits when browser login does not produce a session", async () => {
    rmSync(configPath)
    browserLogin.mockResolvedValue(undefined)
    await expect(ensureAuthenticatedConfig()).rejects.toThrow(ExitError)
  })

  it("refreshes cloud sessions and saves the new tokens", async () => {
    const cloud: CliConfig = { baseUrl: "https://cloud/", apiKey: "old", refreshToken: "r1", authProvider: "cloud" }
    expect(await refreshCloudSession({ ...cloud, authProvider: "oss" })).toBeNull()
    expect(await refreshCloudSession({ ...cloud, refreshToken: undefined })).toBeNull()

    responder = () => json({}, 401)
    expect(await refreshCloudSession(cloud)).toBeNull()

    responder = () => json({ accessToken: "new", refreshToken: "r2", expiresIn: 60, baseUrl: "" })
    const refreshed = await refreshCloudSession(cloud)
    expect(refreshed).toMatchObject({ apiKey: "new", accessToken: "new", refreshToken: "r2", baseUrl: "https://cloud/" })
    expect(fetchCalls.at(-1)!.url).toBe("https://cloud/v1/auth/cli/refresh")
    expect(getConfig()?.refreshToken).toBe("r2")
  })

  it("retries a 401 once after refreshing a cloud session", async () => {
    const cloud: CliConfig = { baseUrl: "https://cloud", apiKey: "old", refreshToken: "r1", authProvider: "cloud" }
    responder = (call) => {
      if (call.url.endsWith("/refresh")) {
        return json({ accessToken: "new", refreshToken: "r2", expiresIn: 60, baseUrl: "https://cloud" })
      }
      return authHeader(call) === "Bearer new" ? json({ ok: true }) : json({}, 401)
    }
    const response = await authenticatedFetch(cloud, "/v1/x", { headers: { "X-Test": "1" } })
    expect(response.status).toBe(200)
    expect(fetchCalls.map((call) => call.url)).toEqual([
      "https://cloud/v1/x",
      "https://cloud/v1/auth/cli/refresh",
      "https://cloud/v1/x",
    ])
  })

  it("falls back to browser login when refresh fails", async () => {
    const cloud: CliConfig = { baseUrl: "https://cloud", apiKey: "old", authProvider: "cloud" }
    browserLogin.mockResolvedValue({ ...cloud, apiKey: "browser" })
    responder = (call) => (authHeader(call) === "Bearer browser" ? json({}) : json({}, 401))
    expect((await authenticatedFetch(cloud, "/v1/x")).status).toBe(200)
    expect(browserLogin).toHaveBeenCalledWith("https://cloud")
  })

  it("does not retry 401s for OSS configs", async () => {
    responder = () => json({}, 401)
    expect((await authenticatedFetch(ossConfig, "/v1/x")).status).toBe(401)
    expect(fetchCalls).toHaveLength(1)
    expect(fetchCalls[0]!.url).toBe("http://localhost:3810/v1/x")
  })

  it("clears the persisted session but keeps the endpoint", () => {
    writeConfig({ baseUrl: "https://cloud", apiKey: "a", accessToken: "a", refreshToken: "r", authProvider: "cloud" })
    clearPersistedSession()
    expect(getConfig()).toEqual({ baseUrl: "https://cloud", apiKey: "", authProvider: "cloud" })
    rmSync(configPath)
    expect(() => clearPersistedSession()).not.toThrow()
  })
})

describe("auth commands", () => {
  it("login delegates to the browser provider", async () => {
    await loginCommand()
    expect(browserLogin).toHaveBeenCalled()
  })

  it("status reports unauthenticated, authenticated and refreshed sessions", async () => {
    rmSync(configPath)
    await authStatusCommand()
    expect(logs.join("\n")).toContain("Not authenticated")

    writeConfig({ ...ossConfig, email: "ada@example.com" })
    await authStatusCommand()
    expect(logs.join("\n")).toContain("Authenticated as ada@example.com")

    writeConfig({ baseUrl: "https://cloud", apiKey: "a", refreshToken: "r", authProvider: "cloud", accessTokenExpiresAt: 1 })
    responder = () => json({}, 401)
    await expect(authStatusCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("Cloud session expired")

    responder = () => json({ accessToken: "b", refreshToken: "r2", expiresIn: 60, baseUrl: "https://cloud" })
    await authStatusCommand()
    expect(getConfig()?.accessToken).toBe("b")
  })

  it("env prints shell-quoted exports", async () => {
    writeConfig({ ...ossConfig, apiKey: "it's" })
    await authEnvCommand()
    expect(logs).toContain("export LIMETRY_BASE_URL='http://localhost:3810/'")
    expect(logs).toContain("export LIMETRY_API_KEY='it'\\''s'")
  })

  it("logout revokes cloud refresh tokens and clears the session", async () => {
    writeConfig({ baseUrl: "https://cloud/", apiKey: "a", refreshToken: "r", authProvider: "cloud" })
    responder = () => {
      throw new Error("offline")
    }
    await authLogoutCommand()
    expect(fetchCalls[0]!.url).toBe("https://cloud/v1/auth/cli/revoke")
    expect(getConfig()?.apiKey).toBe("")
    expect(logs.join("\n")).toContain("Logged out")

    fetchCalls = []
    await authLogoutCommand()
    expect(fetchCalls).toHaveLength(0)
  })
})

describe("token commands", () => {
  it("creates a token from flags", async () => {
    responder = () => json({ id: "tok_1", token: "limetry_secret" }, 201)
    await tokenCreateCommand({ name: "ci", scopes: ["policy:evaluate"], expires: "2030-01-01" })
    const body = JSON.parse(String(fetchCalls[0]!.init.body))
    expect(body).toEqual({ name: "ci", scopes: ["policy:evaluate"], expiresAt: "2030-01-01T00:00:00.000Z" })
    expect(authHeader(fetchCalls[0]!)).toBe("Bearer oss-token")
    expect(logs.join("\n")).toContain("Token: limetry_secret")
  })

  it("prompts for a name and scopes when not given", async () => {
    prompt.mockResolvedValueOnce({ name: "agent" }).mockResolvedValueOnce({ scopes: ["actions:record"] })
    responder = () => json({ id: "tok_2", token: "t" }, 201)
    await tokenCreateCommand({})
    const validate = prompt.mock.calls[1]![0][0].validate as (selected: string[]) => true | string
    expect(validate([])).toBe("Pick at least one scope")
    expect(validate(["x"])).toBe(true)
    expect(JSON.parse(String(fetchCalls[0]!.init.body))).toEqual({ name: "agent", scopes: ["actions:record"], expiresAt: null })
  })

  it("exits with the server error when creation fails", async () => {
    responder = () => new Response("forbidden", { status: 403 })
    await expect(tokenCreateCommand({ name: "x", scopes: ["a"] })).rejects.toThrow(ExitError)
  })

  it("lists tokens, including the empty case", async () => {
    responder = () => json([])
    await tokenListCommand()
    expect(logs.join("\n")).toContain("No access tokens found")

    responder = () => json([
      { id: "1", name: "ci", token: "", scopes: ["a", "b"], createdAt: "2026-01-01", expiresAt: null },
      { id: "2", name: "old", token: "", scopes: [], createdAt: "2026-01-01", expiresAt: "2027-01-01" },
    ])
    await tokenListCommand()
    const output = logs.join("\n")
    expect(output).toContain("Scopes: a, b")
    expect(output).toContain("Expires: Never")

    responder = () => new Response("boom", { status: 500 })
    await expect(tokenListCommand()).rejects.toThrow(ExitError)
  })

  it("revokes only after confirmation", async () => {
    prompt.mockResolvedValueOnce({ confirm: false })
    await tokenRevokeCommand("tok_1")
    expect(fetchCalls).toHaveLength(0)
    expect(logs.join("\n")).toContain("Cancelled")

    prompt.mockResolvedValueOnce({ confirm: true })
    responder = () => new Response(null, { status: 204 })
    await tokenRevokeCommand("tok_1")
    expect(fetchCalls[0]!.url).toBe("http://localhost:3810/v1/tokens/tok_1")
    expect(fetchCalls[0]!.init.method).toBe("DELETE")

    prompt.mockResolvedValueOnce({ confirm: true })
    responder = () => new Response("nope", { status: 404 })
    await expect(tokenRevokeCommand("tok_1")).rejects.toThrow(ExitError)
  })

  it("handles scope sub-actions", async () => {
    await tokenScopeCommand("view")
    await tokenScopeCommand("add")
    expect(logs.join("\n")).toContain("Scope action: add")
    await expect(tokenScopeCommand("explode")).rejects.toThrow(ExitError)
  })
})

describe("governance commands", () => {
  const intent = {
    intent_id: "",
    policy_id: "p1",
    agent_id: "agent",
    action_type: "deploy",
    resource: "prod",
    issued_at: "",
  }

  it("applies a generated policy from flags", async () => {
    responder = () => json({ ok: true })
    await policyApplyCommand({ agentId: "bot", allow: ["read"], deny: ["delete"], blockResource: ["prod/*"], maxCost: "500" })
    const call = fetchCalls[0]!
    expect(call.init.method).toBe("PUT")
    const body = JSON.parse(String(call.init.body))
    expect(body.tenant_id).toBe("t1")
    expect(body.policy.agent_id).toBe("bot")
    expect(call.url).toBe(`http://localhost:3810/v1/policies/${body.policy.policy_id}`)
  })

  it("applies a policy file and exits on server errors", async () => {
    const file = join(home, "policy.json")
    writeFileSync(file, JSON.stringify({ policy_id: "from-file" }))
    responder = () => new Response("not json", { status: 422 })
    await expect(policyApplyCommand({ file })).rejects.toThrow(ExitError)
    expect(fetchCalls[0]!.url).toBe("http://localhost:3810/v1/policies/from-file")
    expect(logs.join("\n")).toContain("Policy apply failed (422)")

    writeConfig({ ...ossConfig, tenantId: undefined })
    responder = () => json({})
    await policyApplyCommand({})
    expect(JSON.parse(String(fetchCalls[1]!.init.body)).tenant_id).toBe("default")
  })

  it("evaluates intents from a file and prints each decision kind", async () => {
    const file = join(home, "intent.json")
    writeFileSync(file, JSON.stringify(intent))

    responder = () => json({ decision: "allow" })
    await evalCommand({ file })
    const body = JSON.parse(String(fetchCalls[0]!.init.body))
    expect(body.intent.intent_id).toMatch(/[0-9a-f-]{36}/)
    expect(body.intent.issued_at).toBeTruthy()
    expect(logs.join("\n")).toContain("ALLOW deploy → prod")

    writeFileSync(file, JSON.stringify({ intent, policy_id: "override" }))
    responder = () => json({ decision: "approval_required", approval_id: "ap_1", reasons: ["needs review"] })
    await evalCommand({ file })
    expect(JSON.parse(String(fetchCalls[1]!.init.body)).policy_id).toBe("override")
    expect(logs.join("\n")).toContain("APPROVAL_REQUIRED deploy → prod (ap_1)")
    expect(logs.join("\n")).toContain("needs review")

    responder = () => json({ approved: true })
    await evalCommand({ file })
    responder = () => json({ approved: false })
    await evalCommand({ file })
    expect(logs.join("\n")).toContain("DENY deploy → prod")

    responder = () => json({ error: "bad" }, 400)
    await expect(evalCommand({ file })).rejects.toThrow(ExitError)
  })

  it("requires a file or piped stdin for eval", async () => {
    const original = process.stdin.isTTY
    Object.defineProperty(process.stdin, "isTTY", { value: true, configurable: true })
    try {
      await expect(evalCommand({})).rejects.toThrow(ExitError)
      expect(logs.join("\n")).toContain("Provide ActionIntent JSON")
    } finally {
      Object.defineProperty(process.stdin, "isTTY", { value: original, configurable: true })
    }
  })

  it("lists and resolves approvals", async () => {
    responder = () => json({ approvals: [] })
    await approvalsListCommand({})
    expect(fetchCalls[0]!.url).toBe("http://localhost:3810/v1/approvals?status=pending")
    await approvalsListCommand({ status: "approved" })
    expect(fetchCalls[1]!.url).toContain("status=approved")

    const intentFile = join(home, "approve.json")
    writeFileSync(intentFile, JSON.stringify(intent))
    await approvalsResolveCommand({ approvalId: "ap_1", decision: "approve", intentFile })
    expect(fetchCalls[2]!.url).toBe("http://localhost:3810/v1/approvals/ap_1/approve")
    expect(JSON.parse(String(fetchCalls[2]!.init.body))).toMatchObject({ reviewer: "cli-operator", intent })

    await approvalsResolveCommand({ approvalId: "ap_2", decision: "deny", reviewer: "bob" })
    expect(fetchCalls[3]!.url).toBe("http://localhost:3810/v1/approvals/ap_2/deny")
    expect(logs.join("\n")).toContain("Approval ap_2 denyd")

    responder = () => json({}, 500)
    await expect(approvalsListCommand({})).rejects.toThrow(ExitError)
    await expect(approvalsResolveCommand({ approvalId: "x", decision: "deny" })).rejects.toThrow(ExitError)
  })

  it("tails audit events with filters", async () => {
    responder = () => json({ events: [] })
    await auditTailCommand({ limit: "5", eventType: "decision", agentId: "bot" })
    expect(fetchCalls[0]!.url).toBe("http://localhost:3810/v1/audit?limit=5&event_type=decision&agent_id=bot")
    await auditTailCommand({})
    expect(fetchCalls[1]!.url).toBe("http://localhost:3810/v1/audit?limit=20")
    responder = () => json({}, 403)
    await expect(auditTailCommand({})).rejects.toThrow(ExitError)
  })

  it("doctor checks health and authenticated access", async () => {
    responder = () => json({ ok: true })
    await doctorCommand()
    expect(fetchCalls.map((call) => call.url)).toEqual([
      "http://localhost:3810/health",
      "http://localhost:3810/v1/policies",
    ])
    expect(logs.join("\n")).toContain("Doctor checks passed")
  })

  it("doctor fails on unhealthy, unreachable or unauthorized servers", async () => {
    responder = () => json({}, 503)
    await expect(doctorCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("Health check failed: HTTP 503")

    responder = () => {
      throw new Error("ECONNREFUSED")
    }
    await expect(doctorCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("ECONNREFUSED")

    responder = (call) => (call.url.endsWith("/health") ? json({ ok: true }) : json({}, 401))
    await expect(doctorCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("API key rejected")

    responder = (call) => (call.url.endsWith("/health") ? json({ ok: true }) : json({}, 500))
    await expect(doctorCommand()).rejects.toThrow(ExitError)
    expect(logs.join("\n")).toContain("Policies endpoint failed (500)")
  })
})

describe("test harness", () => {
  it("isolates HOME so the real config is never touched", () => {
    expect(configPath.startsWith(home)).toBe(true)
    expect(existsSync(configPath)).toBe(true)
    expect(JSON.parse(readFileSync(configPath, "utf8")).apiKey).toBe("oss-token")
  })
})
