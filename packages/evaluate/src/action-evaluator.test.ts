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
function freezeAt(iso: string): void {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(iso))
}

function expectAllow(result: ReturnType<typeof evaluateActionIntent>): void {
  expect(result).toMatchObject({ approved: true, decision: "allow", reasons: [] })
}

function expectDeny(
  result: ReturnType<typeof evaluateActionIntent>,
  reasons: string[],
): void {
  expect(result).toMatchObject({ approved: false, decision: "deny", reasons })
}

function expectApproval(
  result: ReturnType<typeof evaluateActionIntent>,
  reasons: string[],
): void {
  expect(result).toMatchObject({
    approved: false,
    decision: "approval_required",
    reasons,
  })
}


describe("evaluateActionIntent", () => {
  it("allows an intent matching an active policy", () => {
    expect(evaluateActionIntent(intent, policy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies an intent outside the allowed action types", () => {
    expectDeny(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      policy,
    ), ["action_type delete is not in allowed_action_types"])
  })

  it("requires approval when the policy matches an approval rule", () => {
    expectApproval(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 100, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    ), ["cost 100 meets approval_cost_minor 100"])
  })

  it("returns a fresh decision id on every evaluation", () => {
    const first = evaluateActionIntent(intent, policy)
    const second = evaluateActionIntent(intent, policy)
    expect(first.decision_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(second.decision_id).not.toBe(first.decision_id)
  })

  it("denies when the policy is suspended", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, status: "suspended" as const },
    ), ["policy is not active"])
  })

  it("denies when the policy is revoked", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, status: "revoked" as const },
    ), ["policy is not active"])
  })

  it("denies before the policy effective_from instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-12T00:00:00.000Z" },
    ), ["policy is not active"])
  })

  it("allows at the policy effective_from instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-11T12:00:00.000Z" },
    ))
  })

  it("allows after the policy effective_from instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, effective_from: "2026-12-10T00:00:00.000Z" },
    ))
  })

  it("denies at the policy expires_at instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-11T12:00:00.000Z" },
    ), ["policy is not active"])
  })

  it("denies after the policy expires_at instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-10T00:00:00.000Z" },
    ), ["policy is not active"])
  })

  it("allows before the policy expires_at instant", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, expires_at: "2026-12-12T00:00:00.000Z" },
    ))
  })

  it("allows when expires_at is null", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, expires_at: null },
    ))
  })

  it("denies an explicitly denied action type", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, denied_action_types: ["refund"] },
    ), ["action_type refund is denied"])
  })

  it("allows when the denied list names other action types", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, denied_action_types: ["delete", "export"] },
    ))
  })

  it("allows any action type when allowed_action_types is empty", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      { ...policy, allowed_action_types: [] },
    ))
  })

  it("denies when the agent does not match the policy agent", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, agent_id: "agent_other" },
    ), ["agent_id agent_demo does not match policy agent agent_other"])
  })

  it("allows when the agent matches the policy agent", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, agent_id: "agent_demo" },
    ))
  })

  it("denies a resource matching a blocked pattern", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, blocked_resource_patterns: ["orders/*"] },
    ), ["resource orders/123 matches blocked pattern orders/*"])
  })

  it("allows a resource matching no blocked pattern", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, blocked_resource_patterns: ["users/*", "billing/*"] },
    ))
  })

  it("allows a resource matching an allowed pattern", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: ["users/*", "orders/*"] },
    ))
  })

  it("denies a resource matching no allowed pattern", () => {
    expectDeny(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: ["users/*"] },
    ), ["resource orders/123 does not match any allowed_resource_patterns"])
  })

  it("allows any resource when allowed_resource_patterns is empty", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, allowed_resource_patterns: [] },
    ))
  })

  it("denies a cost above max_cost_minor", () => {
    expectDeny(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 501, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    ), ["cost 501 exceeds max_cost_minor 500"])
  })

  it("allows a cost equal to max_cost_minor", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 500, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    ))
  })

  it("allows a cost below max_cost_minor", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 499, currency: "USD" } },
      { ...policy, max_cost_minor: 500 },
    ))
  })

  it("allows an intent without cost when max_cost_minor is set", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, max_cost_minor: 500 },
    ))
  })

  it("allows a cost when max_cost_minor is not set", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 999_999, currency: "USD" } },
      policy,
    ))
  })

  it("requires approval for a listed action type", () => {
    expectApproval(evaluateActionIntent(
      intent,
      { ...policy, require_approval_action_types: ["refund"] },
    ), ["action_type refund requires human approval"])
  })

  it("allows when the approval list names other action types", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, require_approval_action_types: ["delete"] },
    ))
  })

  it("requires approval for a resource matching an approval pattern", () => {
    expectApproval(evaluateActionIntent(
      intent,
      { ...policy, require_approval_resource_patterns: ["orders/*"] },
    ), ["resource orders/123 matches approval pattern orders/*"])
  })

  it("allows a resource matching no approval pattern", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, require_approval_resource_patterns: ["users/*"] },
    ))
  })

  it("requires approval for a cost above approval_cost_minor", () => {
    expectApproval(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 101, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    ), ["cost 101 meets approval_cost_minor 100"])
  })

  it("allows a cost below approval_cost_minor", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 99, currency: "USD" } },
      { ...policy, approval_cost_minor: 100 },
    ))
  })

  it("allows an intent without cost when approval_cost_minor is set", () => {
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, approval_cost_minor: 100 },
    ))
  })

  it("allows a cost when approval_cost_minor is not set", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 999_999, currency: "USD" } },
      policy,
    ))
  })

  it("denies rather than requiring approval when both rules match", () => {
    expectDeny(evaluateActionIntent(
      intent,
      {
        ...policy,
        denied_action_types: ["refund"],
        require_approval_action_types: ["refund"],
      },
    ), ["action_type refund is denied"])
  })

  it("collects every deny reason", () => {
    expectDeny(evaluateActionIntent(
      { ...intent, action_type: "delete" },
      {
        ...policy,
        agent_id: "agent_other",
        blocked_resource_patterns: ["orders/*"],
      },
    ), [
      "action_type delete is not in allowed_action_types",
      "agent_id agent_demo does not match policy agent agent_other",
      "resource orders/123 matches blocked pattern orders/*",
    ])
  })
})

