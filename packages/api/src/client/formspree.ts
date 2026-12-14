/**
 * Formspree contact adapter for static-only fallbacks without a Brevo backend.
 */

import { assessContactSpam } from "../contact/spam.js"
import type { ContactAdapter } from "./contact-types.js"

/**
 * Runs the same spam checks as `/api/contact` before posting to Formspree, so
 * a filled honeypot, a too-fast submit or random-letter text is never emailed
 * on this path either. Returns the fields to send, or null to drop the submit.
 */
export function toFormspreeFields(fields: Record<string, unknown>): Record<string, unknown> | null {
  const { website, formElapsedMs, ...rest } = fields
  const text = (key: string) => (typeof rest[key] === "string" ? (rest[key] as string) : undefined)
  const reasons = assessContactSpam({
    honeypot: website,
    elapsedMs: formElapsedMs,
    textFields: [text("name"), text("company"), text("message")],
  })
  return reasons.length > 0 ? null : rest
}

/**
 * Posts contact fields directly to Formspree when configured.
 */
export const formspreeContactAdapter: ContactAdapter = {
  id: "formspree",
  async submit({ fields, config }) {
    const formId = config?.formspreeFormId
      || (typeof process !== "undefined"
        ? process.env.NEXT_PUBLIC_FORMSPREE_FORM_ID
          || process.env.EXPO_PUBLIC_FORMSPREE_FORM_ID
        : undefined)
      || ""
    if (!formId) {
      return {
        ok: false,
        error: "Formspree is not configured for this site",
      }
    }
    const body = toFormspreeFields(fields)
    if (!body) {
      // Answer like a normal send so bots learn nothing; nothing is emailed.
      return { ok: true, detail: "Contact form received" }
    }
    try {
      const response = await fetch(`https://formspree.io/f/${formId}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        return {
          ok: false,
          error: "Unable to send the form. Please try again.",
        }
      }
      return { ok: true, detail: "Contact form sent via Formspree" }
    } catch {
      return {
        ok: false,
        error: "Unable to send the form. Please try again.",
      }
    }
  },
}
