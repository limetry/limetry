/**
 * Shared marketing hero chrome copy used by limetry.org and static HTML hosts.
 *
 * Rotating blurbs stay web-only; sibling surfaces reuse the badge, stats, and
 * default headline so hero layout and typography stay consistent.
 */

/**
 * Pill badge above the marketing hero headline.
 */
export const SITE_HERO_BADGE =
  "Evaluate · deny · audit before irreversible tools run"

/**
 * Default hero headline parts (matches the top limetry.org rotation item).
 */
export const SITE_HERO_HEADLINE = {
  prefix: "Stop irreversible agent",
  emphasis: "side effects cold.",
} as const

/**
 * Default supporting line under the hero headline.
 */
export const SITE_HERO_HIGHLIGHT =
  "Check the action before the tool runs. Outcomes: allow, deny, or wait for a human — then a privacy-safe audit trail."

/**
 * Four-column outcome strip under hero CTAs.
 */
export const SITE_HERO_STATS = [
  { value: "Evaluate", label: "in the agent loop" },
  { value: "Deny", label: "with reasons + receipts" },
  { value: "Audit", label: "privacy-safe records" },
  { value: "Outcomes", label: "allow · deny · wait" },
] as const

/**
 * Fine-print line under the hero stats strip.
 */
export const SITE_HERO_FOOTNOTE =
  "Open-source MCP, CLI, and Limetry SDKs for TypeScript (`@limetry/sdk`) and Python (`limetry`). Policy checks run on the self-run server. Audit stores privacy-safe records by default — see data minimization docs."
