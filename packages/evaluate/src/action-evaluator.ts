/**
 * In-process ActionPolicy / SpendingPolicy evaluation.
 */

import { randomUUID } from "node:crypto"

import type { ActionIntent, ActionPolicy, EffectiveWindow, SpendingPolicy } from "@limetry/sdk"

import { isResourceAllowed, isResourceRestricted } from "./resource-match.js"

export type ActionDecision = "allow" | "deny" | "approval_required"

export type ActionEvaluationResult = {
  approved: boolean
  decision: ActionDecision
  reasons: string[]
  decision_id: string
}

/**
 * Facts about earlier intents that the evaluator cannot see for itself.
 */
export type ActionEvaluationContext = {
  /**
   * Cost already allowed or held on the same resource within the policy's
   * `cost_window_seconds`, in minor units.
   */
  recentCostMinor?: number
}

/**
 * Longest `cost_window_seconds`: 31 days.
 */
export const MAX_COST_WINDOW_SECONDS = 31 * 24 * 60 * 60

type FieldCheck = {
  valid: (value: unknown) => boolean
  expected: string
}

const amount: FieldCheck = {
  valid: (value) => Number.isFinite(value) && (value as number) >= 0,
  expected: "a finite non-negative number",
}

const stringList: FieldCheck = {
  valid: (value) => Array.isArray(value) && value.every((item) => typeof item === "string"),
  expected: "an array of strings",
}

const text: FieldCheck = {
  valid: (value) => typeof value === "string",
  expected: "a string",
}

const flag: FieldCheck = {
  valid: (value) => typeof value === "boolean",
  expected: "a boolean",
}

const group: FieldCheck = {
  valid: isObject,
  expected: "an object",
}

const costWindow: FieldCheck = {
  valid: (value) => Number.isSafeInteger(value)
    && (value as number) > 0
    && (value as number) <= MAX_COST_WINDOW_SECONDS,
  expected: `a positive integer up to ${MAX_COST_WINDOW_SECONDS}`,
}

const metadataLimits: FieldCheck = {
  valid: (value) => Array.isArray(value) && value.every((limit) =>
    isObject(limit)
    && stringList.valid(limit.action_types)
    && text.valid(limit.key)
    && limit.key !== ""
    && (limit.max !== undefined || limit.approval_at !== undefined)
    && [limit.max, limit.approval_at].every((bound) => bound === undefined || amount.valid(bound))),
  expected: "an array of limits with action_types, key, and max or approval_at",
}

const date: FieldCheck = {
  valid: (value) => typeof value === "string" && !Number.isNaN(Date.parse(value)),
  expected: "a parseable date string",
}

const dateOrNull: FieldCheck = {
  valid: (value) => value === null || date.valid(value),
  expected: "a parseable date string or null",
}

/**
 * Rule fields both policy kinds share, by dotted path.
 */
const sharedFields: Record<string, FieldCheck> = {
  agent_id: text,
  effective_from: date,
  expires_at: dateOrNull,
  effective_window: {
    valid: (value) => isObject(value) && value.effective_from !== undefined,
    expected: "an object with effective_from",
  },
  "effective_window.effective_from": date,
  "effective_window.expires_at": dateOrNull,
}

/**
 * Rule fields of each policy kind, by dotted path.
 */
const ruleFields: Record<"action" | "spending", Record<string, FieldCheck>> = {
  action: {
    ...sharedFields,
    allowed_action_types: stringList,
    denied_action_types: stringList,
    allowed_resource_patterns: stringList,
    blocked_resource_patterns: stringList,
    max_cost_minor: amount,
    currency: text,
    require_approval_action_types: stringList,
    require_approval_resource_patterns: stringList,
    approval_cost_minor: amount,
    require_cost_action_types: stringList,
    cost_window_seconds: costWindow,
    metadata_limits: metadataLimits,
  },
  spending: {
    ...sharedFields,
    "limits.max_single_transaction_minor": amount,
    "limits.max_daily_spend_minor": amount,
    "limits.max_monthly_spend_minor": amount,
    "limits.currency": text,
    velocity: group,
    "velocity.max_transactions_per_minute": amount,
    "velocity.max_transactions_per_hour": amount,
    "velocity.max_transactions_per_day": amount,
    "velocity.max_aggregate_amount_per_hour_minor": amount,
    replay: group,
    "replay.nonce_window_seconds": amount,
    "replay.max_clock_skew_seconds": amount,
    "replay.require_monotonic_nonce": flag,
    isolation: group,
    "isolation.max_concurrent_pending_intents": amount,
    "isolation.max_pending_aggregate_minor": amount,
    "isolation.intent_ttl_seconds": amount,
    "isolation.enforce_unique_payee_per_intent_batch": flag,
    destination_rules: group,
    "destination_rules.allowed_merchant_ids": stringList,
    "destination_rules.allowed_mcc_codes": stringList,
    "destination_rules.blocked_merchant_ids": stringList,
    "destination_rules.require_merchant_allowlist": flag,
  },
}

