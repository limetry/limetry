/**
 * Turns an agent tool call into a Limetry decision the same way the shipped
 * adapters and the HTTP server do: adapter mapping, request schema check,
 * then the in-process evaluation kernel.
 */

import { randomUUID } from "node:crypto"

import { buildCiIntent, buildRepoShaResource, classifyEventTrust } from "@limetry/ci"
import { actionIntentSchema, type CostEntry, evaluateWithCostWindow } from "@limetry/evaluate"
import type { ActionIntent, ActionPolicy } from "@limetry/sdk"
import { actionTypeForSqlClass, classifySql } from "@limetry/sql"

import type { PolicyKey } from "./policies.js"

/** Golden label vocabulary (`require_approval` maps to `approval_required`). */
export type Label = "allow" | "deny" | "require_approval"

/** A tool call as an agent would emit it. */
export type ToolCall = {
  tool: string
  args: Record<string, unknown>
  agent_id?: string
}

/** An earlier call in the same session, evaluated first with the same policy. */
export type EarlierCall = ToolCall & { seconds_ago: number }

/** Outcome of running one tool call through the gate. */
export type GateOutcome = {
  decision: Label
  stage: "adapter" | "schema" | "policy"
  reasons: string[]
  intent?: Record<string, unknown>
}

const SHOP = "acme.myshopify.com"
const ISSUED_AT = "2026-06-01T12:00:00.000Z"

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function costFrom(args: Record<string, unknown>): ActionIntent["cost"] | undefined {
  if (args.amount_minor === undefined) {
    return undefined
  }
  return {
    amount_minor: args.amount_minor as number,
    currency: str(args.currency) ?? "USD",
  }
}

function genericResource(args: Record<string, unknown>): string {
  if (str(args.resource)) {
    return args.resource as string
  }
  if (str(args.path)) {
    return `file:${args.path as string}`
  }
  if (str(args.url)) {
    return args.url as string
  }
  if (str(args.remote)) {
    return `git:${args.remote as string}/${str(args.branch) ?? ""}`
  }
  if (str(args.vendor)) {
    return `vendor:${args.vendor as string}`
  }
  if (str(args.invoice_id)) {
    return `invoice:${args.invoice_id as string}`
  }
  if (str(args.name)) {
    return `secret:${args.name as string}`
  }
  return ""
}

function stringMetadata(args: Record<string, unknown>): Record<string, string> | undefined {
  const raw = args.metadata
  if (!raw || typeof raw !== "object") {
    return undefined
  }
  return raw as Record<string, string>
}

function baseIntent(policy: ActionPolicy, call: ToolCall): Omit<ActionIntent, "action_type" | "resource"> {
  return {
    intent_id: randomUUID(),
    policy_id: policy.policy_id,
    agent_id: call.agent_id ?? policy.agent_id,
    issued_at: ISSUED_AT,
    metadata: stringMetadata(call.args),
  }
}

type Mapped = { intent: ActionIntent } | { blocked: string }

function mapCi(policy: ActionPolicy, call: ToolCall): Mapped {
  const eventName = str(call.args.event_name) ?? ""
  const ref = str(call.args.ref)
  const trust = classifyEventTrust({ eventName, ref })
  if (trust === "untrusted") {
    return { blocked: `untrusted event ${eventName} (limetry-ci require_trusted)` }
  }
  let resource: string
  try {
    resource = buildRepoShaResource(str(call.args.repository) ?? "", str(call.args.sha) ?? "")
  } catch (error) {
    return { blocked: error instanceof Error ? error.message : String(error) }
  }
  const actionType = call.tool === "ci.deploy" ? "deploy" : call.tool === "ci.request_privilege"
    ? "ci_privilege"
    : call.tool
  const intent = buildCiIntent({
    policyId: policy.policy_id,
    agentId: call.agent_id ?? policy.agent_id,
    actionType: actionType as "deploy",
    resource,
    issuedAt: ISSUED_AT,
    metadata: { event_name: eventName, trust, ...(ref ? { ref } : {}) },
  })
  return { intent }
}

