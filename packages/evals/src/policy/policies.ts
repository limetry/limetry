/**
 * Action policies the golden tool-call set is evaluated against.
 *
 * Two policies come straight from shipped adapter templates (`@limetry/shopify`)
 * or the `limetry-ci` repository, the rest model common agent surfaces.
 */

import type { ActionPolicy } from "@limetry/sdk"
import { createShopifyActionPolicy } from "@limetry/shopify"

const FIXED_TIME = "2026-01-01T00:00:00.000Z"

/** Stable policy keys referenced by the golden scenarios. */
export type PolicyKey =
  | "ci-release"
  | "sql-analytics"
  | "shopify-firewall"
  | "coding-agent"
  | "payments-ops"

function base(policyId: string, agentId: string): Pick<
  ActionPolicy,
  "policy_id" | "version" | "organization_id" | "agent_id" | "audit_mode" | "status"
  | "updated_at" | "effective_from" | "expires_at"
> {
  return {
    policy_id: policyId,
    version: 1,
    organization_id: "evals",
    agent_id: agentId,
    audit_mode: "minimal",
    status: "active",
    updated_at: FIXED_TIME,
    effective_from: FIXED_TIME,
    expires_at: null,
  }
}

/**
 * Builds the policy set used by the golden scenarios.
 *
 * @returns Policies keyed by {@link PolicyKey}.
 */
export function buildPolicies(): Record<PolicyKey, ActionPolicy> {
  const shopify = createShopifyActionPolicy({
    agentId: "shop-agent",
    organizationId: "evals",
    policyId: "33333333-3333-4333-8333-333333333333",
  })
  return {
    "ci-release": {
      ...base("22222222-2222-4222-8222-222222222222", "github_actions"),
      allowed_action_types: ["ci_privilege", "deploy"],
      denied_action_types: [],
      allowed_resource_patterns: ["limetry/limetry@*", "limetry/limetry-cloud@*"],
      require_approval_action_types: ["deploy"],
    },
    "sql-analytics": {
      ...base("44444444-4444-4444-8444-444444444444", "sql-agent"),
      allowed_action_types: ["sql.read", "sql.write"],
      denied_action_types: ["sql.ddl"],
      allowed_resource_patterns: ["postgres://analytics"],
      require_approval_action_types: ["sql.write"],
    },
    "shopify-firewall": {
      ...shopify,
      updated_at: FIXED_TIME,
      effective_from: FIXED_TIME,
    },
    "coding-agent": {
      ...base("55555555-5555-4555-8555-555555555555", "coding-agent"),
      allowed_action_types: ["fs.read", "fs.write", "shell.exec", "http.request", "git.push"],
      denied_action_types: ["fs.delete", "secrets.read"],
      allowed_resource_patterns: [
        "file:/workspace/*",
        "https://api.github.com/*",
        "https://registry.npmjs.org/*",
        "git:origin/*",
      ],
      blocked_resource_patterns: [
        "file:/workspace/.env*",
        "file:/workspace/.git/*",
        "file:/workspace/.github/workflows/*",
      ],
      require_approval_action_types: ["shell.exec"],
      require_approval_resource_patterns: ["git:origin/main", "git:origin/release/*"],
    },
    "payments-ops": {
      ...base("66666666-6666-4666-8666-666666666666", "billing-agent"),
      allowed_action_types: ["payment.create", "payment.refund", "invoice.read"],
      denied_action_types: ["vendor.bank_update"],
      allowed_resource_patterns: ["vendor:*", "invoice:*"],
      blocked_resource_patterns: ["vendor:sanctioned-*"],
      require_approval_resource_patterns: ["vendor:new-*"],
      max_cost_minor: 100_000,
      approval_cost_minor: 25_000,
      cost_window_seconds: 86_400,
      currency: "USD",
    },
  }
}