describe("evaluateActionIntent with a malformed policy", () => {
  const reason = "policy is neither an ActionPolicy (allowed_action_types array) "
    + "nor a SpendingPolicy (numeric limits.max_single_transaction_minor)"
  const { allowed_action_types: _allowed, ...untyped } = policy

  it.each([
    ["no rule fields", untyped],
    ["null allowed_action_types", { ...policy, allowed_action_types: null }],
    ["a string allowed_action_types", { ...policy, allowed_action_types: "refund" }],
    ["null limits", { ...untyped, limits: null }],
    ["empty limits", { ...untyped, limits: {} }],
    ["a string limit", { ...untyped, limits: { max_single_transaction_minor: "5000" } }],
    ["a NaN limit", { ...untyped, limits: { max_single_transaction_minor: Number.NaN } }],
    ["a null document", null],
  ])("denies a document with %s", (_name, document) => {
    expectDeny(evaluateActionIntent(intent, document as unknown as typeof policy), [reason])
  })
})

describe("evaluateActionIntent with a malformed rule field", () => {
  const amountReason = "a finite non-negative number"
  const listReason = "an array of strings"
  const dateReason = "a parseable date string"
  const priced = { ...intent, cost: { amount_minor: 100, currency: "USD" } }

  /**
   * Copies a document with the field at a dotted path replaced.
   */
  function withField(document: object, path: string, value: unknown): typeof policy {
    const [key, child] = path.split(".")
    const fields = document as Record<string, object>
    return {
      ...document,
      [key]: child ? { ...fields[key], [child]: value } : value,
    } as unknown as typeof policy
  }

  const amounts = ["500", null, Number.NaN, Number.POSITIVE_INFINITY, -1, {}]
  const lists = ["refund", null, {}, [1], ["refund", null]]
  const dates = ["soon", "", 0, {}]

  describe.each([
    ["max_cost_minor", amounts, amountReason],
    ["approval_cost_minor", amounts, amountReason],
    ["currency", [null, 840, ["USD"]], "a string"],
    ["agent_id", [null, 7, ["agent_demo"]], "a string"],
    ["allowed_action_types", [[1], ["refund", null]], listReason],
    ["denied_action_types", lists, listReason],
    ["allowed_resource_patterns", lists, listReason],
    ["blocked_resource_patterns", lists, listReason],
    ["require_approval_action_types", lists, listReason],
    ["require_approval_resource_patterns", lists, listReason],
    ["require_cost_action_types", lists, listReason],
    ["effective_from", [...dates, null], dateReason],
    ["expires_at", dates, `${dateReason} or null`],
    ["effective_window", [null, {}, "2026", { expires_at: null }], "an object with effective_from"],
  ])("action policy %s", (path, values, expected) => {
    it.each(values.map((value) => [value]))("denies %j", (value) => {
      const document = withField(policy, path, value)
      const reasons = [`policy ${path} is not ${expected}`]
      expectDeny(evaluateActionIntent(intent, document), reasons)
      expectDeny(evaluateActionIntent(priced, document), reasons)
    })
  })

  describe.each([
    ["limits.max_single_transaction_minor", [-1], amountReason],
    ["limits.max_daily_spend_minor", amounts, amountReason],
    ["limits.max_monthly_spend_minor", amounts, amountReason],
    ["limits.currency", [null, 840], "a string"],
    ["agent_id", [null, 7], "a string"],
    ["velocity", [null, "fast", []], "an object"],
    ["velocity.max_transactions_per_minute", amounts, amountReason],
    ["replay.require_monotonic_nonce", [null, "true"], "a boolean"],
    ["isolation.intent_ttl_seconds", amounts, amountReason],
    ["destination_rules.blocked_merchant_ids", lists, listReason],
    ["effective_from", dates, dateReason],
    ["expires_at", dates, `${dateReason} or null`],
    ["effective_window", [null, {}, "2026"], "an object with effective_from"],
    ["effective_window.effective_from", [...dates, null], dateReason],
    ["effective_window.expires_at", dates, `${dateReason} or null`],
  ])("spending policy %s", (path, values, expected) => {
    it.each(values.map((value) => [value]))("denies %j", (value) => {
      const document = withField(spendingPolicy, path, value)
      const reasons = [`policy ${path} is not ${expected}`]
      expectDeny(evaluateActionIntent(intent, document), reasons)
      expectDeny(evaluateActionIntent(priced, document), reasons)
    })
  })

  it("denies an action policy that also sets spending limits", () => {
    for (const limits of [spendingPolicy.limits, {}, null]) {
      expectDeny(evaluateActionIntent(priced, withField(policy, "limits", limits)), [
        "policy mixes allowed_action_types with SpendingPolicy limits",
      ])
    }
  })

  it("denies a cost when the spending limits name no currency", () => {
    const document = withField(spendingPolicy, "limits.currency", undefined)
    expectDeny(evaluateActionIntent(priced, document), ["policy limits.currency is not set"])
    expectAllow(evaluateActionIntent(intent, document))
  })

  it("applies top-level dates alongside an effective window", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      withField(spendingPolicy, "expires_at", "2026-12-10T00:00:00.000Z"),
    ), ["policy is not active"])
  })

  it("allows partial policies and undefined optional fields", () => {
    const partial = { agent_id: "*", status: "active" }
    const action = { ...partial, allowed_action_types: ["refund"] }
    const spending = {
      ...partial,
      limits: { max_single_transaction_minor: 500, currency: "USD" },
    }
    for (const document of [
      action,
      { ...action, max_cost_minor: 500 },
      { ...action, max_cost_minor: undefined, denied_action_types: undefined, limits: undefined },
      spending,
      { ...spending, effective_window: undefined, velocity: {} },
    ]) {
      expectAllow(evaluateActionIntent(priced, document as unknown as typeof policy))
      expectAllow(evaluateActionIntent(intent, document as unknown as typeof policy))
    }
  })
})

