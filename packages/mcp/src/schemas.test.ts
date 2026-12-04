/**
 * Schema smoke for ActionIntent MCP inputs.
 */

import { describe, expect, it } from "vitest"

import { actionIntentSchema } from "./schemas.js"

describe("actionIntentSchema", () => {
  it("accepts a minimal intent and optional cost", () => {
    const parsed = actionIntentSchema.parse({
      policy_id: "11111111-1111-4111-8111-111111111111",
      agent_id: "agent",
      action_type: "http_post",
      resource: "https://example.com",
      cost: { amount_minor: 10, currency: "USD" },
      metadata: { k: "v" },
    })
    expect(parsed.agent_id).toBe("agent")
    expect(parsed.cost?.currency).toBe("USD")
  })

  it("rejects missing required fields", () => {
    expect(() => actionIntentSchema.parse({ agent_id: "a" })).toThrow()
  })
})
