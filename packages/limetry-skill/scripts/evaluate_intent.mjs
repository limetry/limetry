#!/usr/bin/env node
/**
 * Offline dry-run evaluator for ActionIntent / legacy spend intents.
 *
 * Loads policy and intent JSON from disk, applies the same structural and cost
 * rules agents use locally (without calling a Limetry HTTP server), and prints a
 * JSON decision. Prefer ActionPolicy + ActionIntent. SpendingPolicy paths exist
 * for archived demos only.
 *
 * @example
 * ```bash
 * node scripts/evaluate_intent.mjs --policy examples/policy.json --intent examples/intent.json
 * ```
 */

import fs from "fs"
import minimist from "minimist"
import path from "path"

import { isResourceAllowed, isResourceRestricted } from "./resource_match.mjs"

const args = minimist(process.argv.slice(2), {
  string: ["policy", "intent", "ledger"],
  alias: { p: "policy", i: "intent", l: "ledger", h: "help" },
  boolean: ["help"],
})

if (args.help || !args.policy || !args.intent) {
  console.log(`
Usage: node evaluate_intent.mjs --policy <policy_json> --intent <intent_json>

Dry-runs ActionIntent against ActionPolicy (preferred), or legacy spend intents
against SpendingPolicy.
`)
  process.exit(0)
}

/**
 * Reads and parses a JSON file, exiting the process on missing path or parse errors.
 *
 * @param {string} filePath - Relative or absolute path to a JSON document.
 * @param {string} label - Human-readable label used in error messages.
 * @returns {unknown} Parsed JSON value.
 */
function loadJson(filePath, label) {
  const resolved = path.resolve(filePath)
  if (!fs.existsSync(resolved)) {
    console.error(`Error: ${label} file not found at ${resolved}`)
    process.exit(1)
  }
  try {
    return JSON.parse(fs.readFileSync(resolved, "utf8"))
  } catch (err) {
    console.error(`Error: Failed to parse ${label} as JSON. ${err.message}`)
    process.exit(1)
  }
}

const policy = loadJson(args.policy, "Policy")
const intent = loadJson(args.intent, "Intent")
const violations = []
const approvals = []

/**
 * Applies the ActionPolicy cost rules, matching `@limetry/evaluate`.
 *
 * Malformed cost fields are violations. A missing cost is allowed unless the
 * action type is listed in `require_cost_action_types`.
 *
 * @returns {void}
 */
function checkCostRules() {
  const { max_cost_minor: max, approval_cost_minor: threshold, currency } = policy
  const { require_cost_action_types: requireCost = [] } = policy
  const before = violations.length
  for (const field of ["max_cost_minor", "approval_cost_minor"]) {
    const limit = policy[field]
    if (limit !== undefined && !(Number.isFinite(limit) && limit >= 0)) {
      violations.push(`Policy ${field} is not a finite non-negative number`)
    }
  }
  const window = policy.cost_window_seconds
  if (window !== undefined && !(Number.isSafeInteger(window) && window > 0 && window <= 2678400)) {
    violations.push("Policy cost_window_seconds is not a positive integer up to 2678400")
  } else if (window !== undefined && threshold === undefined) {
    violations.push("Policy cost_window_seconds needs approval_cost_minor")
  }
  if (currency !== undefined && typeof currency !== "string") {
    violations.push("Policy currency is not a string")
  }
  if (!Array.isArray(requireCost)
    || !requireCost.every((item) => typeof item === "string")) {
    violations.push("Policy require_cost_action_types is not an array of strings")
  }

  const cost = intent.cost ?? null
  if (cost !== null && !(Number.isSafeInteger(cost.amount_minor) && cost.amount_minor >= 0)) {
    violations.push("Cost amount_minor is not a non-negative safe integer")
  } else if (cost !== null && typeof cost.currency !== "string") {
    violations.push("Cost currency is not a string")
  }
  if (violations.length > before) {
    return
  }

  if (cost === null) {
    if (requireCost.includes(intent.action_type)) {
      approvals.push(`Action type '${intent.action_type}' requires a cost and the intent has none`)
    }
    return
  }
  if ((max !== undefined || threshold !== undefined) && currency !== undefined
    && cost.currency.toLowerCase() !== currency.toLowerCase()) {
    violations.push(`Cost currency '${cost.currency}' does not match policy currency '${currency}'`)
  }
  if (max !== undefined && cost.amount_minor > max) {
    violations.push(`Cost ${cost.amount_minor} exceeds max_cost_minor ${max}`)
  }
  if (threshold !== undefined && cost.amount_minor >= threshold) {
    approvals.push(`Cost ${cost.amount_minor} meets approval_cost_minor ${threshold}`)
  } else if (policy.cost_window_seconds !== undefined) {
    approvals.push("Policy sets cost_window_seconds and a dry-run cannot see the recent cost")
  }
}

