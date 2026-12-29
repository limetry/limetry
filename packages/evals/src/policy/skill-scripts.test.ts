import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { evaluateActionIntent, isResourceAllowed, isResourceRestricted } from "@limetry/evaluate"
import type { ActionIntent, ActionPolicy } from "@limetry/sdk"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { runPolicyEval } from "./golden.js"
import { buildPolicies } from "./policies.js"

const scripts = fileURLToPath(new URL("../../../limetry-skill/scripts/", import.meta.url))

const policy = {
  policy_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  organization_id: "org_demo",
  agent_id: "agent_demo",
  allowed_action_types: ["refund"],
  status: "active",
  updated_at: "2026-01-01T00:00:00.000Z",
}

const intent = {
  intent_id: "22222222-2222-4222-8222-222222222222",
  policy_id: policy.policy_id,
  agent_id: "agent_demo",
  action_type: "refund",
  resource: "orders/123",
  issued_at: "2026-01-01T00:00:00.000Z",
}

let dir = ""

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "limetry-skill-"))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

/**
 * Writes a JSON document to the temp directory and returns its path.
 */
function write(name: string, document: unknown): string {
  const path = join(dir, name)
  writeFileSync(path, JSON.stringify(document))
  return path
}

/**
 * Runs a skill script with Node.
 */
function run(script: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, [join(scripts, script), ...args], { encoding: "utf8" })
}

const usd = (amount_minor: unknown): unknown => ({ amount_minor, currency: "USD" })

describe("evaluate_intent.mjs cost rules", () => {
  it.each([
    ["no cost under a cap", { max_cost_minor: 500 }, undefined, "allow"],
    ["cost at the cap", { max_cost_minor: 500, currency: "USD" }, usd(500), "allow"],
    ["cost over the cap", { max_cost_minor: 500 }, usd(501), "deny"],
    ["another currency under a cap", { max_cost_minor: 500, currency: "EUR" }, usd(1), "deny"],
    ["another currency under a threshold", { approval_cost_minor: 500, currency: "EUR" }, usd(1), "deny"],
    ["another currency without a limit", { currency: "EUR" }, usd(1), "allow"],
    ["currency in another case", { max_cost_minor: 500, currency: "usd" }, usd(1), "allow"],
    ["cost below the threshold", { approval_cost_minor: 100 }, usd(99), "allow"],
    ["cost at the threshold", { approval_cost_minor: 100 }, usd(100), "approval_required"],
    ["cap before threshold", { max_cost_minor: 200, approval_cost_minor: 100 }, usd(201), "deny"],
    ["a required cost missing", { require_cost_action_types: ["refund"] }, undefined, "approval_required"],
    ["a required cost null", { require_cost_action_types: ["refund"] }, null, "approval_required"],
    ["a required cost present", { require_cost_action_types: ["refund"] }, usd(0), "allow"],
    ["a string amount", {}, usd("1"), "deny"],
    ["a cost without a currency", {}, { amount_minor: 1 }, "deny"],
    ["a string cap", { max_cost_minor: "500" }, usd(1), "deny"],
    ["a null threshold", { approval_cost_minor: null }, undefined, "deny"],
    ["a numeric currency", { currency: 840 }, undefined, "deny"],
    ["a string cost list", { require_cost_action_types: "refund" }, undefined, "deny"],
    ["a cost window without history", { approval_cost_minor: 100, cost_window_seconds: 60 }, usd(1), "approval_required"],
    ["a zero cost window", { approval_cost_minor: 100, cost_window_seconds: 0 }, undefined, "deny"],
    ["a fractional cost window", { approval_cost_minor: 100, cost_window_seconds: 1.5 }, undefined, "deny"],
    ["the longest cost window", { approval_cost_minor: 100, cost_window_seconds: 2_678_400 }, undefined, "allow"],
    ["a cost window over 31 days", { approval_cost_minor: 100, cost_window_seconds: 2_678_401 }, undefined, "deny"],
    ["a cost window without a threshold", { cost_window_seconds: 60 }, undefined, "deny"],
    ["a null cost list", { require_cost_action_types: null }, undefined, "deny"],
  ])("agrees with the evaluator on %s", (_name, rules, cost, decision) => {
    const document = { ...policy, ...rules }
    const priced = { ...intent, cost }
    const result = run("evaluate_intent.mjs", [
      "--policy", write("policy.json", document),
      "--intent", write("intent.json", priced),
    ])
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: decision === "allow", decision })
    expect(result.status).toBe(decision === "allow" ? 0 : 1)
    expect(evaluateActionIntent(
      priced as unknown as ActionIntent,
      document as unknown as ActionPolicy,
    ).decision).toBe(decision)
  })
})

