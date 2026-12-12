import { describe, expect, it } from "vitest"

import {
  actionIntentSchema,
  actionPolicySchema,
  evaluateActionBodySchema,
  isActionIntent,
  isActionPolicy,
  recordActionBodySchema,
  upsertActionPolicyBodySchema,
} from "./schemas.js"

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
  updated_at: "2026-12-11T12:00:00.000Z",
}

describe("actionIntentSchema", () => {
  it("parses a minimal valid intent", () => {
    expect(actionIntentSchema.parse(intent)).toMatchObject(intent)
  })

  it("parses an intent with cost, metadata, and a numeric nonce", () => {
    const parsed = actionIntentSchema.parse({
      ...intent,
      cost: { amount_minor: 0, currency: "USD" },
      metadata: { source: "checkout" },
      nonce: 42,
    })
    expect(parsed.cost).toEqual({ amount_minor: 0, currency: "USD" })
    expect(parsed.metadata).toEqual({ source: "checkout" })
    expect(parsed.nonce).toBe(42)
  })

  it("parses an intent with a string nonce", () => {
    expect(actionIntentSchema.parse({ ...intent, nonce: "n-1" }).nonce).toBe("n-1")
  })

  it("rejects a non-uuid intent id", () => {
    expect(actionIntentSchema.safeParse({ ...intent, intent_id: "not-a-uuid" }).success)
      .toBe(false)
  })

  it("rejects a non-uuid policy id", () => {
    expect(actionIntentSchema.safeParse({ ...intent, policy_id: "policy-1" }).success)
      .toBe(false)
  })

  it("rejects empty agent, action type, and resource strings", () => {
    expect(actionIntentSchema.safeParse({ ...intent, agent_id: "" }).success).toBe(false)
    expect(actionIntentSchema.safeParse({ ...intent, action_type: "" }).success)
      .toBe(false)
    expect(actionIntentSchema.safeParse({ ...intent, resource: "" }).success).toBe(false)
  })

  it("rejects a negative or fractional cost amount", () => {
    const negative = { ...intent, cost: { amount_minor: -1, currency: "USD" } }
    const fractional = { ...intent, cost: { amount_minor: 1.5, currency: "USD" } }
    expect(actionIntentSchema.safeParse(negative).success).toBe(false)
    expect(actionIntentSchema.safeParse(fractional).success).toBe(false)
  })

  it("rejects a currency shorter than three characters", () => {
    const short = { ...intent, cost: { amount_minor: 100, currency: "US" } }
    expect(actionIntentSchema.safeParse(short).success).toBe(false)
  })

  it("rejects non-string metadata values", () => {
    expect(actionIntentSchema.safeParse({ ...intent, metadata: { count: 3 } }).success)
      .toBe(false)
  })

  it("rejects a non-datetime issued_at", () => {
    expect(actionIntentSchema.safeParse({ ...intent, issued_at: "yesterday" }).success)
      .toBe(false)
  })

  it("rejects an empty string nonce", () => {
    expect(actionIntentSchema.safeParse({ ...intent, nonce: "" }).success).toBe(false)
  })

  it("rejects an intent missing required fields", () => {
    const { resource: _resource, ...withoutResource } = intent
    expect(actionIntentSchema.safeParse(withoutResource).success).toBe(false)
  })
})

describe("actionPolicySchema", () => {
  it("parses a minimal valid policy and defaults status to active", () => {
    const parsed = actionPolicySchema.parse(policy)
    expect(parsed).toMatchObject(policy)
    expect(parsed.status).toBe("active")
  })

  it("parses every optional policy field", () => {
    const parsed = actionPolicySchema.parse({
      ...policy,
      denied_action_types: ["delete"],
      allowed_resource_patterns: ["orders/*"],
      blocked_resource_patterns: ["users/*"],
      max_cost_minor: 500,
      currency: "USD",
      require_approval_action_types: ["refund"],
      require_approval_resource_patterns: ["billing/*"],
      approval_cost_minor: 0,
      audit_mode: "forensics",
      status: "suspended",
      effective_from: "2026-01-01T00:00:00.000Z",
      expires_at: null,
    })
    expect(parsed.audit_mode).toBe("forensics")
    expect(parsed.status).toBe("suspended")
    expect(parsed.approval_cost_minor).toBe(0)
    expect(parsed.expires_at).toBeNull()
  })

  it("parses minimal audit mode and revoked status", () => {
    const parsed = actionPolicySchema.parse({
      ...policy,
      audit_mode: "minimal",
      status: "revoked",
      expires_at: "2027-01-01T00:00:00.000Z",
    })
    expect(parsed.audit_mode).toBe("minimal")
    expect(parsed.status).toBe("revoked")
  })

  it("parses an explicit active status", () => {
    expect(actionPolicySchema.parse({ ...policy, status: "active" }).status)
      .toBe("active")
  })

  it("rejects an unknown status and audit mode", () => {
    expect(actionPolicySchema.safeParse({ ...policy, status: "paused" }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, audit_mode: "verbose" }).success)
      .toBe(false)
  })

  it("rejects a non-positive or fractional version", () => {
    expect(actionPolicySchema.safeParse({ ...policy, version: 0 }).success).toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, version: -1 }).success).toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, version: 1.5 }).success).toBe(false)
  })

  it("rejects empty organization and agent strings", () => {
    expect(actionPolicySchema.safeParse({ ...policy, organization_id: "" }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, agent_id: "" }).success).toBe(false)
  })

  it("rejects a zero or negative max_cost_minor", () => {
    expect(actionPolicySchema.safeParse({ ...policy, max_cost_minor: 0 }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, max_cost_minor: -5 }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, max_cost_minor: 2.5 }).success)
      .toBe(false)
  })

  it("rejects a negative approval_cost_minor", () => {
    expect(actionPolicySchema.safeParse({ ...policy, approval_cost_minor: -1 }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, approval_cost_minor: 2.5 }).success)
      .toBe(false)
  })

  it("rejects a short currency and non-datetime window fields", () => {
    expect(actionPolicySchema.safeParse({ ...policy, currency: "US" }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, effective_from: "soon" }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, expires_at: "later" }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, updated_at: "today" }).success)
      .toBe(false)
  })

  it("rejects non-string entries in the pattern and action lists", () => {
    expect(actionPolicySchema.safeParse({ ...policy, allowed_action_types: [1] }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse({ ...policy, denied_action_types: [1] }).success)
      .toBe(false)
    expect(actionPolicySchema.safeParse(
      { ...policy, allowed_resource_patterns: [1] },
    ).success).toBe(false)
    expect(actionPolicySchema.safeParse(
      { ...policy, blocked_resource_patterns: [1] },
    ).success).toBe(false)
    expect(actionPolicySchema.safeParse(
      { ...policy, require_approval_action_types: [1] },
    ).success).toBe(false)
    expect(actionPolicySchema.safeParse(
      { ...policy, require_approval_resource_patterns: [1] },
    ).success).toBe(false)
  })
})

