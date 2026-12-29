/**
 * Local ActionPolicy templates for Shopify mutation firewalls.
 */

import { type ActionPolicy,createSlimActionPolicy } from "@limetry/sdk"

/**
 * Local policy template for Shopify mutation firewalls.
 *
 * Allows `shopify.refund`, `shopify.discount`, and `shopify.inventory`.
 * Refunds require approval above a cost threshold; default max refund is 10000 minor units.
 * Discounts need approval from 25 percent and are denied above 99 percent by default.
 * Limits are in `currency` (default `USD`); a refund in another currency is denied.
 *
 * @param input - Agent and organization ids plus optional refund / discount / currency / policy overrides.
 * @returns A slim ActionPolicy suitable for local or remote registration.
 */
export function createShopifyActionPolicy(input: {
  agentId: string
  organizationId?: string
  maxRefundMinor?: number
  approvalDiscountPercent?: number
  maxDiscountPercent?: number
  currency?: string
  policyId?: string
}): ActionPolicy {
  return createSlimActionPolicy({
    agentId: input.agentId,
    organizationId: input.organizationId,
    policyId: input.policyId,
    allowedActionTypes: [
      "shopify.refund",
      "shopify.discount",
      "shopify.inventory",
    ],
    maxCostMinor: input.maxRefundMinor ?? 10_000,
    currency: input.currency ?? "USD",
    requireApprovalActionTypes: ["shopify.refund"],
    approvalCostMinor: Math.min(5_000, input.maxRefundMinor ?? 10_000),
    requireCostActionTypes: ["shopify.refund"],
    metadataLimits: [{
      action_types: ["shopify.discount"],
      key: "percent_off",
      max: input.maxDiscountPercent ?? 99,
      approval_at: input.approvalDiscountPercent ?? 25,
    }],
    auditMode: "minimal",
  })
}