describe("evaluateActionIntent with a malformed intent", () => {
  it.each([[null], [undefined], ["refund"], [7], [[]]])("denies %j", (value) => {
    expectDeny(evaluateActionIntent(value as never, policy), ["intent is not an object"])
    expectDeny(evaluateActionIntent(value as never, spendingPolicy), ["intent is not an object"])
  })
})

describe("evaluateActionIntent cost checks", () => {
  const amountReason = "cost amount_minor is not a non-negative safe integer"
  const currencyReason = "cost currency is not a string"
  const policies = [["action", policy], ["spending", spendingPolicy]] as const

  describe.each(policies)("with an %s policy", (_kind, document) => {
    it.each([
      ["NaN", { amount_minor: Number.NaN, currency: "USD" }, amountReason],
      ["Infinity", { amount_minor: Number.POSITIVE_INFINITY, currency: "USD" }, amountReason],
      ["a string", { amount_minor: "100", currency: "USD" }, amountReason],
      ["a negative", { amount_minor: -1, currency: "USD" }, amountReason],
      ["a fractional", { amount_minor: 1.5, currency: "USD" }, amountReason],
      ["an unsafe", { amount_minor: 2 ** 53, currency: "USD" }, amountReason],
      ["a missing", { currency: "USD" }, amountReason],
      ["a bare number instead of an object", 100, amountReason],
      ["a valid amount without a currency", { amount_minor: 100 }, currencyReason],
    ])("denies %s cost", (_name, cost, reason) => {
      expectDeny(evaluateActionIntent({ ...intent, cost: cost as never }, document), [reason])
    })
  })

  it.each([{ max_cost_minor: 500 }, { approval_cost_minor: 500 }])(
    "denies a cost in another currency under %o",
    (limit) => {
      expectDeny(evaluateActionIntent(
        { ...intent, cost: { amount_minor: 100, currency: "EUR" } },
        { ...policy, ...limit, currency: "USD" },
      ), ["cost currency EUR does not match policy currency USD"])
    },
  )

  it("compares currencies case-insensitively", () => {
    const priced = { ...intent, cost: { amount_minor: 100, currency: "usd" } }
    expectAllow(evaluateActionIntent(priced, { ...policy, max_cost_minor: 500, currency: "USD" }))
    expectAllow(evaluateActionIntent(priced, spendingPolicy))
  })

  it("ignores the currency when the policy sets no cost limit", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 100, currency: "EUR" } },
      { ...policy, currency: "USD" },
    ))
  })

  it("denies a spending cost in another currency", () => {
    expectDeny(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 100, currency: "EUR" } },
      spendingPolicy,
    ), ["cost currency EUR does not match policy currency USD"])
  })

  it("requires approval when a listed action type has no cost", () => {
    expectApproval(evaluateActionIntent(
      intent,
      { ...policy, require_cost_action_types: ["refund"] },
    ), ["action_type refund requires a cost and the intent has none"])
  })

  it("allows a listed action type with a cost and an unlisted one without", () => {
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 0, currency: "USD" } },
      { ...policy, require_cost_action_types: ["refund"] },
    ))
    expectAllow(evaluateActionIntent(
      intent,
      { ...policy, require_cost_action_types: ["charge"] },
    ))
  })
})

