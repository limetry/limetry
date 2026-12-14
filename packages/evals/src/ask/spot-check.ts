/**
 * Human spot-check of the Claude grader.
 *
 * `eval:ask:spot-check` draws a stable 20% sample (stratified by in/out of
 * scope) from the latest results and writes a worksheet. A reviewer fills in
 * each `human` block, then `eval:ask:spot-check --score` reports agreement.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

import { PACKAGE_ROOT } from "../policy/golden.js"
import { ASK_RESULTS_PATH, ASK_SPOT_CHECK_PATH, type AskResult } from "./dataset.js"
import { sampleForSpotCheck, type SpotCheckRow } from "./sample.js"

function score(): void {
  const rows = JSON.parse(readFileSync(ASK_SPOT_CHECK_PATH, "utf8")) as SpotCheckRow[]
  const reviewed = rows.filter((row) => row.human !== null)
  if (reviewed.length === 0) {
    console.log("No human grades yet. Fill in each `human` block in results/ask-spot-check.json.")
    return
  }
  const fields = ["refused", "correctness", "citation"] as const
  const lines = fields.map((field) => {
    const agree = reviewed.filter((row) => row.human![field] === row.grader[field]).length
    return `| ${field} | ${agree}/${reviewed.length} | ${((agree / reviewed.length) * 100).toFixed(1)}% |`
  })
  const allAgree = reviewed.filter((row) => fields.every((field) => row.human![field] === row.grader[field])).length
  const markdown = [
    "### Human spot-check of the grader",
    "",
    `${reviewed.length} of ${rows.length} sampled answers re-graded by hand.`,
    "",
    "| Dimension | Agreement | Rate |",
    "| --- | --- | --- |",
    ...lines,
    `| all three | ${allAgree}/${reviewed.length} | ${((allAgree / reviewed.length) * 100).toFixed(1)}% |`,
    "",
  ].join("\n")
  writeFileSync(resolve(PACKAGE_ROOT, "results/ask-spot-check.md"), markdown)
  console.log(markdown)
}

function draw(): void {
  if (!existsSync(ASK_RESULTS_PATH)) {
    console.error("No results yet. Run eval:ask first.")
    process.exit(2)
  }
  const { results } = JSON.parse(readFileSync(ASK_RESULTS_PATH, "utf8")) as { results: AskResult[] }
  const rows: SpotCheckRow[] = sampleForSpotCheck(results).map((row) => ({
    id: row.id,
    kind: row.kind,
    question: row.question,
    reference: row.reference,
    answer: row.answer,
    retrieved: row.retrieved,
    grader: row.grade!,
    human: null,
  }))
  writeFileSync(ASK_SPOT_CHECK_PATH, `${JSON.stringify(rows, null, 2)}\n`)
  console.log(`Wrote ${rows.length} rows to ${ASK_SPOT_CHECK_PATH}. Fill in each "human" block, then run with --score.`)
}

if (process.argv.includes("--score")) {
  score()
} else {
  draw()
}
