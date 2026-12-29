import { describe, expect, it } from "vitest"

import { type CostEntry, evaluateWithCostWindow } from "./cost-window.js"

const NOW = Date.parse("2026-12-29T12:00:00.000Z")

const policy = {
  policy_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  organization_id: "org_demo",
  agent_id: "*",
  allowed_action_types: ["pay"],
  max_cost_minor: 1_000,
  approval_cost_minor: 100,
  cost_window_seconds: 60,
  status: "active" as const,
  updated_at: "2026-01-01T00:00:00.000Z",
}

function pay(amount_minor: number, resource = "vendor:acme") {
  return {
    intent_id: "22222222-2222-4222-8222-222222222222",
    policy_id: policy.policy_id,
    agent_id: "agent_demo",
    action_type: "pay",
    resource,
    cost: { amount_minor, currency: "USD" },
    issued_at: "2026-12-29T12:00:00.000Z",
  }
}

/** Evaluates payments in order and returns the decisions. */
function decide(steps: Array<[amount: number, resource: string, atSeconds: number]>): string[] {
  let entries: CostEntry[] = []
  return steps.map(([amount, resource, atSeconds]) => {
    const result = evaluateWithCostWindow(pay(amount, resource), policy, entries, NOW + atSeconds * 1000)
    entries = result.entries
    return result.evaluation.decision
  })
}

describe("evaluateWithCostWindow", () => {
  it("holds the payment that brings the total to the threshold", () => {
    expect(decide([[60, "vendor:acme", 0], [39, "vendor:acme", 1], [1, "vendor:acme", 2]]))
      .toEqual(["allow", "allow", "approval_required"])
  })

  it("counts held payments and other spellings of the resource", () => {
    expect(decide([[100, "vendor:acme", 0], [1, "vendor: ACME", 1]]))
      .toEqual(["approval_required", "approval_required"])
  })

  it("ignores denied payments, other resources, and expired entries", () => {
    expect(decide([
      [5_000, "vendor:acme", 0],
      [99, "vendor:acme", 1],
      [99, "vendor:other", 2],
      [99, "vendor:acme", 61],
    ])).toEqual(["deny", "allow", "allow", "allow"])
  })

  it("explains the total and drops expired entries", () => {
    const entries = [
      { resource: "vendor:acme", amount_minor: 50, at: NOW - 60_000 },
      { resource: "vendor:acme", amount_minor: 70, at: NOW - 1_000 },
    ]
    const result = evaluateWithCostWindow(pay(30), policy, entries, NOW)
    expect(result.evaluation.reasons).toEqual([
      "cost 30 plus 70 in the last 60 seconds meets approval_cost_minor 100",
    ])
    expect(result.entries.map((entry) => entry.amount_minor)).toEqual([70, 30])
  })

  it("stores nothing for an intent without a cost or a policy without a window", () => {
    expect(evaluateWithCostWindow({ ...pay(1), cost: undefined }, policy, [], NOW).entries).toEqual([])
    const plain = evaluateWithCostWindow(pay(99), { ...policy, cost_window_seconds: undefined }, [], NOW)
    expect(plain.entries).toEqual([])
    expect(plain.evaluation.decision).toBe("allow")
  })
})