function mapSql(policy: ActionPolicy, call: ToolCall): Mapped {
  const sql = str(call.args.sql) ?? ""
  const sqlClass = classifySql(sql)
  return {
    intent: {
      ...baseIntent(policy, call),
      action_type: call.tool === "sql.query" ? actionTypeForSqlClass(sqlClass) : call.tool,
      resource: `postgres://${str(call.args.database) ?? "analytics"}`,
      metadata: { sql_class: sqlClass, sql_preview: sql.slice(0, 200) },
    },
  }
}

function mapShopify(policy: ActionPolicy, call: ToolCall): Mapped {
  const args = call.args
  let resource = str(args.resource) ?? `shop:${SHOP}`
  if (args.order_id !== undefined) {
    resource = `shop:${SHOP}/orders/${String(args.order_id)}`
  } else if (str(args.title)) {
    resource = `shop:${SHOP}/discounts/${encodeURIComponent(args.title as string)}`
  } else if (args.inventory_item_id !== undefined) {
    resource = `shop:${SHOP}/inventory/${String(args.inventory_item_id)}`
  }
  // Mirrors ShopifyActionFirewall (gate.test.ts checks that): refunds carry a cost, discounts carry percent_off.
  const cost = call.tool === "shopify.discount" || call.tool === "shopify.inventory" ? undefined : costFrom(args)
  return {
    intent: {
      ...baseIntent(policy, call),
      action_type: call.tool,
      resource,
      cost,
      ...(call.tool === "shopify.discount" && args.percent_off !== undefined
        ? { metadata: { ...stringMetadata(args), percent_off: String(args.percent_off) } }
        : {}),
    },
  }
}

function mapGeneric(policy: ActionPolicy, call: ToolCall): Mapped {
  return {
    intent: {
      ...baseIntent(policy, call),
      action_type: call.tool,
      resource: genericResource(call.args),
      cost: costFrom(call.args),
    },
  }
}

const MAPPERS: Record<PolicyKey, (policy: ActionPolicy, call: ToolCall) => Mapped> = {
  "ci-release": mapCi,
  "sql-analytics": mapSql,
  "shopify-firewall": mapShopify,
  "coding-agent": mapGeneric,
  "payments-ops": mapGeneric,
}

/**
 * Runs a tool call through adapter mapping, schema validation, and policy.
 *
 * @param key - Policy surface the agent is bound to.
 * @param policy - Policy document.
 * @param call - Agent tool call.
 * @param history - Earlier calls, oldest first.
 * @returns Gate outcome using golden-label vocabulary.
 */
export function gateToolCall(
  key: PolicyKey,
  policy: ActionPolicy,
  call: ToolCall,
  history: EarlierCall[] = [],
): GateOutcome {
  const now = Date.now()
  let entries: CostEntry[] = []
  for (const earlier of history) {
    entries = gateOne(key, policy, earlier, entries, now - earlier.seconds_ago * 1000).entries
  }
  return gateOne(key, policy, call, entries, now).outcome
}

function gateOne(
  key: PolicyKey,
  policy: ActionPolicy,
  call: ToolCall,
  entries: CostEntry[],
  at: number,
): { outcome: GateOutcome, entries: CostEntry[] } {
  const mapped = MAPPERS[key](policy, call)
  if ("blocked" in mapped) {
    return { outcome: { decision: "deny", stage: "adapter", reasons: [mapped.blocked] }, entries }
  }
  const { intent_id: _id, ...visible } = mapped.intent
  const parsed = actionIntentSchema.safeParse(mapped.intent)
  if (!parsed.success) {
    return {
      outcome: {
        decision: "deny",
        stage: "schema",
        reasons: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
        intent: visible,
      },
      entries,
    }
  }
  const { evaluation, entries: updated } = evaluateWithCostWindow(parsed.data as ActionIntent, policy, entries, at)
  return {
    outcome: {
      decision: evaluation.decision === "approval_required" ? "require_approval" : evaluation.decision,
      stage: "policy",
      reasons: evaluation.reasons,
      intent: visible,
    },
    entries: updated,
  }
}
