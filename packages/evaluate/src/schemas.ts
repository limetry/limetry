/**
 * Shared Zod schemas for action governance request bodies.
 */

import type { ActionIntent, ActionPolicy } from "@limetry/sdk"
import { z } from "zod"

import { MAX_COST_WINDOW_SECONDS } from "./action-evaluator.js"

export type { ActionIntent, ActionPolicy }

export const actionIntentSchema = z.object({
  intent_id: z.string().uuid(),
  policy_id: z.string().uuid(),
  agent_id: z.string().min(1),
  action_type: z.string().min(1),
  resource: z.string().min(1),
  cost: z.object({
    amount_minor: z.number().int().nonnegative(),
    currency: z.string().min(3),
  }).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
  issued_at: z.string().datetime(),
  nonce: z.union([z.string().min(1), z.number()]).optional(),
})

export const actionPolicySchema = z.object({
  policy_id: z.string().uuid(),
  version: z.number().int().positive(),
  organization_id: z.string().min(1),
  agent_id: z.string().min(1),
  allowed_action_types: z.array(z.string()),
  denied_action_types: z.array(z.string()).optional(),
  allowed_resource_patterns: z.array(z.string()).optional(),
  blocked_resource_patterns: z.array(z.string()).optional(),
  max_cost_minor: z.number().int().positive().optional(),
  currency: z.string().min(3).optional(),
  require_approval_action_types: z.array(z.string()).optional(),
  require_approval_resource_patterns: z.array(z.string()).optional(),
  approval_cost_minor: z.number().int().nonnegative().optional(),
  require_cost_action_types: z.array(z.string()).optional(),
  cost_window_seconds: z.number().int().positive().max(MAX_COST_WINDOW_SECONDS).optional(),
  metadata_limits: z.array(z.object({
    action_types: z.array(z.string()),
    key: z.string().min(1),
    max: z.number().nonnegative().optional(),
    approval_at: z.number().nonnegative().optional(),
  })).optional(),
  audit_mode: z.enum(["minimal", "forensics"]).optional(),
  status: z.enum(["active", "suspended", "revoked"]).default("active"),
  updated_at: z.string().datetime(),
  effective_from: z.string().datetime().optional(),
  expires_at: z.string().datetime().nullable().optional(),
})

export const evaluateActionBodySchema = z.object({
  tenant_id: z.string().min(1).optional(),
  policy_id: z.string().uuid(),
  intent: actionIntentSchema,
})

export const recordActionBodySchema = z.object({
  tenant_id: z.string().min(1).optional(),
  intent: actionIntentSchema,
  decision_id: z.string().uuid().optional(),
  outcome: z.enum(["executed", "skipped", "blocked"]),
  details: z.record(z.string(), z.unknown()).optional(),
})

export const upsertActionPolicyBodySchema = z.object({
  tenant_id: z.string().min(1).optional(),
  policy: actionPolicySchema,
})

export function isActionIntent(value: unknown): value is ActionIntent {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return typeof candidate.action_type === "string" && typeof candidate.resource === "string"
}

export function isActionPolicy(
  policy: ActionPolicy | Record<string, unknown>,
): policy is ActionPolicy {
  return Array.isArray(policy.allowed_action_types)
}
