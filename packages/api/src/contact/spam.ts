/**
 * Invisible spam signals for the public contact form.
 *
 * These run after Turnstile and never show an error to the visitor: a flagged
 * submission gets the normal success response but no email is sent.
 */

/** Minimum time a person needs to fill in the contact form, in ms. */
export const CONTACT_MIN_FILL_MS = 3_000

export type ContactSpamInput = {
  /** Value of the hidden honeypot field (`website`); people leave it empty. */
  honeypot?: unknown
  /** Milliseconds between the form mounting and the submit click. */
  elapsedMs?: unknown
  /** Free-text fields to check for random letter strings. */
  textFields: ReadonlyArray<string | undefined>
}

export type ContactSpamReason = "honeypot" | "too_fast" | "random_text"

/**
 * True for strings like `rKKISazfTqbAtXllWEoup`: one long run of letters with
 * no spaces that flips between lower and upper case many times.
 *
 * Real names such as "McDonald", "eBay" or "DeShawn" flip only once or twice.
 *
 * @param value - Field value.
 * @returns Whether the value looks machine-generated.
 */
export function looksLikeRandomToken(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length < 8 || !/^[A-Za-z]+$/.test(trimmed)) {
    return false
  }
  let flips = 0
  for (let index = 1; index < trimmed.length; index += 1) {
    const previous = trimmed.charAt(index - 1)
    const current = trimmed.charAt(index)
    if (previous === previous.toLowerCase() && current !== current.toLowerCase()) {
      flips += 1
    }
  }
  return flips >= 4 || (flips >= 3 && trimmed.length >= 16)
}

/**
 * Collects spam signals for one contact submission.
 *
 * @param input - Honeypot value, fill time and text fields.
 * @returns Reasons the submission looks automated (empty when it looks real).
 */
export function assessContactSpam(input: ContactSpamInput): ContactSpamReason[] {
  const reasons: ContactSpamReason[] = []
  if (typeof input.honeypot === "string" && input.honeypot.trim().length > 0) {
    reasons.push("honeypot")
  }
  const hasTiming = typeof input.elapsedMs === "number" && Number.isFinite(input.elapsedMs)
  if (hasTiming && (input.elapsedMs as number) < CONTACT_MIN_FILL_MS) {
    reasons.push("too_fast")
  }
  const filled = input.textFields
    .map((value) => (value ?? "").trim())
    .filter((value) => value.length > 0)
  const randomCount = filled.filter(looksLikeRandomToken).length
  // One random-looking field can be a real handle; two (or one with no other
  // signal to go on) is what the bot traffic looks like.
  const threshold = filled.length <= 1 || !hasTiming ? 1 : 2
  if (randomCount >= threshold) {
    reasons.push("random_text")
  }
  return reasons
}
