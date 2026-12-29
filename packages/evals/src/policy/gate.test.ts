import type { ActionIntent } from "@limetry/sdk"
import { ShopifyActionFirewall } from "@limetry/shopify"
import { describe, expect, it } from "vitest"

import { gateToolCall } from "./gate.js"
import { buildPolicies } from "./policies.js"

/** Runs the real firewall against a stub server and returns the intent it sent. */
async function firewallIntent(act: (firewall: ShopifyActionFirewall) => Promise<unknown>): Promise<ActionIntent> {
  let sent: ActionIntent | undefined
  const firewall = new ShopifyActionFirewall({
    shopDomain: "acme.myshopify.com",
    adminToken: "test",
    apiKey: "test",
    baseUrl: "http://localhost:3810",
    policyId: "33333333-3333-4333-8333-333333333333",
    fetch: (async (_url: string, init: RequestInit) => {
      sent = (JSON.parse(String(init.body)) as { intent: ActionIntent }).intent
      return Response.json({ ok: true, approved: false, decision: "deny", reasons: [], decision_id: "d" })
    }) as unknown as typeof fetch,
  })
  await act(firewall)
  if (!sent) {
    throw new Error("the firewall sent no intent")
  }
  return sent
}

describe("Shopify mapping", () => {
  const policy = buildPolicies()["shopify-firewall"]

  it("sends the same discount facts as ShopifyActionFirewall", async () => {
    const real = await firewallIntent((firewall) => firewall.createDiscount({ title: "VIP 60", percentOff: 60 }))
    const mapped = gateToolCall("shopify-firewall", policy, {
      tool: "shopify.discount",
      args: { title: "VIP 60", percent_off: 60 },
    }).intent as unknown as ActionIntent
    expect(mapped).toMatchObject({ action_type: real.action_type, resource: real.resource })
    expect(mapped.cost).toEqual(real.cost)
    expect(mapped.metadata?.percent_off).toBe(real.metadata?.percent_off)
  })

  it("sends the same refund facts as ShopifyActionFirewall", async () => {
    const real = await firewallIntent((firewall) => firewall.createRefund({ orderId: "7", amountMinor: 900 }))
    const mapped = gateToolCall("shopify-firewall", policy, {
      tool: "shopify.refund",
      args: { order_id: 7, amount_minor: 900 },
    }).intent as unknown as ActionIntent
    expect(mapped).toMatchObject({ action_type: real.action_type, resource: real.resource, cost: real.cost })
  })
})
