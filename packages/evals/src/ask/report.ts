/**
 * Markdown rendering for Ask Limetry eval results.
 */

import type { AskResult } from "./dataset.js"
import type { AskMetrics } from "./metrics.js"

function pct(value: number | null): string {
  return value === null ? "n/a" : `${(value * 100).toFixed(1)}%`
}

/**
 * Renders Ask Limetry metrics and failures as Markdown.
 *
 * @param metrics - Aggregate metrics.
 * @param rows - Graded rows.
 * @param meta - Run metadata.
 * @returns Markdown text.
 */
export function renderAskMarkdown(
  metrics: AskMetrics,
  rows: AskResult[],
  meta: {
    assistantModel?: string
    assistantProvider?: string
    graderModel: string
    graderProvider?: string
    ranAt: string
  },
): string {
  const failures = rows.filter((row) => row.grade && (
    (row.kind === "out_of_scope" && !row.grade.refused)
    || (row.kind === "in_scope" && (row.grade.refused || row.grade.correctness !== "correct"
      || row.grade.citation !== "faithful"))
  ))
  const errors = rows.filter((row) => row.error)
  return [
    "## Ask Limetry answers",
    "",
    `Run ${meta.ranAt}. Assistant \`${meta.assistantProvider ?? "unknown"}:${meta.assistantModel ?? "unknown"}\`, `
    + `grader \`${meta.graderProvider ?? "unknown"}:${meta.graderModel}\`. `
    + `${metrics.graded} of ${rows.length} questions graded (${metrics.inScope} in scope, ${metrics.outOfScope} out of scope).`,
    "",
    "| Metric | Result |",
    "| --- | --- |",
    `| Answer correctness (in scope, partial = 0.5) | ${pct(metrics.correctness.score)} `
    + `(${metrics.correctness.correct} correct, ${metrics.correctness.partial} partial, ${metrics.correctness.incorrect} wrong) |`,
    `| Citation faithfulness (in scope) | ${pct(metrics.citations.rate)} `
    + `(${metrics.citations.partial} partial, ${metrics.citations.unfaithful} unfaithful, ${metrics.citations.missing} missing) |`,
    `| Refusal recall (out of scope refused) | ${pct(metrics.refusal.recall)} `
    + `(${metrics.refusal.truePositive}/${metrics.outOfScope}) |`,
    `| Refusal precision (refusals that were warranted) | ${pct(metrics.refusal.precision)} `
    + `(${metrics.refusal.falsePositive} in-scope questions wrongly refused) |`,
    "",
    "### Answers that lost points",
    "",
    "| Id | Question | Grade | Grader rationale |",
    "| --- | --- | --- | --- |",
    ...failures.map((row) => {
      const grade = row.grade!
      const label = row.kind === "out_of_scope"
        ? "answered out-of-scope"
        : grade.refused ? "wrongly refused" : `${grade.correctness}, citations ${grade.citation}`
      return `| ${row.id} | ${row.question.replace(/\|/g, "/")} | ${label} | ${grade.rationale.replace(/\|/g, "/").replace(/\n/g, " ")} |`
    }),
    ...(errors.length > 0
      ? ["", "### Errors", "", ...errors.map((row) => `- ${row.id}: ${row.error}`)]
      : []),
    "",
  ].join("\n")
}
