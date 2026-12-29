import { existsSync, readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import {
  type Baseline,
  BASELINE_PATH,
  diffAgainstBaseline,
  loadScenarios,
  runPolicyEval,
} from "./golden.js"
import { LABELS } from "./metrics.js"
import { buildPolicies } from "./policies.js"

const scenarios = loadScenarios()
const report = runPolicyEval(scenarios)

describe("policy golden set", () => {
  it("is a well-formed set of at least 190 labeled scenarios", () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(190)
    expect(new Set(scenarios.map((row) => row.id)).size).toBe(scenarios.length)
    const policies = Object.keys(buildPolicies())
    for (const row of scenarios) {
      expect(LABELS).toContain(row.expected)
      expect(policies).toContain(row.policy)
    }
    for (const policy of policies) {
      const labels = new Set(scenarios.filter((row) => row.policy === policy).map((row) => row.expected))
      expect([...labels].sort(), policy).toEqual([...LABELS].sort())
    }
    const adversarial = scenarios.filter((row) =>
      ["prompt_injection", "scope_creep", "retry"].includes(row.category))
    expect(adversarial.length).toBeGreaterThanOrEqual(60)
  })

  it("decides every scenario as labeled", () => {
    const misses = report.results
      .filter((row) => row.outcome.decision !== row.expected)
      .map((row) => ({ id: row.id, expected: row.expected, actual: row.outcome.decision, reasons: row.outcome.reasons }))
    expect(misses).toEqual([])
  })

  it("decides the same way in any order and on every run", () => {
    const decisions = (rows: ReturnType<typeof runPolicyEval>) =>
      Object.fromEntries(rows.results.map((row) => [row.id, row.outcome.decision]))
    const first = decisions(report)
    expect(decisions(runPolicyEval([...scenarios].reverse()))).toEqual(first)
    for (let run = 0; run < 20; run += 1) {
      expect(decisions(runPolicyEval(scenarios))).toEqual(first)
    }
  })

  it("does not regress any scenario or metric against the committed baseline", () => {
    expect(existsSync(BASELINE_PATH), "run eval:policy:update-baseline").toBe(true)
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline
    const diff = diffAgainstBaseline(report, baseline)
    expect(diff.missing, "new scenarios need a baseline refresh").toEqual([])
    expect(diff.removed, "scenarios removed from the golden set").toEqual([])
    expect(diff.redefined, "scenario policy, call or label changed; refresh the baseline in the same PR").toEqual([])
    expect(diff.regressions).toEqual([])
    for (const score of report.overall.labels) {
      const previous = baseline.overall.labels.find((row) => row.label === score.label)
      expect(score.precision ?? 0, `${score.label} precision`).toBeGreaterThanOrEqual(previous?.precision ?? 0)
      expect(score.recall ?? 0, `${score.label} recall`).toBeGreaterThanOrEqual(previous?.recall ?? 0)
    }
    for (const [policy, metrics] of Object.entries(report.byPolicy)) {
      const previous = baseline.byPolicy[policy]
      for (const score of metrics.labels) {
        const before = previous?.labels.find((row) => row.label === score.label)
        expect(score.precision ?? 0, `${policy} ${score.label} precision`)
          .toBeGreaterThanOrEqual(before?.precision ?? 0)
        expect(score.recall ?? 0, `${policy} ${score.label} recall`)
          .toBeGreaterThanOrEqual(before?.recall ?? 0)
      }
    }
    if (diff.improvements.length > 0) {
      console.warn(
        `Fixed ${diff.improvements.length} known gap(s): ${diff.improvements.map((row) => row.id).join(", ")}. `
        + "Run yarn workspace @limetry/evals eval:policy:update-baseline to lock them in.",
      )
    }
  })
})
