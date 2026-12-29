import { describe, expect, it } from "vitest"

import { createSlimActionPolicy, createSlimPolicy } from "./slim-policy.js"

describe("createSlimPolicy", () => {
  it("builds an active SpendingPolicy from USD limits", () => {
    const policy = createSlimPolicy({
      agentId: "agent_a",
      maxSingleTransactionMinor: 5_000,
      maxDailySpendMinor: 25_000,
      allowedMerchantIds: ["m1"],
      policyId: "11111111-1111-4111-8111-111111111111",
    })

    expect(policy.agent_id).toBe("agent_a")
    expect(policy.policy_id).toBe("11111111-1111-4111-8111-111111111111")
    expect(policy.limits.max_single_transaction_minor).toBe(5_000)
    expect(policy.destination_rules.require_merchant_allowlist).toBe(true)
    expect(policy.status).toBe("active")
  })
})

describe("createSlimActionPolicy", () => {
  it("carries the action types that require a cost", () => {
    const policy = createSlimActionPolicy({
      agentId: "agent_a",
      allowedActionTypes: ["refund"],
      requireCostActionTypes: ["refund"],
    })

    expect(policy.require_cost_action_types).toEqual(["refund"])
  })

  it("carries the cost window and metadata limits", () => {
    const metadataLimits = [{ action_types: ["discount"], key: "percent_off", max: 99, approval_at: 25 }]
    const policy = createSlimActionPolicy({
      agentId: "agent_a",
      allowedActionTypes: ["discount"],
      approvalCostMinor: 100,
      costWindowSeconds: 60,
      metadataLimits,
    })

    expect(policy.cost_window_seconds).toBe(60)
    expect(policy.metadata_limits).toEqual(metadataLimits)
  })
})
