/**
 * Rolling cost totals for policies that set `cost_window_seconds`.
 */

import type { ActionIntent, ActionPolicy, SpendingPolicy } from "@limetry/sdk"

import { type ActionEvaluationResult, evaluateActionIntent } from "./action-evaluator.js"
import { resourceKey } from "./resource-match.js"

/**
 * One earlier intent that was allowed or held for approval.
 */
export type CostEntry = {
  /**
   * Target of the intent, from {@link resourceKey}.
   */
  resource: string
  /**
   * Cost in minor units.
   */
  amount_minor: number
  /**
   * Evaluation time in epoch milliseconds.
   */
  at: number
}

/**
 * Evaluates an intent together with the recent costs on the same resource.
 *
 * Allowed and held intents count toward the total. Denied ones do not. Callers
 * keep one list per policy, and must read and store it atomically.
 *
 * @param intent - Intent to evaluate.
 * @param policy - Policy document.
 * @param entries - Earlier entries for this policy.
 * @param now - Evaluation time in epoch milliseconds.
 * @returns The evaluation and the entries to store for the next call.
 */
export function evaluateWithCostWindow(
  intent: ActionIntent,
  policy: ActionPolicy | SpendingPolicy,
  entries: readonly CostEntry[],
  now: number = Date.now(),
): { evaluation: ActionEvaluationResult; entries: CostEntry[] } {
  const windowSeconds = (policy as Partial<ActionPolicy>).cost_window_seconds
  if (windowSeconds === undefined) {
    return { evaluation: evaluateActionIntent(intent, policy), entries: [...entries] }
  }
  const live = entries.filter((entry) => entry.at > now - windowSeconds * 1000)
  const resource = resourceKey(intent.resource)
  const recentCostMinor = live
    .filter((entry) => entry.resource === resource)
    .reduce((total, entry) => total + entry.amount_minor, 0)
  const evaluation = evaluateActionIntent(intent, policy, { recentCostMinor })
  if (evaluation.decision !== "deny" && intent.cost) {
    live.push({ resource, amount_minor: intent.cost.amount_minor, at: now })
  }
  return { evaluation, entries: live }
}