/**
 * Narrows a value to a non-array object.
 *
 * @param value - Value to test.
 * @returns Whether the value is an object with readable fields.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Checks the rule fields a policy sets. Absent and `undefined` fields pass, so
 * partial policies stay valid.
 *
 * @param kind - Policy kind.
 * @param policy - Policy document, possibly malformed.
 * @returns One deny reason per malformed field.
 */
function invalidRuleReasons(kind: "action" | "spending", policy: unknown): string[] {
  const reasons: string[] = []
  for (const [path, check] of Object.entries(ruleFields[kind])) {
    const value = path.split(".").reduce<unknown>(
      (parent, key) => isObject(parent) ? parent[key] : undefined,
      policy,
    )
    if (value !== undefined && !check.valid(value)) {
      reasons.push(`policy ${path} is not ${check.expected}`)
    }
  }
  if (kind === "action" && (policy as { limits?: unknown }).limits !== undefined) {
    reasons.push("policy mixes allowed_action_types with SpendingPolicy limits")
  }
  const { cost_window_seconds, approval_cost_minor } = policy as Partial<ActionPolicy>
  if (kind === "action" && cost_window_seconds !== undefined && approval_cost_minor === undefined) {
    reasons.push("policy cost_window_seconds needs approval_cost_minor")
  }
  return reasons
}

/**
 * Names the rule set a policy document belongs to.
 *
 * @param policy - Policy document, possibly malformed.
 * @returns The policy kind, or `null` when the document is neither kind.
 */
function policyKind(policy: unknown): "action" | "spending" | null {
  if (typeof policy !== "object" || policy === null) {
    return null
  }
  if ("allowed_action_types" in policy) {
    return Array.isArray(policy.allowed_action_types) ? "action" : null
  }
  const { limits } = policy as { limits?: Partial<SpendingPolicy["limits"]> | null }
  return Number.isFinite(limits?.max_single_transaction_minor) ? "spending" : null
}

/**
 * Checks that an intent cost can be compared with policy limits.
 *
 * @param cost - Intent cost, possibly malformed.
 * @returns A deny reason, or `null` when the cost is absent or well formed.
 */
function invalidCostReason(cost: unknown): string | null {
  if (cost === undefined || cost === null) {
    return null
  }
  const { amount_minor, currency } = cost as { amount_minor?: unknown; currency?: unknown }
  if (!Number.isSafeInteger(amount_minor) || (amount_minor as number) < 0) {
    return "cost amount_minor is not a non-negative safe integer"
  }
  if (typeof currency !== "string") {
    return "cost currency is not a string"
  }
  return null
}

/**
 * Checks that an intent cost is in the currency the policy limits use.
 *
 * @param cost - Well-formed intent cost.
 * @param policyCurrency - Policy currency, when set.
 * @returns A deny reason, or `null` when the currencies match or none is set.
 */
function currencyMismatchReason(
  cost: NonNullable<ActionIntent["cost"]>,
  policyCurrency: string | null | undefined,
): string | null {
  if (policyCurrency === undefined || policyCurrency === null
    || cost.currency.toLowerCase() === String(policyCurrency).toLowerCase()) {
    return null
  }
  return `cost currency ${cost.currency} does not match policy currency ${policyCurrency}`
}

