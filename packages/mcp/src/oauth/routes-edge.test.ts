/**
 * Edge cases for the OAuth routes, mounted on a stub provider.
 */

import { OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server"
import { Hono } from "hono"
import pkceChallenge from "pkce-challenge"
import { describe, expect, it, vi } from "vitest"

import type { LimetryMcpOAuthProvider } from "./provider.js"
import { mountOAuthRoutes } from "./routes.js"

type StubClient = {
  client_id: string
  client_secret?: string
  redirect_uris: string[]
}

const clients: Record<string, StubClient> = {
  loopback: { client_id: "loopback", redirect_uris: ["http://127.0.0.1:1234/callback?x=1"] },
  multi: {
    client_id: "multi",
    redirect_uris: ["https://a.example/cb", "https://b.example/cb"],
  },
  single: { client_id: "single", redirect_uris: ["https://single.example/cb"] },
  bad: { client_id: "bad", redirect_uris: ["not a url", "https://bad.example/cb"] },
  secret: {
    client_id: "secret",
    client_secret: "s3cret",
    redirect_uris: ["https://secret.example/cb"],
  },
}

function createStubProvider() {
  return {
    clientsStore: {
      getClient: vi.fn(async (id: string) => clients[id]),
    },
    authorize: vi.fn(async () => "/authorize/consent?ok=1"),
    completeAuthorization: vi.fn(async () => "https://single.example/cb?code=abc"),
    challengeForAuthorizationCode: vi.fn(async () => "challenge"),
    exchangeAuthorizationCode: vi.fn(async () => ({ access_token: "tok", token_type: "bearer" })),
  }
}

function createApp(resourcePath = "/") {
  const provider = createStubProvider()
  const app = new Hono<{ Variables: { parsedBody?: unknown } }>()
  const metadataUrl = mountOAuthRoutes(app, {
    provider: provider as unknown as LimetryMcpOAuthProvider,
    issuerUrl: new URL("https://mcp.example.test/"),
    resourceServerUrl: new URL(`https://mcp.example.test${resourcePath}`),
    serviceDocumentationUrl: new URL("https://limetry.org/docs/mcp"),
    scopesSupported: ["mcp:tools"],
    resourceName: "Limetry",
  })
  return { app, provider, metadataUrl }
}

function form(values: Record<string, string>): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(values),
  }
}

describe("OAuth metadata", () => {
  it("serves authorization server metadata and root resource metadata", async () => {
    const { app, metadataUrl } = createApp()
    const meta = await app.request("/.well-known/oauth-authorization-server")
    const body = await meta.json() as Record<string, unknown>
    expect(body.token_endpoint).toBe("https://mcp.example.test/token")
    const resource = await app.request("/.well-known/oauth-protected-resource")
    expect(resource.status).toBe(200)
    expect(metadataUrl).toContain("/.well-known/oauth-protected-resource")
    const options = await app.request("/token", { method: "OPTIONS" })
    expect(options.status).toBe(204)
    expect(options.headers.get("access-control-allow-methods")).toBe("POST, OPTIONS")
  })
})

describe("/authorize edge cases", () => {
  it("rejects a malformed request with invalid_request", async () => {
    const { app } = createApp()
    const res = await app.request("/authorize?redirect_uri=nope")
    expect(res.status).toBe(400)
    expect((await res.json() as { error: string }).error).toBe("invalid_request")
  })

  it("accepts loopback redirects on any port and rejects other mismatches", async () => {
    const { app } = createApp()
    const ok = await app.request(
      "/authorize?client_id=loopback&code_challenge=c"
      + `&redirect_uri=${encodeURIComponent("http://127.0.0.1:9999/callback?x=1")}`,
    )
    expect(ok.status).toBe(302)

    for (const uri of [
      "http://127.0.0.1:9999/other?x=1",
      "https://evil.example/callback?x=1",
    ]) {
      const res = await app.request(
        `/authorize?client_id=loopback&code_challenge=c&redirect_uri=${encodeURIComponent(uri)}`,
      )
      expect(res.status).toBe(400)
      expect((await res.json() as { error_description: string }).error_description).toBe(
        "Unregistered redirect_uri",
      )
    }

    const bad = await app.request(
      `/authorize?client_id=bad&code_challenge=c&redirect_uri=${encodeURIComponent("https://x.example/cb")}`,
    )
    expect(bad.status).toBe(400)
  })

  it("requires redirect_uri for multi-URI clients and defaults it for single-URI clients", async () => {
    const { app, provider } = createApp()
    const multi = await app.request("/authorize?client_id=multi&code_challenge=c")
    expect(multi.status).toBe(400)

    const single = await app.request(
      "/authorize?client_id=single&code_challenge=c&scope=mcp:tools%20extra"
      + `&resource=${encodeURIComponent("https://mcp.example.test/mcp")}`,
    )
    expect(single.status).toBe(302)
    expect(provider.authorize).toHaveBeenCalledWith(
      clients.single,
      expect.objectContaining({
        redirectUri: "https://single.example/cb",
        scopes: ["mcp:tools", "extra"],
        resource: new URL("https://mcp.example.test/mcp"),
      }),
    )
  })

  it("redirects request errors back to the client with state", async () => {
    const { app, provider } = createApp()
    const invalid = await app.request("/authorize?client_id=single&state=st&response_type=token")
    expect(invalid.status).toBe(302)
    const location = new URL(invalid.headers.get("location")!)
    expect(location.origin).toBe("https://single.example")
    expect(location.searchParams.get("error")).toBe("invalid_request")
    // State is only echoed once the request parses.
    expect(location.searchParams.has("state")).toBe(false)

    provider.authorize.mockRejectedValueOnce(
      new OAuthError(OAuthErrorCode.AccessDenied, "denied", "https://limetry.org/errors"),
    )
    const denied = await app.request("/authorize?client_id=single&code_challenge=c")
    const deniedUrl = new URL(denied.headers.get("location")!)
    expect(deniedUrl.searchParams.get("error")).toBe("access_denied")
    expect(deniedUrl.searchParams.get("error_uri")).toBe("https://limetry.org/errors")
    expect(deniedUrl.searchParams.has("state")).toBe(false)

    provider.authorize.mockRejectedValueOnce(new Error("db down"))
    const crashed = await app.request("/authorize?client_id=single&code_challenge=c&state=z")
    const crashedUrl = new URL(crashed.headers.get("location")!)
    expect(crashedUrl.searchParams.get("error")).toBe("server_error")
    expect(crashedUrl.searchParams.get("state")).toBe("z")
  })

  it("accepts POST bodies with the same parameters", async () => {
    const { app } = createApp()
    const res = await app.request("/authorize", form({ client_id: "single", code_challenge: "c" }))
    expect(res.status).toBe(302)
  })
})

