/**
 * Shared Limetry MCP server factory used by stdio and remote HTTP transports.
 *
 * @packageDocumentation
 */

import { randomUUID } from "node:crypto"

import { AppVersion, redactDetails } from "@limetry/sdk"
import { McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"

import { createLimetryClient, type LimetryClient } from "./limetry-client.js"
import { actionIntentSchema } from "./schemas.js"

/**
 * Options for {@link createLimetryMcpServer}.
 */
export type CreateLimetryMcpServerOptions = {
  /**
   * Bearer token for Limetry API calls.
   */
  apiKey: string
  /**
   * Limetry HTTP API origin.
   */
  baseUrl: string
  /**
   * Optional pre-built client (tests).
   */
  client?: LimetryClient
}

/**
 * Text content helper for MCP tool results.
 *
 * @param value - JSON-serializable payload.
 * @returns MCP text content envelope.
 */
function textResult(value: unknown): { content: Array<{ type: "text"; text: string }> } {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  }
}

/**
 * Creates an MCP server with Limetry governance tools and directory annotations.
 *
 * @param options - API credentials and optional client override.
 * @returns Connected-ready {@link McpServer}.
 */
export function createLimetryMcpServer(options: CreateLimetryMcpServerOptions): McpServer {
  const client = options.client ?? createLimetryClient({
    apiKey: options.apiKey,
    baseUrl: options.baseUrl,
  })

  const server = new McpServer({
    name: "limetry",
    version: AppVersion(),
  })

  return registerLimetryTools(server, client)
}

/**
 * Registers Limetry tools on an existing MCP server instance.
 *
 * @param server - MCP server.
 * @param client - Authenticated Limetry API client.
 * @returns The same server for chaining.
 */