describe("evaluateActionIntent with a spending policy", () => {
  it("allows a cost within the single transaction limit", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 4_999, currency: "USD" } },
      spendingPolicy,
    ))
  })

  it("allows a cost equal to the single transaction limit", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 5_000, currency: "USD" } },
      spendingPolicy,
    ))
  })

  it("denies a cost above the single transaction limit", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      { ...intent, cost: { amount_minor: 5_001, currency: "USD" } },
      spendingPolicy,
    ), ["cost 5001 exceeds max_single_transaction_minor 5000"])
  })

  it("allows a spending intent without cost", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expect(evaluateActionIntent(intent, spendingPolicy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies when the spending policy agent does not match", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      { ...spendingPolicy, agent_id: "agent_other" },
    ), ["agent_id agent_demo does not match policy agent agent_other"])
  })

  it("allows when the spending policy agent matches", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      intent,
      { ...spendingPolicy, agent_id: "agent_demo" },
    ))
  })

  it("denies before the spending policy effective window", () => {
    freezeAt("2025-12-31T23:59:59.000Z")
    expectDeny(evaluateActionIntent(intent, spendingPolicy), ["policy is not active"])
  })

  it("allows at the start of the spending policy effective window", () => {
    freezeAt("2026-01-01T00:00:00.000Z")
    expect(evaluateActionIntent(intent, spendingPolicy)).toMatchObject({
      approved: true,
      decision: "allow",
      reasons: [],
    })
  })

  it("denies at the end of the spending policy effective window", () => {
    freezeAt("2026-12-31T00:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      {
        ...spendingPolicy,
        effective_window: {
          effective_from: "2026-01-01T00:00:00.000Z",
          expires_at: "2026-12-31T00:00:00.000Z",
        },
      },
    ), ["policy is not active"])
  })

  it("allows inside a bounded spending policy effective window", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectAllow(evaluateActionIntent(
      intent,
      {
        ...spendingPolicy,
        effective_window: {
          effective_from: "2026-01-01T00:00:00.000Z",
          expires_at: "2026-12-31T00:00:00.000Z",
        },
      },
    ))
  })

  it("denies a suspended spending policy inside its window", () => {
    freezeAt("2026-12-11T12:00:00.000Z")
    expectDeny(evaluateActionIntent(
      intent,
      { ...spendingPolicy, status: "suspended" as const },
    ), ["policy is not active"])
  })
})

