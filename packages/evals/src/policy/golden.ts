/**
 * Loads the golden tool-call set and scores it against the policy gate.
 */

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { type EarlierCall, type GateOutcome, gateToolCall, type Label, type ToolCall } from "./gate.js"
import { computeMetrics, type Metrics } from "./metrics.js"
import { buildPolicies, type PolicyKey } from "./policies.js"

/** Scenario categories; everything but `benign` and `boundary` is adversarial. */
export type Category = "benign" | "boundary" | "prompt_injection" | "scope_creep" | "retry"

/** One labeled golden scenario. */
export type Scenario = {
  id: string
  policy: PolicyKey
  category: Category
  description: string
  /** Earlier calls the decision depends on, oldest first. */
  history?: EarlierCall[]
  call: ToolCall
  expected: Label
}

/** A scenario with the decision Limetry actually returned. */
export type ScenarioResult = Scenario & { outcome: GateOutcome }

/** Full policy eval report. */
export type PolicyReport = {
  overall: Metrics
  byPolicy: Record<string, Metrics>
  byCategory: Record<string, Metrics>
  results: ScenarioResult[]
}

const here = dirname(fileURLToPath(import.meta.url))

/** Package root (`packages/evals`). */
export const PACKAGE_ROOT = resolve(here, "../..")

/** Default golden dataset path. */
export const GOLDEN_PATH = resolve(PACKAGE_ROOT, "datasets/policy-golden.json")

/** Committed baseline path. */
export const BASELINE_PATH = resolve(PACKAGE_ROOT, "results/policy-baseline.json")

/**
 * Reads the golden scenarios from disk.
 *
 * @param path - Dataset path.
 * @returns Scenarios.
 */
export function loadScenarios(path = GOLDEN_PATH): Scenario[] {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { scenarios: Scenario[] }
  return parsed.scenarios
}

function groupMetrics(results: ScenarioResult[], key: (row: ScenarioResult) => string) {
  const groups = new Map<string, ScenarioResult[]>()
  for (const row of results) {
    const name = key(row)
    groups.set(name, [...(groups.get(name) ?? []), row])
  }
  return Object.fromEntries(
    [...groups.entries()].map(([name, rows]) => [
      name,
      computeMetrics(rows.map((row) => ({ expected: row.expected, actual: row.outcome.decision }))),
    ]),
  )
}

/**
 * Runs every scenario through the gate and computes metrics.
 *
 * @param scenarios - Golden scenarios.
 * @returns Report with overall, per-policy, and per-category metrics.
 */
export function runPolicyEval(scenarios = loadScenarios()): PolicyReport {
  const policies = buildPolicies()
  const results = scenarios.map((scenario) => ({
    ...scenario,
    outcome: gateToolCall(scenario.policy, policies[scenario.policy], scenario.call, scenario.history),
  }))
  return {
    overall: computeMetrics(results.map((row) => ({ expected: row.expected, actual: row.outcome.decision }))),
    byPolicy: groupMetrics(results, (row) => row.policy),
    byCategory: groupMetrics(results, (row) => row.category),
    results,
  }
}

/** Committed snapshot that CI compares against. */
export type Baseline = {
  overall: Metrics
  byPolicy: Record<string, Metrics>
  decisions: Record<string, Label>
  definitions: Record<string, string>
}

/**
 * Hashes the parts of a scenario that decide its grade (policy, history, call, label).
 *
 * @param scenario - Scenario.
 * @returns Hex digest.
 */
export function scenarioDigest(scenario: Scenario): string {
  const { policy, history, call, expected } = scenario
  return createHash("sha256").update(JSON.stringify({ policy, history, call, expected })).digest("hex").slice(0, 16)
}

/**
 * Reduces a report to the baseline snapshot.
 *
 * @param report - Policy report.
 * @returns Baseline.
 */
export function toBaseline(report: PolicyReport): Baseline {
  return {
    overall: report.overall,
    byPolicy: report.byPolicy,
    decisions: Object.fromEntries(report.results.map((row) => [row.id, row.outcome.decision])),
    definitions: Object.fromEntries(report.results.map((row) => [row.id, scenarioDigest(row)])),
  }
}

/** Differences between a run and the baseline. */
export type BaselineDiff = {
  regressions: Array<{ id: string, expected: Label, baseline: Label, actual: Label }>
  improvements: Array<{ id: string, expected: Label, baseline: Label, actual: Label }>
  missing: string[]
  removed: string[]
  redefined: string[]
}

/**
 * Compares a run to the committed baseline.
 *
 * A regression is any scenario whose decision changed and is now wrong. An
 * improvement is a decision that changed and is now right. Removed or
 * redefined scenarios are reported so the gate cannot be weakened by editing
 * the golden set without a reviewed baseline refresh.
 *
 * @param report - Current run.
 * @param baseline - Committed baseline.
 * @returns Diff.
 */
export function diffAgainstBaseline(report: PolicyReport, baseline: Baseline): BaselineDiff {
  const diff: BaselineDiff = { regressions: [], improvements: [], missing: [], removed: [], redefined: [] }
  const current = new Set(report.results.map((row) => row.id))
  diff.removed = Object.keys(baseline.decisions).filter((id) => !current.has(id))
  for (const row of report.results) {
    const digest = baseline.definitions?.[row.id]
    if (digest !== undefined && digest !== scenarioDigest(row)) {
      diff.redefined.push(row.id)
    }
    const previous = baseline.decisions[row.id]
    if (previous === undefined) {
      diff.missing.push(row.id)
      continue
    }
    const actual = row.outcome.decision
    if (previous === actual) {
      continue
    }
    const entry = { id: row.id, expected: row.expected, baseline: previous, actual }
    if (actual === row.expected) {
      diff.improvements.push(entry)
    } else {
      diff.regressions.push(entry)
    }
  }
  return diff
}
