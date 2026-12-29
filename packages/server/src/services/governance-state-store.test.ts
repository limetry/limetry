import { describe, expect, it } from "vitest"

import { InMemoryGovernanceStateStore } from "./governance-state-store.js"

describe("InMemoryGovernanceStateStore", () => {
  it("keeps tenants apart when their ids contain the same colons", async () => {
    const store = new InMemoryGovernanceStateStore()
    const first = { tenantId: "a:b", agentId: "c", policyId: "p" }
    const second = { tenantId: "a", agentId: "b:c", policyId: "p" }
    const empty = await store.getState(second)
    await store.saveState(first, { ...empty, velocity_ledger: { ...empty.velocity_ledger, action_costs: [1] } })
    expect((await store.getState(first)).velocity_ledger.action_costs).toEqual([1])
    expect(await store.getState(second)).toEqual(empty)
  })
})