/**
 * Applies the numeric limits on intent metadata, matching `@limetry/evaluate`.
 *
 * @returns {void}
 */
function checkMetadataLimits() {
  const isBound = (bound) => bound === undefined || (Number.isFinite(bound) && bound >= 0)
  const limits = policy.metadata_limits ?? []
  if (policy.metadata_limits === null || !Array.isArray(limits) || !limits.every((limit) =>
    Array.isArray(limit?.action_types)
    && limit.action_types.every((item) => typeof item === "string")
    && typeof limit.key === "string" && limit.key.length > 0
    && (limit.max !== undefined || limit.approval_at !== undefined)
    && isBound(limit.max) && isBound(limit.approval_at))) {
    violations.push("Policy metadata_limits is not an array of limits with action_types, key, and max or approval_at")
    return
  }
  for (const { action_types: types, key, max, approval_at: approvalAt } of limits) {
    if (!types.includes(intent.action_type)) {
      continue
    }
    const metadata = intent.metadata ?? {}
    const raw = Object.hasOwn(metadata, key) ? metadata[key] : undefined
    if (raw === undefined) {
      approvals.push(`Action type '${intent.action_type}' requires metadata '${key}' and the intent has none`)
    } else if (typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw)) {
      violations.push(`Metadata '${key}' is not a non-negative number`)
    } else if (max !== undefined && Number(raw) > max) {
      violations.push(`Metadata '${key}' ${raw} exceeds max ${max}`)
    } else if (approvalAt !== undefined && Number(raw) >= approvalAt) {
      approvals.push(`Metadata '${key}' ${raw} meets approval_at ${approvalAt}`)
    }
  }
}

const isActionPolicy = Array.isArray(policy.allowed_action_types)

if (policy.status !== "active") {
  violations.push(`Policy is currently inactive (status: '${policy.status}')`)
}

if (isActionPolicy) {
  const actionType = intent.action_type
  const resource = intent.resource
  if (!actionType || !resource) {
    console.error("Error: ActionIntent requires action_type and resource")
    process.exit(1)
  }

  const denied = policy.denied_action_types ?? []
  if (denied.includes(actionType)) {
    violations.push(`Action type '${actionType}' is denied`)
  } else if (!policy.allowed_action_types.includes(actionType)) {
    violations.push(`Action type '${actionType}' is not in allowed_action_types`)
  }

  const blocked = policy.blocked_resource_patterns ?? []
  for (const pattern of blocked) {
    if (isResourceRestricted(resource, pattern)) {
      violations.push(`Resource '${resource}' matches blocked pattern '${pattern}'`)
    }
  }

  const allowed = policy.allowed_resource_patterns
  if (Array.isArray(allowed) && allowed.length > 0) {
    if (!allowed.some((pattern) => isResourceAllowed(resource, pattern))) {
      violations.push(`Resource '${resource}' is not in allowed_resource_patterns`)
    }
  }

  checkCostRules()
  checkMetadataLimits()
} else {
  const ledger = args.ledger
    ? loadJson(args.ledger, "Ledger")
    : { last_nonce: 0, daily_spent: 0, transactions_today: 0 }
  const merchantId = intent.payee?.merchant_id ?? intent.merchant_id
  const amountMinor = intent.amount?.amount_minor ?? intent.amount_minor
  const currency = intent.amount?.currency ?? intent.currency
  const nonce = intent.nonce

  if (!merchantId || amountMinor === undefined || !currency) {
    console.error("Error: Spend intent missing merchant_id / amount_minor / currency")
    process.exit(1)
  }

  if (currency !== policy.limits?.currency) {
    violations.push(`Currency mismatch: intent '${currency}' vs policy '${policy.limits?.currency}'`)
  }
  if (amountMinor > policy.limits?.max_single_transaction_minor) {
    violations.push("Single transaction limit exceeded")
  }
  if (policy.destination_rules?.blocked_merchant_ids?.includes(merchantId)) {
    violations.push(`Payee '${merchantId}' is blocked`)
  }
  if (policy.replay?.require_monotonic_nonce && nonce !== undefined && nonce <= ledger.last_nonce) {
    violations.push("Replay protection: nonce must increase")
  }
  if (ledger.daily_spent + amountMinor > policy.limits?.max_daily_spend_minor) {
    violations.push("Daily spending limit exceeded")
  }
}

if (violations.length > 0 || approvals.length > 0) {
  const denied = violations.length > 0
  console.log(JSON.stringify({
    ok: false,
    decision: denied ? "deny" : "approval_required",
    reasons: denied ? violations : approvals,
    audit_mode: policy.audit_mode ?? "minimal",
    evaluated_at: new Date().toISOString(),
  }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify({
  ok: true,
  decision: "allow",
  reasons: [],
  audit_mode: policy.audit_mode ?? "minimal",
  evaluated_at: new Date().toISOString(),
  intent_id: intent.intent_id ?? "unknown",
}, null, 2))
process.exit(0)
