/**
 * CLI: runs the golden policy set, writes reports, optionally refreshes the baseline.
 *
 * Usage: yarn workspace \@limetry/evals eval:policy [--update-baseline]
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

import { BASELINE_PATH, PACKAGE_ROOT, runPolicyEval, toBaseline } from "./golden.js"
import { renderPolicyMarkdown } from "./report.js"

const report = runPolicyEval()
const outDir = resolve(PACKAGE_ROOT, "results")
mkdirSync(outDir, { recursive: true })
writeFileSync(resolve(outDir, "policy-report.md"), renderPolicyMarkdown(report))
writeFileSync(
  resolve(outDir, "policy-results.json"),
  `${JSON.stringify(report.results.map((row) => ({
    id: row.id,
    policy: row.policy,
    category: row.category,
    expected: row.expected,
    actual: row.outcome.decision,
    stage: row.outcome.stage,
    reasons: row.outcome.reasons,
  })), null, 2)}\n`,
)
if (process.argv.includes("--update-baseline")) {
  writeFileSync(BASELINE_PATH, `${JSON.stringify(toBaseline(report), null, 2)}\n`)
  console.log(`Baseline written to ${BASELINE_PATH}`)
}
console.log(renderPolicyMarkdown(report))
