/**
 * Unit tests for Limetry MCP tool registration against a mocked API client.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createLimetryMcpServer } from "./create-server.js"
import type { LimetryClient } from "./limetry-client.js"

const POLICY_ID = "11111111-1111-4111-8111-111111111111"
const APPROVAL_ID = "22222222-2222-4222-8222-222222222222"

function mockClient(): LimetryClient & {
  fetch: ReturnType<typeof vi.fn>
  get: ReturnType<typeof vi.fn>
  } {
  return {
    fetch: vi.fn(async () => ({ ok: true })),
    get: vi.fn(async () => ({ items: [] })),
  }
}

async function withConnectedClient(client: LimetryClient) {
  const server = createLimetryMcpServer({
    apiKey: "unused",
    baseUrl: "https://api.example.test",
    client,
  })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const mcpClient = new Client({ name: "test", version: "0.0.0" })
  await server.connect(serverTransport)
  await mcpClient.connect(clientTransport)
  return {
    mcpClient,
    async close() {
      await mcpClient.close()
      await server.close()
    },
  }
}

describe("createLimetryMcpServer", () => {
  const sessions: Array<{ close: () => Promise<void> }> = []

  afterEach(async () => {
    while (sessions.length > 0) {
      await sessions.pop()!.close()
    }
  })

  it("lists the six governance tools", async () => {
    const api = mockClient()
    const session = await withConnectedClient(api)
    sessions.push(session)
    const listed = await session.mcpClient.listTools()
    const names = listed.tools.map((tool) => tool.name).sort()
    expect(names).toEqual([
      "limetry_evaluate",
      "limetry_list_approvals",
      "limetry_list_audit",
      "limetry_record_action",
      "limetry_resolve_approval",
      "limetry_upsert_policy",
    ].sort())
  })

  it("evaluates with generated intent_id and policy override", async () => {
    const api = mockClient()
    api.fetch.mockResolvedValue({ decision: "allow" })
    const session = await withConnectedClient(api)
    sessions.push(session)

    const result = await session.mcpClient.callTool({
      name: "limetry_evaluate",
      arguments: {
        tenant_id: "acme",
        policy_id: POLICY_ID,
        intent: {
          policy_id: "33333333-3333-4333-8333-333333333333",
          agent_id: "agent-1",
          action_type: "http_post",
          resource: "https://example.com/x",
        },
      },
    })

    expect(result.isError).toBeFalsy()
    expect(api.fetch).toHaveBeenCalledWith(
      "/v1/policy/evaluate",
      expect.objectContaining({
        tenant_id: "acme",
        policy_id: POLICY_ID,
        intent: expect.objectContaining({
          policy_id: POLICY_ID,
          agent_id: "agent-1",
          intent_id: expect.any(String),
          issued_at: expect.any(String),
        }),
      }),
    )
  })

  it("records actions and lists audit/approvals", async () => {
    const api = mockClient()
    const session = await withConnectedClient(api)
    sessions.push(session)

    await session.mcpClient.callTool({
      name: "limetry_record_action",
      arguments: {
        intent: {
          policy_id: POLICY_ID,
          agent_id: "a",
          action_type: "delete",
          resource: "/r",
        },
        outcome: "executed",
        details: { password: "should-redact" },
      },
    })
    expect(api.fetch).toHaveBeenCalledWith(
      "/v1/actions/record",
      expect.objectContaining({ outcome: "executed" }),
    )

    await session.mcpClient.callTool({
      name: "limetry_list_audit",
      arguments: { limit: 10, event_type: "action.recorded", agent_id: "a", cursor: "c1" },
    })
    expect(api.get).toHaveBeenCalledWith(
      expect.stringContaining("/v1/audit?"),
    )
    expect(String(api.get.mock.calls[0]![0])).toContain("event_type=action.recorded")

    await session.mcpClient.callTool({
      name: "limetry_list_approvals",
      arguments: { status: "pending" },
    })
    expect(api.get).toHaveBeenCalledWith("/v1/approvals?status=pending")
  })

  it("upserts policies and resolves approvals", async () => {
    const api = mockClient()
    api.fetch.mockResolvedValue({ stored: true })
    const session = await withConnectedClient(api)
    sessions.push(session)

    const upsert = await session.mcpClient.callTool({
      name: "limetry_upsert_policy",
      arguments: {
        tenant_id: "t1",
        agent_id: "*",
        allowed_action_types: ["http_post"],
        denied_action_types: ["delete"],
        max_cost_minor: 100,
      },
    })
    expect(upsert.isError).toBeFalsy()
    expect(api.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/^\/v1\/policies\//),
      expect.objectContaining({ tenant_id: "t1" }),
      "PUT",
    )

    await session.mcpClient.callTool({
      name: "limetry_resolve_approval",
      arguments: {
        approval_id: APPROVAL_ID,
        decision: "deny",
        reviewer: "tester",
      },
    })
    expect(api.fetch).toHaveBeenCalledWith(
      `/v1/approvals/${APPROVAL_ID}/deny`,
      expect.objectContaining({ reviewer: "tester" }),
    )

    await session.mcpClient.callTool({
      name: "limetry_resolve_approval",
      arguments: {
        approval_id: APPROVAL_ID,
        decision: "approve",
        intent: {
          policy_id: POLICY_ID,
          agent_id: "a",
          action_type: "http_post",
          resource: "/ok",
        },
      },
    })
    expect(api.fetch).toHaveBeenCalledWith(
      `/v1/approvals/${APPROVAL_ID}/approve`,
      expect.objectContaining({
        intent: expect.objectContaining({ action_type: "http_post" }),
      }),
    )
  })
})
