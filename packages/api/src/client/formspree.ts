/**
 * Formspree contact adapter for static-only fallbacks without a Brevo backend.
 */

import type { ContactAdapter } from "./contact-types.js"

/**
 * Maps the hidden honeypot onto Formspree's own `_gotcha` field, so Formspree
 * drops bot submissions on this path too, and leaves out the fill-time field.
 */
export function toFormspreeFields(fields: Record<string, unknown>): Record<string, unknown> {
  const { website, formElapsedMs: _formElapsedMs, ...rest } = fields
  return typeof website === "string" && website.trim() ? { ...rest, _gotcha: website } : rest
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
    try {
      const response = await fetch(`https://formspree.io/f/${formId}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(toFormspreeFields(fields)),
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