describe("/authorize/consent", () => {
  it("rejects unknown clients and escapes provider errors", async () => {
    const { app, provider } = createApp()
    const unknown = await app.request("/authorize/consent", form({ client_id: "nobody" }))
    expect(unknown.status).toBe(400)
    expect(await unknown.text()).toContain("Unknown OAuth client")

    provider.completeAuthorization.mockRejectedValueOnce(new Error("bad <token>"))
    const failed = await app.request("/authorize/consent", form({ client_id: "single" }))
    expect(failed.status).toBe(400)
    expect(await failed.text()).toContain("bad &lt;token&gt;")

    provider.completeAuthorization.mockRejectedValueOnce("odd")
    const odd = await app.request("/authorize/consent", form({ client_id: "single" }))
    expect(await odd.text()).toContain("Authorization failed")
  })

  it("passes scope, state and resource through on success", async () => {
    const { app, provider } = createApp()
    const res = await app.request("/authorize/consent", form({
      client_id: "single",
      redirect_uri: "https://single.example/cb",
      code_challenge: "c",
      state: "s",
      scope: "a b",
      resource: "https://mcp.example.test/mcp",
      limetry_token: "lt",
    }))
    expect(res.status).toBe(302)
    expect(provider.completeAuthorization).toHaveBeenCalledWith(
      clients.single,
      expect.objectContaining({ state: "s", scopes: ["a", "b"], resource: new URL("https://mcp.example.test/mcp") }),
      "lt",
    )
  })
})

describe("/token edge cases", () => {
  it("validates grant, client and PKCE", async () => {
    const { app, provider } = createApp()
    const missingGrant = await app.request("/token", form({}))
    expect(missingGrant.status).toBe(400)

    const noClient = await app.request("/token", form({ grant_type: "authorization_code" }))
    expect((await noClient.json() as { error_description: string }).error_description).toBe(
      "Missing client_id",
    )

    const unknown = await app.request("/token", form({ grant_type: "authorization_code", client_id: "nobody" }))
    expect((await unknown.json() as { error_description: string }).error_description).toBe(
      "Unknown client_id",
    )

    const badSecret = await app.request("/token", form({
      grant_type: "authorization_code",
      client_id: "secret",
      client_secret: "wrong",
    }))
    expect((await badSecret.json() as { error: string }).error).toBe("invalid_client")

    const refresh = await app.request("/token", form({ grant_type: "refresh_token", client_id: "single" }))
    expect((await refresh.json() as { error: string }).error).toBe("unsupported_grant_type")

    const noCode = await app.request("/token", form({ grant_type: "authorization_code", client_id: "single" }))
    expect((await noCode.json() as { error: string }).error).toBe("invalid_request")

    const mismatch = await app.request("/token", form({
      grant_type: "authorization_code",
      client_id: "single",
      code: "abc",
      code_verifier: "x".repeat(43),
    }))
    expect((await mismatch.json() as { error: string }).error).toBe("invalid_grant")

    provider.challengeForAuthorizationCode.mockRejectedValueOnce(new Error("boom"))
    const crashed = await app.request("/token", form({
      grant_type: "authorization_code",
      client_id: "single",
      code: "abc",
      code_verifier: "x".repeat(43),
    }))
    expect(crashed.status).toBe(500)
  })

  it("issues tokens for a matching verifier and a confidential client", async () => {
    const { app, provider } = createApp()
    const pkce = await pkceChallenge()
    provider.challengeForAuthorizationCode.mockResolvedValueOnce(pkce.code_challenge)
    const res = await app.request("/token", form({
      grant_type: "authorization_code",
      client_id: "secret",
      client_secret: "s3cret",
      code: "abc",
      code_verifier: pkce.code_verifier,
    }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ access_token: "tok", token_type: "bearer" })

    provider.exchangeAuthorizationCode.mockRejectedValueOnce(
      new OAuthError(OAuthErrorCode.ServerError, "store down"),
    )
    provider.challengeForAuthorizationCode.mockResolvedValueOnce(pkce.code_challenge)
    const failed = await app.request("/token", form({
      grant_type: "authorization_code",
      client_id: "secret",
      client_secret: "s3cret",
      code: "abc",
      code_verifier: pkce.code_verifier,
    }))
    expect(failed.status).toBe(500)
  })
})
