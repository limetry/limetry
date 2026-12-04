/**
 * Shared Zod schemas for Limetry MCP tools.
 *
 * @packageDocumentation
 */

import { z } from "zod"

/**
 * Zod schema for ActionIntent fields accepted by MCP tools.
 * Missing `intent_id` / `issued_at` are filled at call time.
 */
export const actionIntentSchema = z.object({
  intent_id: z.string().uuid().optional().describe("Defaults to a new UUID"),
  policy_id: z.string().uuid().describe("Registered ActionPolicy id"),
  agent_id: z.string().min(1).describe("Agent performing the action"),
  action_type: z.string().min(1).describe("e.g. http_post, spend, email_send, deploy, delete"),
  resource: z.string().min(1).describe("Target resource URL, path, or identifier"),
  cost: z.object({
    amount_minor: z.number().int().nonnegative(),
    currency: z.string().min(3),
  }).optional().describe("Optional cost for spend-like actions"),
  metadata: z.record(z.string(), z.string()).optional(),
  issued_at: z.string().datetime().optional(),
  nonce: z.union([z.string(), z.number()]).optional(),
})