export function registerLimetryTools(server: McpServer, client: LimetryClient): McpServer {
  server.registerTool(
    "limetry_evaluate",
    {
      title: "Evaluate action intent",
      description:
        "Evaluate an agent action intent against a Limetry action policy. "
        + "Returns allow, deny, or approval_required, reasons, a signed decision receipt, and writes an audit event. "
        + "Call this before irreversible or expensive tool calls (HTTP POST, deploy, delete, email, SQL write). "
        + "Send only fields needed for policy — avoid embedding API keys or chat transcripts in metadata.",
      inputSchema: z.object({
        tenant_id: z.string().default("default"),
        policy_id: z.string().uuid().optional().describe("Overrides intent.policy_id when set"),
        intent: actionIntentSchema,
      }),
      annotations: {
        title: "Evaluate action intent",
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: false,
      },
    },
    async ({ tenant_id, policy_id, intent }) => {
      const resolvedPolicyId = policy_id ?? intent.policy_id
      const payload = {
        tenant_id,
        policy_id: resolvedPolicyId,
        intent: {
          ...intent,
          intent_id: intent.intent_id ?? randomUUID(),
          policy_id: resolvedPolicyId,
          issued_at: intent.issued_at ?? new Date().toISOString(),
        },
      }
      const result = await client.fetch("/v1/policy/evaluate", payload)
      return textResult(result)
    },
  )

  server.registerTool(
    "limetry_record_action",
    {
      title: "Record action outcome",
      description:
        "Record that an agent executed, skipped, or was blocked from an action after evaluation. "
        + "Writes a structured action.recorded audit/telemetry event. "
        + "Do not put secrets, tokens, or full chat transcripts in details — the server redacts known "
        + "secret keys, and default audit_mode=minimal drops the details bag from storage.",
      inputSchema: z.object({
        tenant_id: z.string().default("default"),
        intent: actionIntentSchema,
        decision_id: z.string().optional().describe("Decision id from limetry_evaluate"),
        outcome: z.enum(["executed", "skipped", "blocked"]),
        details: z.record(z.string(), z.unknown()).optional(),
      }),
      annotations: {
        title: "Record action outcome",
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: false,
      },
    },
    async ({ tenant_id, intent, decision_id, outcome, details }) => {
      const result = await client.fetch("/v1/actions/record", {
        tenant_id,
        intent: {
          ...intent,
          intent_id: intent.intent_id ?? randomUUID(),
          issued_at: intent.issued_at ?? new Date().toISOString(),
        },
        decision_id,
        outcome,
        details: redactDetails(details),
      })
      return textResult(result)
    },
  )

  server.registerTool(
    "limetry_list_audit",
    {
      title: "List audit events",
      description:
        "List recent Limetry audit/telemetry events (policy evaluations and recorded actions).",
      inputSchema: z.object({
        limit: z.number().int().positive().max(200).default(50),
        event_type: z.string().optional().describe("e.g. policy.evaluated, action.recorded"),
        agent_id: z.string().optional(),
        cursor: z.string().optional(),
      }),
      annotations: {
        title: "List audit events",
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    async ({ limit, event_type, agent_id, cursor }) => {
      const params = new URLSearchParams()
      params.set("limit", String(limit))
      if (event_type) params.set("event_type", event_type)
      if (agent_id) params.set("agent_id", agent_id)
      if (cursor) params.set("cursor", cursor)
      const result = await client.get(`/v1/audit?${params.toString()}`)
      return textResult(result)
    },
  )

  server.registerTool(
    "limetry_upsert_policy",
    {
      title: "Create or update policy",
      description:
        "Create or update an ActionPolicy (allowed/denied action types, resource patterns, optional cost cap).",
      inputSchema: z.object({
        tenant_id: z.string().default("default"),
        agent_id: z.string().describe("Agent id bound to the policy, or * for any"),
        allowed_action_types: z.array(z.string()).describe("Allowlist of action types"),
        denied_action_types: z.array(z.string()).optional(),
        allowed_resource_patterns: z.array(z.string()).optional().describe("Prefix or glob patterns"),
        blocked_resource_patterns: z.array(z.string()).optional(),
        max_cost_minor: z.number().int().nonnegative().optional().describe("Max cost in minor units"),
        currency: z.string().default("USD"),
        policy_id: z.string().uuid().optional(),
      }),
      annotations: {
        title: "Create or update policy",
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    async (input) => {
      const { createSlimActionPolicy } = await import("@limetry/sdk")
      const policy = createSlimActionPolicy({
        agentId: input.agent_id,
        organizationId: input.tenant_id,
        allowedActionTypes: input.allowed_action_types,
        deniedActionTypes: input.denied_action_types,
        allowedResourcePatterns: input.allowed_resource_patterns,
        blockedResourcePatterns: input.blocked_resource_patterns,
        maxCostMinor: input.max_cost_minor,
        currency: input.currency,
        policyId: input.policy_id,
      })

      const result = await client.fetch(
        `/v1/policies/${policy.policy_id}`,
        { tenant_id: input.tenant_id, policy },
        "PUT",
      )

      return textResult({ ...result as object, policy_id: policy.policy_id })
    },
  )

  server.registerTool(
    "limetry_list_approvals",
    {
      title: "List approvals",
      description: "List pending (or filtered) Limetry approvals that require a human reviewer.",
      inputSchema: z.object({
        status: z.enum(["pending", "approved", "denied", "all"]).default("pending"),
      }),
      annotations: {
        title: "List approvals",
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    async ({ status }) => {
      const result = await client.get(`/v1/approvals?status=${encodeURIComponent(status)}`)
      return textResult(result)
    },
  )

  server.registerTool(
    "limetry_resolve_approval",
    {
      title: "Approve or deny",
      description:
        "Approve or deny a pending approval. When approving, pass the exact ActionIntent so the "
        + "server can verify the payload hash before marking the approval approved.",
      inputSchema: z.object({
        approval_id: z.string().uuid(),
        decision: z.enum(["approve", "deny"]),
        reviewer: z.string().default("mcp-operator"),
        intent: actionIntentSchema.optional()
          .describe("Required for approve when payload-hash binding is enforced"),
      }),
      annotations: {
        title: "Approve or deny",
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
        idempotentHint: false,
      },
    },
    async ({ approval_id, decision, reviewer, intent }) => {
      const path = decision === "approve"
        ? `/v1/approvals/${approval_id}/approve`
        : `/v1/approvals/${approval_id}/deny`
      const result = await client.fetch(path, {
        reviewer,
        intent: intent
          ? {
            ...intent,
            intent_id: intent.intent_id ?? randomUUID(),
            issued_at: intent.issued_at ?? new Date().toISOString(),
          }
          : undefined,
      })
      return textResult(result)
    },
  )

  return server
}