function isPolicyActive(policy: ActionPolicy | SpendingPolicy): boolean {
  if (policy.status !== "active") {
    return false
  }
  const now = Date.now()
  const dated = policy as Partial<EffectiveWindow> & { effective_window?: EffectiveWindow }
  return [dated, dated.effective_window ?? {}].every(({ effective_from, expires_at }: Partial<EffectiveWindow>) =>
    !(effective_from && now < Date.parse(effective_from))
    && !(expires_at && now >= Date.parse(expires_at)))
}

/**
 * Applies the numeric limits a policy sets on intent metadata.
 *
 * A missing value needs approval. A value that is not a plain non-negative
 * decimal number is denied.
 */
function evaluateMetadataLimits(
  intent: ActionIntent,
  policy: ActionPolicy,
  denyReasons: string[],
  approvalReasons: string[],
): void {
  for (const { action_types, key, max, approval_at } of policy.metadata_limits ?? []) {
    if (!action_types.includes(intent.action_type)) {
      continue
    }
    const metadata: Record<string, unknown> = intent.metadata ?? {}
    const raw = Object.hasOwn(metadata, key) ? metadata[key] : undefined
    if (raw === undefined) {
      approvalReasons.push(`action_type ${intent.action_type} requires metadata ${key} and the intent has none`)
    } else if (typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw)) {
      denyReasons.push(`metadata ${key} is not a non-negative number`)
    } else if (max !== undefined && Number(raw) > max) {
      denyReasons.push(`metadata ${key} ${raw} exceeds max ${max}`)
    } else if (approval_at !== undefined && Number(raw) >= approval_at) {
      approvalReasons.push(`metadata ${key} ${raw} meets approval_at ${approval_at}`)
    }
  }
}

/**
 * Applies the approval threshold to an intent cost, plus the recent cost when
 * the policy sets a window. Without the recent cost, a window needs approval.
 */
function evaluateApprovalCost(
  intent: ActionIntent,
  policy: ActionPolicy,
  context: ActionEvaluationContext,
  approvalReasons: string[],
): void {
  const threshold = policy.approval_cost_minor
  if (!intent.cost || threshold === undefined) {
    return
  }
  const cost = intent.cost.amount_minor
  if (cost >= threshold) {
    approvalReasons.push(`cost ${cost} meets approval_cost_minor ${threshold}`)
    return
  }
  if (policy.cost_window_seconds === undefined) {
    return
  }
  const recent = context.recentCostMinor
  if (recent === undefined) {
    approvalReasons.push("policy sets cost_window_seconds and the recent cost is unknown")
  } else if (!(cost + recent < threshold)) {
    approvalReasons.push(
      `cost ${cost} plus ${recent} in the last ${policy.cost_window_seconds} seconds meets `
      + `approval_cost_minor ${threshold}`,
    )
  }
}

function evaluateActionPolicy(
  intent: ActionIntent,
  policy: ActionPolicy,
  context: ActionEvaluationContext,
  denyReasons: string[],
  approvalReasons: string[],
): void {
  if ((policy.denied_action_types ?? []).includes(intent.action_type)) {
    denyReasons.push(`action_type ${intent.action_type} is denied`)
  }
  if (policy.allowed_action_types.length > 0
    && !policy.allowed_action_types.includes(intent.action_type)) {
    denyReasons.push(`action_type ${intent.action_type} is not in allowed_action_types`)
  }
  if (policy.agent_id !== "*" && intent.agent_id !== policy.agent_id) {
    denyReasons.push(`agent_id ${intent.agent_id} does not match policy agent ${policy.agent_id}`)
  }
  for (const pattern of policy.blocked_resource_patterns ?? []) {
    if (isResourceRestricted(intent.resource, pattern)) {
      denyReasons.push(`resource ${intent.resource} matches blocked pattern ${pattern}`)
    }
  }
  const allowedPatterns = policy.allowed_resource_patterns ?? []
  if (allowedPatterns.length > 0
    && !allowedPatterns.some((pattern) => isResourceAllowed(intent.resource, pattern))) {
    denyReasons.push(`resource ${intent.resource} does not match any allowed_resource_patterns`)
  }
  if (!intent.cost && (policy.require_cost_action_types ?? []).includes(intent.action_type)) {
    approvalReasons.push(`action_type ${intent.action_type} requires a cost and the intent has none`)
  }
  if (intent.cost
    && (policy.max_cost_minor !== undefined || policy.approval_cost_minor !== undefined)) {
    const mismatch = currencyMismatchReason(intent.cost, policy.currency)
    if (mismatch) {
      denyReasons.push(mismatch)
    }
  }
  if (intent.cost && policy.max_cost_minor !== undefined
    && intent.cost.amount_minor > policy.max_cost_minor) {
    denyReasons.push(`cost ${intent.cost.amount_minor} exceeds max_cost_minor ${policy.max_cost_minor}`)
  }
  if ((policy.require_approval_action_types ?? []).includes(intent.action_type)) {
    approvalReasons.push(`action_type ${intent.action_type} requires human approval`)
  }
  for (const pattern of policy.require_approval_resource_patterns ?? []) {
    if (isResourceRestricted(intent.resource, pattern)) {
      approvalReasons.push(`resource ${intent.resource} matches approval pattern ${pattern}`)
    }
  }
  evaluateApprovalCost(intent, policy, context, approvalReasons)
  evaluateMetadataLimits(intent, policy, denyReasons, approvalReasons)
}