describe("request body schemas", () => {
  it("parses an evaluate body with and without a tenant", () => {
    expect(evaluateActionBodySchema.parse({ policy_id: intent.policy_id, intent }))
      .toMatchObject({ policy_id: intent.policy_id })
    expect(evaluateActionBodySchema.parse({
      tenant_id: "tenant-1",
      policy_id: intent.policy_id,
      intent,
    }).tenant_id).toBe("tenant-1")
  })

  it("rejects an evaluate body with a bad policy id or tenant", () => {
    expect(evaluateActionBodySchema.safeParse({ policy_id: "p-1", intent }).success)
      .toBe(false)
    expect(evaluateActionBodySchema.safeParse({
      tenant_id: "",
      policy_id: intent.policy_id,
      intent,
    }).success).toBe(false)
    expect(evaluateActionBodySchema.safeParse({
      policy_id: intent.policy_id,
      intent: { ...intent, resource: "" },
    }).success).toBe(false)
  })

  it("parses a record body for every outcome", () => {
    for (const outcome of ["executed", "skipped", "blocked"] as const) {
      expect(recordActionBodySchema.parse({ intent, outcome }).outcome).toBe(outcome)
    }
    const parsed = recordActionBodySchema.parse({
      tenant_id: "tenant-1",
      intent,
      decision_id: "33333333-3333-4333-8333-333333333333",
      outcome: "executed",
      details: { latency_ms: 12 },
    })
    expect(parsed.details).toEqual({ latency_ms: 12 })
  })

  it("rejects a record body with an unknown outcome or bad decision id", () => {
    expect(recordActionBodySchema.safeParse({ intent, outcome: "retried" }).success)
      .toBe(false)
    expect(recordActionBodySchema.safeParse({
      intent,
      decision_id: "d-1",
      outcome: "executed",
    }).success).toBe(false)
    expect(recordActionBodySchema.safeParse({
      tenant_id: "",
      intent,
      outcome: "executed",
    }).success).toBe(false)
  })

  it("parses an upsert policy body with and without a tenant", () => {
    expect(upsertActionPolicyBodySchema.parse({ policy }).policy)
      .toMatchObject({ policy_id: policy.policy_id, status: "active" })
    expect(upsertActionPolicyBodySchema.parse({ tenant_id: "t-1", policy }).tenant_id)
      .toBe("t-1")
  })

  it("rejects an upsert body with an invalid policy or tenant", () => {
    expect(upsertActionPolicyBodySchema.safeParse({
      policy: { ...policy, version: 0 },
    }).success).toBe(false)
    expect(upsertActionPolicyBodySchema.safeParse({ tenant_id: "", policy }).success)
      .toBe(false)
  })
})

describe("isActionIntent", () => {
  it("accepts an object with string action_type and resource", () => {
    expect(isActionIntent(intent)).toBe(true)
    expect(isActionIntent({ action_type: "refund", resource: "orders/123" })).toBe(true)
  })

  it("rejects null and non-object values", () => {
    expect(isActionIntent(null)).toBe(false)
    expect(isActionIntent("refund")).toBe(false)
    expect(isActionIntent(42)).toBe(false)
    expect(isActionIntent(undefined)).toBe(false)
  })

  it("rejects objects missing string action_type or resource", () => {
    expect(isActionIntent({ resource: "orders/123" })).toBe(false)
    expect(isActionIntent({ action_type: "refund" })).toBe(false)
    expect(isActionIntent({ action_type: 1, resource: "orders/123" })).toBe(false)
    expect(isActionIntent({ action_type: "refund", resource: 2 })).toBe(false)
    expect(isActionIntent({})).toBe(false)
  })
})

describe("isActionPolicy", () => {
  it("accepts a policy carrying allowed_action_types", () => {
    expect(isActionPolicy(policy)).toBe(true)
    expect(isActionPolicy({ allowed_action_types: [] })).toBe(true)
  })

  it("rejects a policy without allowed_action_types", () => {
    expect(isActionPolicy({ policy_id: intent.policy_id })).toBe(false)
    expect(isActionPolicy({})).toBe(false)
  })
})
