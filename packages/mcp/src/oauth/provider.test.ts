/**
 * Unit tests for the Lambda-friendly OAuth provider.
 */

import { describe, expect, it, vi } from "vitest"

import {
  LimetryMcpClientsStore,
  LimetryMcpOAuthProvider,
} from "./provider.js"

function mockRedirectResponse() {
  return {
    redirect: vi.fn(),
  }
}

describe("LimetryMcpOAuthProvider", () => {
  const client = {
    client_id: "claude",
    client_id_issued_at: 1,
    client_secret_expires_at: 0,
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
    token_endpoint_auth_method: "client_secret_post" as const,
    grant_types: ["authorization_code" as const],
    response_types: ["code" as const],
    client_name: "Claude",
  }

  it("round-trips auth code → access token with API key claims", async () => {
    const store = new LimetryMcpClientsStore([client])
    const provider = new LimetryMcpOAuthProvider(
      { signingSecret: "test-secret", authCodeTtlSec: 300, accessTokenTtlSec: 3600 },
      store,
    )
    const res = mockRedirectResponse()

    await provider.completeAuthorization(
      client,
      {
        redirectUri: client.redirect_uris[0]!,
        codeChallenge: "challenge",
        scopes: ["mcp:tools"],
        state: "xyz",
      },
      " limetry_test_key ",
      res as never,
    )

    expect(res.redirect).toHaveBeenCalledOnce()
    const redirectUrl = new URL(String(res.redirect.mock.calls[0]![0]))
    expect(redirectUrl.origin + redirectUrl.pathname).toBe(client.redirect_uris[0])
    expect(redirectUrl.searchParams.get("state")).toBe("xyz")
    const code = redirectUrl.searchParams.get("code")
    expect(code).toBeTruthy()

    const challenge = await provider.challengeForAuthorizationCode(client, code!)
    expect(challenge).toBe("challenge")

    const tokens = await provider.exchangeAuthorizationCode(client, code!)
    expect(tokens.token_type).toBe("bearer")
    expect(tokens.expires_in).toBe(3600)
    expect(tokens.scope).toBe("mcp:tools")

    const auth = await provider.verifyAccessToken(tokens.access_token)
    expect(auth.token).toBe("limetry_test_key")
    expect(auth.clientId).toBe("claude")
    expect(auth.scopes).toEqual(["mcp:tools"])
  })

  it("recovers auth codes from signature without in-memory pending map", async () => {
    const store = new LimetryMcpClientsStore([client])
    const issuer = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" }, store)
    const res = mockRedirectResponse()
    await issuer.completeAuthorization(
      client,
      {
        redirectUri: client.redirect_uris[0]!,
        codeChallenge: "pkce",
        scopes: ["mcp:tools"],
      },
      "limetry_key",
      res as never,
    )
    const code = new URL(String(res.redirect.mock.calls[0]![0])).searchParams.get("code")!

    // Cold Lambda: fresh provider instance, empty pending map.
    const cold = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" }, store)
    const tokens = await cold.exchangeAuthorizationCode(client, code)
    const auth = await cold.verifyAccessToken(tokens.access_token)
    expect(auth.token).toBe("limetry_key")
  })

  it("accepts opaque bearer API keys for static connectors", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    const auth = await provider.verifyAccessToken("limetry_static_key")
    expect(auth.token).toBe("limetry_static_key")
    expect(auth.clientId).toBe("static")
  })

  it("rejects unknown redirect_uri", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    await expect(
      provider.completeAuthorization(
        client,
        {
          redirectUri: "https://evil.example/callback",
          codeChallenge: "x",
        },
        "key",
        mockRedirectResponse() as never,
      ),
    ).rejects.toThrow(/redirect_uri/i)
  })
})