function evaluateSpendingPolicy(
  intent: ActionIntent,
  policy: SpendingPolicy,
  denyReasons: string[],
): void {
  if (policy.agent_id !== "*" && intent.agent_id !== policy.agent_id) {
    denyReasons.push(`agent_id ${intent.agent_id} does not match policy agent ${policy.agent_id}`)
  }
  if (intent.cost) {
    const mismatch = policy.limits.currency === undefined
      ? "policy limits.currency is not set"
      : currencyMismatchReason(intent.cost, policy.limits.currency)
    if (mismatch) {
      denyReasons.push(mismatch)
    }
  }
  if (intent.cost && intent.cost.amount_minor > policy.limits.max_single_transaction_minor) {
    denyReasons.push(
      `cost ${intent.cost.amount_minor} exceeds max_single_transaction_minor ${policy.limits.max_single_transaction_minor}`,
    )
  }
}

/**
 * Evaluates an intent against an action or spending policy.
 *
 * Fails closed: an intent that is not an object, a document that is neither
 * policy kind or sets a malformed rule field, or an intent cost that cannot be
 * compared with the policy limits, is denied.
 *
 * @param intent - Intent to evaluate.
 * @param policy - Policy document.
 * @param context - Facts about earlier intents. A policy with
 *   `cost_window_seconds` needs `recentCostMinor`; `evaluateWithCostWindow`
 *   supplies it.
 * @returns Evaluation result with a fresh decision id.
 */
export function evaluateActionIntent(
  intent: ActionIntent,
  policy: ActionPolicy | SpendingPolicy,
  context: ActionEvaluationContext = {},
): ActionEvaluationResult {
  const denyReasons: string[] = []
  const approvalReasons: string[] = []
  const decision_id = randomUUID()

  if (!isObject(intent)) {
    return { approved: false, decision: "deny", reasons: ["intent is not an object"], decision_id }
  }
  const kind = policyKind(policy)
  const ruleReasons = kind === null ? [] : invalidRuleReasons(kind, policy)
  const costReason = invalidCostReason(intent.cost)
  if (kind === null) {
    denyReasons.push(
      "policy is neither an ActionPolicy (allowed_action_types array) "
      + "nor a SpendingPolicy (numeric limits.max_single_transaction_minor)",
    )
  } else if (ruleReasons.length > 0) {
    denyReasons.push(...ruleReasons)
  } else if (!isPolicyActive(policy)) {
    denyReasons.push("policy is not active")
  }
  if (costReason) {
    denyReasons.push(costReason)
  }
  const checkedIntent = costReason ? { ...intent, cost: undefined } : intent
  if (ruleReasons.length === 0 && kind === "action") {
    evaluateActionPolicy(checkedIntent, policy as ActionPolicy, context, denyReasons, approvalReasons)
  } else if (ruleReasons.length === 0 && kind === "spending") {
    evaluateSpendingPolicy(checkedIntent, policy as SpendingPolicy, denyReasons)
  }
  if (denyReasons.length > 0) {
    return { approved: false, decision: "deny", reasons: denyReasons, decision_id }
  }
  if (approvalReasons.length > 0) {
    return { approved: false, decision: "approval_required", reasons: approvalReasons, decision_id }
  }
  return { approved: true, decision: "allow", reasons: [], decision_id }
}
