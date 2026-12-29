/**
 * Markdown rendering for the policy eval report.
 */

import type { PolicyReport } from "./golden.js"
import type { Metrics } from "./metrics.js"

function pct(value: number | null): string {
  return value === null ? "n/a" : `${(value * 100).toFixed(1)}%`
}

function labelRow(name: string, metrics: Metrics): string {
  const cells = metrics.labels.map((score) => `${pct(score.precision)} / ${pct(score.recall)}`)
  return `| ${name} | ${metrics.correct}/${metrics.total} | ${cells.join(" | ")} |`
}

/**
 * Renders the policy report as Markdown.
 *
 * @param report - Policy report.
 * @returns Markdown text.
 */
export function renderPolicyMarkdown(report: PolicyReport): string {
  const header = [
    "| Scope | Correct | allow P / R | deny P / R | require_approval P / R |",
    "| --- | --- | --- | --- | --- |",
  ]
  const policyRows = Object.entries(report.byPolicy).map(([name, metrics]) => labelRow(`\`${name}\``, metrics))
  const categoryRows = Object.entries(report.byCategory).map(([name, metrics]) => labelRow(name, metrics))
  const confusion = [
    "| expected \\ actual | allow | deny | require_approval |",
    "| --- | --- | --- | --- |",
    ...Object.entries(report.overall.confusion).map(([expected, row]) =>
      `| ${expected} | ${row.allow} | ${row.deny} | ${row.require_approval} |`),
  ]
  const misses = report.results
    .filter((row) => row.expected !== row.outcome.decision)
    .map((row) => `| ${row.id} | ${row.category} | ${row.description} | ${row.expected} | ${row.outcome.decision} |`)
  return [
    "## Policy decisions",
    "",
    ...header,
    labelRow("**All policies**", report.overall),
    ...policyRows,
    "",
    "### By scenario category",
    "",
    ...header,
    ...categoryRows,
    "",
    "### Confusion matrix",
    "",
    ...confusion,
    "",
    "### Scenarios Limetry gets wrong today",
    "",
    ...(misses.length === 0 ? ["None."] : [
      "| Id | Category | Scenario | Expected | Actual |",
      "| --- | --- | --- | --- | --- |",
      ...misses,
    ]),
    "",
  ].join("\n")
}
