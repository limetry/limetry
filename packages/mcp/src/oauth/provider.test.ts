/**
 * Unit tests for the Lambda-friendly OAuth provider.
 */

import { describe, expect, it, vi } from "vitest"

import { MemoryConsumedJtiStore } from "./consumed-jti.js"
import {
  LimetryMcpClientsStore,
  LimetryMcpOAuthProvider,
} from "./provider.js"
import { signToken } from "./signed-token.js"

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

  it("round-trips auth code → access token without plaintext API keys in tokens", async () => {
    const store = new LimetryMcpClientsStore([client])
    const provider = new LimetryMcpOAuthProvider(
      {
        signingSecret: "test-secret",
        authCodeTtlSec: 300,
        accessTokenTtlSec: 3600,
        consumedJtis: new MemoryConsumedJtiStore(new Map()),
      },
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
    expect(code!).not.toContain("limetry_test_key")

    const challenge = await provider.challengeForAuthorizationCode(client, code!)
    expect(challenge).toBe("challenge")

    const tokens = await provider.exchangeAuthorizationCode(client, code!)
    expect(tokens.token_type).toBe("bearer")
    expect(tokens.expires_in).toBe(3600)
    expect(tokens.scope).toBe("mcp:tools")
    expect(tokens.access_token).not.toContain("limetry_test_key")

    const auth = await provider.verifyAccessToken(tokens.access_token)
    expect(auth.token).toBe("limetry_test_key")
    expect(auth.clientId).toBe("claude")
    expect(auth.scopes).toEqual(["mcp:tools"])
  })

  it("recovers sealed auth codes on a cold provider and rejects replay", async () => {
    const store = new LimetryMcpClientsStore([client])
    const consumed = new MemoryConsumedJtiStore(new Map())
    const issuer = new LimetryMcpOAuthProvider(
      { signingSecret: "test-secret", consumedJtis: consumed },
      store,
    )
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

    const cold = new LimetryMcpOAuthProvider(
      { signingSecret: "test-secret", consumedJtis: consumed },
      store,
    )
    const tokens = await cold.exchangeAuthorizationCode(client, code)
    const auth = await cold.verifyAccessToken(tokens.access_token)
    expect(auth.token).toBe("limetry_key")

    await expect(cold.exchangeAuthorizationCode(client, code)).rejects.toThrow(/already used/i)
  })

  it("accepts opaque bearer API keys for static connectors", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    const auth = await provider.verifyAccessToken("limetry_static_key")
    expect(auth.token).toBe("limetry_static_key")
    expect(auth.clientId).toBe("static")
  })

  it("rejects sealed tokens that fail verification instead of treating them as static keys", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    const expired = signToken(
      {
        typ: "access",
        jti: "x",
        client_id: "claude",
        scopes: ["mcp:tools"],
        limetry_token: "secret",
        exp: 1,
      },
      "test-secret",
    )
    await expect(provider.verifyAccessToken(expired)).rejects.toThrow(/Invalid or expired/)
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

  it("does not expose dynamic client registration on the seed-only store", () => {
    const store = new LimetryMcpClientsStore([client])
    expect("registerClient" in store).toBe(false)
    expect(store.getClient).toBeTypeOf("function")
  })

  it("authorize redirects to consent with query params", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    const res = mockRedirectResponse()
    await provider.authorize(
      client,
      {
        redirectUri: client.redirect_uris[0]!,
        codeChallenge: "chal",
        state: "st",
        scopes: ["mcp:tools"],
        resource: new URL("https://mcp.example/mcp"),
      },
      res as never,
    )
    expect(res.redirect).toHaveBeenCalledOnce()
    const target = String(res.redirect.mock.calls[0]![0])
    expect(target).toContain("/authorize/consent?")
    expect(target).toContain("client_id=claude")
    expect(target).toContain("state=st")
    expect(target).toContain("scope=mcp%3Atools")
  })

  it("rejects empty API keys and refresh tokens", async () => {
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" })
    await expect(
      provider.completeAuthorization(
        client,
        { redirectUri: client.redirect_uris[0]!, codeChallenge: "x" },
        "   ",
        mockRedirectResponse() as never,
      ),
    ).rejects.toThrow(/API key/i)
    await expect(provider.exchangeRefreshToken()).rejects.toThrow(/Refresh/)
    await expect(provider.revokeToken(client, { token: "x" })).resolves.toBeUndefined()
    await expect(provider.verifyAccessToken("short")).rejects.toThrow(/Invalid/)
  })

  it("rejects invalid authorization codes", async () => {
    const store = new LimetryMcpClientsStore([client])
    const provider = new LimetryMcpOAuthProvider({ signingSecret: "test-secret" }, store)
    await expect(
      provider.challengeForAuthorizationCode(client, "not-a-code"),
    ).rejects.toThrow(/Invalid authorization code/)
    await expect(
      provider.exchangeAuthorizationCode(client, "not-a-code"),
    ).rejects.toThrow(/Invalid authorization code/)
  })
})
