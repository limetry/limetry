/**
 * Invisible spam signals the contact form sends with each submission: the
 * hidden honeypot field and how long the form was open before submit.
 */

/** Name of the hidden honeypot input; people never fill it in. */
export const CONTACT_HONEYPOT_FIELD = "website"

/** Keeps the honeypot off screen without `display: none`, which some bots skip. */
export const CONTACT_HONEYPOT_STYLE = {
  position: "absolute",
  left: "-10000px",
  top: "auto",
  width: 1,
  height: 1,
  overflow: "hidden",
} as const

export type ContactGuardFields = {
  website: string
  formElapsedMs?: number
}

/**
 * Builds the spam-signal fields for one submit.
 *
 * @param honeypot - Value of the honeypot input from the submitted form.
 * @param mountedAt - When the form mounted (`performance.now()`), or null if unknown.
 * @param now - Submit time on the same clock.
 * @returns The honeypot value and, when known, the rounded fill time in ms.
 */
export function contactGuardFields(
  honeypot: unknown,
  mountedAt: number | null,
  now: number,
): ContactGuardFields {
  const website = typeof honeypot === "string" ? honeypot : ""
  if (mountedAt === null) {
    return { website }
  }
  return { website, formElapsedMs: Math.max(0, Math.round(now - mountedAt)) }
}
