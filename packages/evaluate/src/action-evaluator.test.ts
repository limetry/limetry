import { afterEach, describe, expect, it, vi } from "vitest"

import { evaluateActionIntent } from "./action-evaluator.js"

const intent = {
  intent_id: "22222222-2222-4222-8222-222222222222",
  policy_id: "11111111-1111-4111-8111-111111111111",
  agent_id: "agent_demo",
  action_type: "refund",
  resource: "orders/123",
  issued_at: "2026-12-11T12:00:00.000Z",
}

const policy = {
  policy_id: intent.policy_id,
  version: 1,
  organization_id: "org_demo",
  agent_id: "*",
  allowed_action_types: ["refund"],
  status: "active" as const,
  updated_at: "2026-12-11T12:00:00.000Z",
}

const spendingPolicy = {
  policy_id: intent.policy_id,
  version: 1,
  organization_id: "org_demo",
  agent_id: "*",
  limits: {
    max_single_transaction_minor: 5_000,
    max_daily_spend_minor: 20_000,
    max_monthly_spend_minor: 100_000,
    currency: "USD",
  },
  velocity: {
    max_transactions_per_minute: 10,
    max_transactions_per_hour: 100,
    max_transactions_per_day: 500,
    max_aggregate_amount_per_hour_minor: 50_000,
  },
  replay: {
    nonce_window_seconds: 300,
    max_clock_skew_seconds: 60,
    require_monotonic_nonce: false,
  },
  isolation: {
    max_concurrent_pending_intents: 5,
    max_pending_aggregate_minor: 25_000,
    intent_ttl_seconds: 900,
    enforce_unique_payee_per_intent_batch: false,
  },
  destination_rules: {
    allowed_merchant_ids: [],
    allowed_mcc_codes: [],
    blocked_merchant_ids: [],
    require_merchant_allowlist: false,
  },
  effective_window: {
    effective_from: "2026-01-01T00:00:00.000Z",
    expires_at: null,
  },
  status: "active" as const,
  updated_at: "2026-12-11T12:00:00.000Z",
}

afterEach(() => {
  vi.useRealTimers()
})

