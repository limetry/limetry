import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  browserLogin: vi.fn(),
  status: vi.fn(),
  logout: vi.fn(),
  env: vi.fn(),
  policyApply: vi.fn(),
  evaluate: vi.fn(),
  approvalsList: vi.fn(),
  approvalsResolve: vi.fn(),
  auditTail: vi.fn(),
  doctor: vi.fn(),
  setup: vi.fn(),
  tokenCreate: vi.fn(),
  tokenList: vi.fn(),
  tokenRevoke: vi.fn(),
  tokenScope: vi.fn(),
  installHandlers: vi.fn(),
}))

vi.mock("./commands/auth/browser.js", () => ({ clerkAuthProvider: { login: mocks.browserLogin } }))
vi.mock("./commands/auth/login.js", () => ({ loginCommand: mocks.login }))
vi.mock("./commands/auth/session.js", () => ({
  authStatusCommand: mocks.status,
  authLogoutCommand: mocks.logout,
  authEnvCommand: mocks.env,
}))
vi.mock("./commands/governance/index.js", () => ({
  policyApplyCommand: mocks.policyApply,
  evalCommand: mocks.evaluate,
  approvalsListCommand: mocks.approvalsList,
  approvalsResolveCommand: mocks.approvalsResolve,
  auditTailCommand: mocks.auditTail,
  doctorCommand: mocks.doctor,
}))
vi.mock("./commands/setup/index.js", () => ({ setupCommand: mocks.setup }))
vi.mock("./commands/token/create.js", () => ({ tokenCreateCommand: mocks.tokenCreate }))
vi.mock("./commands/token/list.js", () => ({ tokenListCommand: mocks.tokenList }))
vi.mock("./commands/token/revoke.js", () => ({ tokenRevokeCommand: mocks.tokenRevoke }))
vi.mock("./commands/token/scope.js", () => ({ tokenScopeCommand: mocks.tokenScope }))
vi.mock("./utils/errors.js", () => ({ installCliErrorHandlers: mocks.installHandlers }))

const originalArgv = process.argv

async function run(...args: string[]): Promise<void> {
  process.argv = ["node", "limetry", ...args]
  vi.resetModules()
  await import("./index.js")
  // Let async Commander actions settle.
  await new Promise((resolve) => setTimeout(resolve, 0))
}

afterEach(() => {
  process.argv = originalArgv
  vi.clearAllMocks()
})

describe("limetry CLI entrypoint", () => {
  it("installs error handlers and dispatches setup with options", async () => {
    await run("setup", "--yes")
    expect(mocks.installHandlers).toHaveBeenCalled()
    expect(mocks.setup).toHaveBeenCalledWith({ yes: true })
  })

  it("dispatches login and auth subcommands", async () => {
    await run("login")
    expect(mocks.login).toHaveBeenCalled()
    await run("auth", "login")
    expect(mocks.browserLogin).toHaveBeenCalled()
    await run("auth", "status")
    expect(mocks.status).toHaveBeenCalled()
    await run("auth", "logout")
    expect(mocks.logout).toHaveBeenCalled()
    await run("auth", "env")
    expect(mocks.env).toHaveBeenCalled()
    await run("doctor")
    expect(mocks.doctor).toHaveBeenCalled()
  })

  it("parses policy, eval and audit flags", async () => {
    await run("policy", "apply", "--allow", "read", "write", "--deny", "delete", "--max-cost", "100")
    expect(mocks.policyApply.mock.calls[0]![0]).toMatchObject({
      allow: ["read", "write"],
      deny: ["delete"],
      maxCost: "100",
    })
    await run("eval", "-f", "intent.json")
    expect(mocks.evaluate.mock.calls[0]![0]).toMatchObject({ file: "intent.json" })
    await run("audit", "tail", "-n", "5", "--agent-id", "bot")
    expect(mocks.auditTail.mock.calls[0]![0]).toMatchObject({ limit: "5", agentId: "bot" })
  })

  it("maps approvals approve and deny to the resolver", async () => {
    await run("approvals", "list")
    expect(mocks.approvalsList.mock.calls[0]![0]).toMatchObject({ status: "pending" })
    await run("approvals", "approve", "ap_1", "--reviewer", "alice", "-f", "i.json")
    expect(mocks.approvalsResolve).toHaveBeenLastCalledWith({
      approvalId: "ap_1",
      decision: "approve",
      reviewer: "alice",
      intentFile: "i.json",
    })
    await run("approvals", "deny", "ap_2")
    expect(mocks.approvalsResolve).toHaveBeenLastCalledWith({
      approvalId: "ap_2",
      decision: "deny",
      reviewer: undefined,
    })
  })

  it("dispatches token subcommands", async () => {
    await run("token", "create", "-n", "ci", "-s", "a", "b")
    expect(mocks.tokenCreate.mock.calls[0]![0]).toMatchObject({ name: "ci", scopes: ["a", "b"] })
    await run("token", "list")
    expect(mocks.tokenList).toHaveBeenCalled()
    await run("token", "revoke", "tok_1")
    expect(mocks.tokenRevoke.mock.calls[0]![0]).toBe("tok_1")
    await run("token", "scope", "view")
    expect(mocks.tokenScope.mock.calls[0]![0]).toBe("view")
  })
})