describe("evaluate_intent.mjs metadata limits", () => {
  const limit = { action_types: ["refund"], key: "percent_off", max: 99, approval_at: 25 }
  it.each([
    ["below both bounds", [limit], { percent_off: "24" }, "allow"],
    ["at approval_at", [limit], { percent_off: "25" }, "approval_required"],
    ["over max", [limit], { percent_off: "100" }, "deny"],
    ["missing metadata", [limit], undefined, "approval_required"],
    ["text", [limit], { percent_off: "ten" }, "deny"],
    ["another action type", [{ ...limit, action_types: ["other"] }], undefined, "allow"],
    ["a limit without bounds", [{ action_types: ["refund"], key: "percent_off" }], { percent_off: "1" }, "deny"],
    ["an empty key", [{ ...limit, key: "" }], undefined, "deny"],
    ["null limits", null, undefined, "deny"],
  ])("agrees with the evaluator on %s", (_name, metadata_limits, metadata, decision) => {
    const document = { ...policy, metadata_limits }
    const request = { ...intent, metadata }
    const result = run("evaluate_intent.mjs", [
      "--policy", write("policy.json", document),
      "--intent", write("intent.json", request),
    ])
    expect(JSON.parse(result.stdout)).toMatchObject({ decision })
    expect(evaluateActionIntent(
      request as unknown as ActionIntent,
      document as unknown as ActionPolicy,
    ).decision).toBe(decision)
  })
})

describe("resource_match.mjs", () => {
  it("agrees with the evaluator on every golden resource and pattern", async () => {
    const copy = await import(join(scripts, "resource_match.mjs")) as {
      isResourceAllowed: typeof isResourceAllowed
      isResourceRestricted: typeof isResourceRestricted
    }
    const patterns = Object.values(buildPolicies()).flatMap((document) => [
      ...document.allowed_resource_patterns ?? [],
      ...document.blocked_resource_patterns ?? [],
      ...document.require_approval_resource_patterns ?? [],
    ])
    const resources = runPolicyEval().results.map((row) => String(row.outcome.intent?.resource ?? ""))
    for (const resource of resources) {
      for (const pattern of patterns) {
        const label = `${resource} against ${pattern}`
        expect(copy.isResourceAllowed(resource, pattern), label).toBe(isResourceAllowed(resource, pattern))
        expect(copy.isResourceRestricted(resource, pattern), label).toBe(isResourceRestricted(resource, pattern))
      }
    }
  })
})

describe("validate_policy.mjs cost fields", () => {
  it("accepts well-formed cost fields", () => {
    const path = write("policy.json", {
      ...policy,
      max_cost_minor: 500,
      approval_cost_minor: 0,
      currency: "USD",
      require_cost_action_types: ["refund"],
    })
    expect(run("validate_policy.mjs", ["--file", path]).status).toBe(0)
  })

  it.each([
    ["max_cost_minor", "500"],
    ["max_cost_minor", 0],
    ["approval_cost_minor", -1],
    ["approval_cost_minor", null],
    ["currency", 840],
    ["require_cost_action_types", "refund"],
    ["require_cost_action_types", [1]],
    ["cost_window_seconds", 60],
    ["metadata_limits", [{ action_types: ["refund"], key: "percent_off" }]],
    ["metadata_limits", [{ action_types: ["refund"], key: "", max: 1 }]],
  ])("rejects %s set to %j", (field, value) => {
    const result = run("validate_policy.mjs", [
      "--file", write("policy.json", { ...policy, [field]: value }),
    ])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`'${field}'`)
  })

  it.each([[2_678_400, 0], [2_678_401, 1]])("caps cost_window_seconds: %i exits %i", (cost_window_seconds, status) => {
    const path = write("policy.json", { ...policy, approval_cost_minor: 100, cost_window_seconds })
    expect(run("validate_policy.mjs", ["--file", path]).status).toBe(status)
  })
})