describe("evaluateActionIntent", () => {
  it("allows an intent matching an active policy", () => {
    expect(evaluateActionIntent(intent, policy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies an intent outside the allowed action types", () => {
    expect(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      policy,
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["action_type delete is not in allowed_action_types"],
    })
  })

  it("requires approval when the policy matches an approval rule", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 100, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    )).toMatchObject({
      approved: false,
      decision: "approval_required",
      reasons: ["cost 100 meets approval_cost_minor 100"],
    })
  })

  it("returns a fresh decision id on every evaluation", () => {
    const first = evaluateActionIntent(intent, policy)
    const second = evaluateActionIntent(intent, policy)
    expect(first.decision_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(second.decision_id).not.toBe(first.decision_id)
  })

  it("denies when the policy is suspended", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, status: "suspended" as const },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("denies when the policy is revoked", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, status: "revoked" as const },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("denies before the policy effective_from instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-12T00:00:00.000Z" },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("allows at the policy effective_from instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-11T12:00:00.000Z" },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows after the policy effective_from instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-10T00:00:00.000Z" },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies at the policy expires_at instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-11T12:00:00.000Z" },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("denies after the policy expires_at instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-10T00:00:00.000Z" },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("allows before the policy expires_at instant", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-12T00:00:00.000Z" },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows when expires_at is null", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, expires_at: null },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies an explicitly denied action type", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, denied_action_types: ["refund"] },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["action_type refund is denied"],
    })
  })

  it("allows when the denied list names other action types", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, denied_action_types: ["delete", "export"] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows any action type when allowed_action_types is empty", () => {
    expect(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      { ...policy, allowed_action_types: [] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies when the agent does not match the policy agent", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, agent_id: "agent_other" },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["agent_id agent_demo does not match policy agent agent_other"],
    })
  })

  it("allows when the agent matches the policy agent", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, agent_id: "agent_demo" },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies a resource matching a blocked pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, blocked_resource_patterns: ["orders/*"] },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["resource orders/123 matches blocked pattern orders/*"],
    })
  })

  it("allows a resource matching no blocked pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, blocked_resource_patterns: ["users/*", "billing/*"] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows a resource matching an allowed pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: ["users/*", "orders/*"] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies a resource matching no allowed pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: ["users/*"] },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["resource orders/123 does not match any allowed_resource_patterns"],
    })
  })

  it("allows any resource when allowed_resource_patterns is empty", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: [] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies a cost above max_cost_minor", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 501, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["cost 501 exceeds max_cost_minor 500"],
    })
  })

  it("allows a cost equal to max_cost_minor", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 500, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows a cost below max_cost_minor", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 499, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows an intent without cost when max_cost_minor is set", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, max_cost_minor: 500 },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows a cost when max_cost_minor is not set", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 999_999, currency: "USD" } },
      policy,
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("requires approval for a listed action type", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, require_approval_action_types: ["refund"] },
    )).toMatchObject({
      approved: false,
      decision: "approval_required",
      reasons: ["action_type refund requires human approval"],
    })
  })

  it("allows when the approval list names other action types", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, require_approval_action_types: ["delete"] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("requires approval for a resource matching an approval pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, require_approval_resource_patterns: ["orders/*"] },
    )).toMatchObject({
      approved: false,
      decision: "approval_required",
      reasons: ["resource orders/123 matches approval pattern orders/*"],
    })
  })

  it("allows a resource matching no approval pattern", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, require_approval_resource_patterns: ["users/*"] },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("requires approval for a cost above approval_cost_minor", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 101, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    )).toMatchObject({
      approved: false,
      decision: "approval_required",
      reasons: ["cost 101 meets approval_cost_minor 100"],
    })
  })

  it("allows a cost below approval_cost_minor", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 99, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows an intent without cost when approval_cost_minor is set", () => {
    expect(evaluateActionIntent(
      intent,
      { ...policy, approval_cost_minor: 100 },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows a cost when approval_cost_minor is not set", () => {
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 999_999, currency: "USD" } },
      policy,
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies rather than requiring approval when both rules match", () => {
    expect(evaluateActionIntent(
      intent,
      {
        ...policy,
        denied_action_types: ["refund"],
        require_approval_action_types: ["refund"],
      },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["action_type refund is denied"],
    })
  })

  it("collects every deny reason", () => {
    expect(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      {
        ...policy,
        agent_id: "agent_other",
        blocked_resource_patterns: ["orders/*"],
      },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: [
        "action_type delete is not in allowed_action_types",
        "agent_id agent_demo does not match policy agent agent_other",
        "resource orders/123 matches blocked pattern orders/*",
      ],
    })
  })
})

describe("evaluateActionIntent with a spending policy", () => {
  it("allows a cost within the single transaction limit", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 4_999, currency: "USD" } },
      spendingPolicy,
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("allows a cost equal to the single transaction limit", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 5_000, currency: "USD" } },
      spendingPolicy,
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies a cost above the single transaction limit", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 5_001, currency: "USD" } },
      spendingPolicy,
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["cost 5001 exceeds max_single_transaction_minor 5000"],
    })
  })

  it("allows a spending intent without cost", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(intent, spendingPolicy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies when the spending policy agent does not match", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...spendingPolicy, agent_id: "agent_other" },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["agent_id agent_demo does not match policy agent agent_other"],
    })
  })

  it("allows when the spending policy agent matches", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...spendingPolicy, agent_id: "agent_demo" },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies before the spending policy effective window", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2025-12-31T23:59:59.000Z"))
    expect(evaluateActionIntent(intent, spendingPolicy)).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("allows at the start of the spending policy effective window", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    expect(evaluateActionIntent(intent, spendingPolicy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies at the end of the spending policy effective window", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-31T00:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      {
        ...spendingPolicy,
        effective_window: {
          effective_from: "2026-01-01T00:00:00.000Z",
          expires_at: "2026-12-31T00:00:00.000Z",
        },
      },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })

  it("allows inside a bounded spending policy effective window", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      {
        ...spendingPolicy,
        effective_window: {
          effective_from: "2026-01-01T00:00:00.000Z",
          expires_at: "2026-12-31T00:00:00.000Z",
        },
      },
    )).toMatchObject({ approved: true, decision: "allow", reasons: [] })
  })

  it("denies a suspended spending policy inside its window", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
    expect(evaluateActionIntent(
      intent,
      { ...spendingPolicy, status: "suspended" as const },
    )).toMatchObject({
      approved: false,
      decision: "deny",
      reasons: ["policy is not active"],
    })
  })
})