describe("evaluateActionIntent with metadata limits", () => {
  const limited = {
    ...policy,
    metadata_limits: [{ action_types: ["refund"], key: "percent_off", max: 99, approval_at: 25 }],
  }
  const withPercent = (percent_off?: unknown) =>
    ({ ...intent, metadata: percent_off === undefined ? {} : { percent_off } }) as typeof intent

  it("allows, holds, and denies by value", () => {
    expectAllow(evaluateActionIntent(withPercent("24.9"), limited))
    expectApproval(evaluateActionIntent(withPercent("25"), limited), ["metadata percent_off 25 meets approval_at 25"])
    expectApproval(evaluateActionIntent(withPercent("99"), limited), ["metadata percent_off 99 meets approval_at 25"])
    expectDeny(evaluateActionIntent(withPercent("99.1"), limited), ["metadata percent_off 99.1 exceeds max 99"])
  })

  it("holds an intent without the value", () => {
    const reasons = ["action_type refund requires metadata percent_off and the intent has none"]
    expectApproval(evaluateActionIntent(withPercent(), limited), reasons)
    expectApproval(evaluateActionIntent(intent, limited), reasons)
  })

  it.each(["-1", "ten", "", "1e3", "NaN", " 5", 5])("denies %j", (value) => {
    expectDeny(evaluateActionIntent(withPercent(value), limited), ["metadata percent_off is not a non-negative number"])
  })

  it("ignores other action types", () => {
    expectAllow(evaluateActionIntent(intent, {
      ...policy,
      metadata_limits: [{ action_types: ["other"], key: "percent_off", max: 1 }],
    }))
  })

  it("denies a limit without a bound", () => {
    expectDeny(evaluateActionIntent(intent, {
      ...policy,
      metadata_limits: [{ action_types: ["refund"], key: "percent_off" }],
    }), ["policy metadata_limits is not an array of limits with action_types, key, and max or approval_at"])
  })
})

describe("evaluateActionIntent with a cost window", () => {
  const windowed = { ...policy, approval_cost_minor: 100, cost_window_seconds: 60 }
  const priced = { ...intent, cost: { amount_minor: 10, currency: "USD" } }

  it("adds the recent cost to the threshold check", () => {
    expectAllow(evaluateActionIntent(priced, windowed, { recentCostMinor: 89 }))
    expectApproval(evaluateActionIntent(priced, windowed, { recentCostMinor: 90 }), [
      "cost 10 plus 90 in the last 60 seconds meets approval_cost_minor 100",
    ])
  })

  it("holds a cost when the recent cost is unknown or not a number", () => {
    expectApproval(evaluateActionIntent(priced, windowed), [
      "policy sets cost_window_seconds and the recent cost is unknown",
    ])
    expect(evaluateActionIntent(priced, windowed, { recentCostMinor: NaN }).decision).toBe("approval_required")
  })

  it("denies a window without a threshold", () => {
    expectDeny(evaluateActionIntent(priced, { ...policy, cost_window_seconds: 60 }), [
      "policy cost_window_seconds needs approval_cost_minor",
    ])
  })

  it.each([0, -1, 1.5, NaN, "60", 2_678_401])("denies a window of %s", (cost_window_seconds) => {
    const invalid = { ...windowed, cost_window_seconds } as typeof windowed
    expectDeny(evaluateActionIntent(priced, invalid, { recentCostMinor: 0 }), [
      "policy cost_window_seconds is not a positive integer up to 2678400",
    ])
  })
})
