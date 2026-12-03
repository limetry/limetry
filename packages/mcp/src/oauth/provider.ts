/**
 * JWT-backed OAuth provider for the remote Limetry MCP (DCR + API-key consent).
 *
 * Access tokens encode the caller's Limetry API key so Lambda stays stateless.
 *
 * @packageDocumentation
 */

import { randomUUID } from "node:crypto"

import type { OAuthRegisteredClientsStore } from "@modelcontextprotocol/sdk/server/auth/clients.js"
import { InvalidRequestError } from "@modelcontextprotocol/sdk/server/auth/errors.js"
import type {
  AuthorizationParams,
  OAuthServerProvider,
} from "@modelcontextprotocol/sdk/server/auth/provider.js"
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js"
import type {
  OAuthClientInformationFull,
  OAuthTokenRevocationRequest,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js"
import type { Response } from "express"

import { isExpired, signToken, verifyToken } from "./signed-token.js"

/**
 * Options for {@link LimetryMcpOAuthProvider}.
 */
export type LimetryMcpOAuthProviderOptions = {
  /**
   * HMAC secret for auth codes and access tokens.
   */
  signingSecret: string
  /**
   * Access token lifetime in seconds (default 3600).
   */
  accessTokenTtlSec?: number
  /**
   * Auth code lifetime in seconds (default 300).
   */
  authCodeTtlSec?: number
}

/**
 * In-memory DCR client store with optional seed clients (Anthropic-held credentials).
 */
export class LimetryMcpClientsStore implements OAuthRegisteredClientsStore {
  private readonly clients = new Map<string, OAuthClientInformationFull>()

  /**
   * @param seed - Optional pre-registered clients.
   */
  constructor(seed: OAuthClientInformationFull[] = []) {
    for (const client of seed) {
      this.clients.set(client.client_id, client)
    }
  }

  /**
   * Looks up a registered client.
   *
   * @param clientId - OAuth client id.
   * @returns Client metadata or undefined.
   */
  async getClient(clientId: string): Promise<OAuthClientInformationFull | undefined> {
    return this.clients.get(clientId)
  }

  /**
   * Registers a dynamically created client.
   *
   * @param client - Client metadata without server-assigned id fields.
   * @returns The stored client including `client_id`.
   */
  async registerClient(
    client: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">,
  ): Promise<OAuthClientInformationFull> {
    // The SDK registration handler may already assign client_id before calling us.
    const incoming = client as OAuthClientInformationFull
    const full: OAuthClientInformationFull = {
      ...client,
      client_id: incoming.client_id ?? randomUUID(),
      client_id_issued_at: incoming.client_id_issued_at ?? Math.floor(Date.now() / 1000),
    }
    this.clients.set(full.client_id, full)
    return full
  }
}

/**
 * Pending authorization held between `/authorize` HTML POST and token exchange.
 * Kept in-process; auth codes are also signed so a warm Lambda can recover.
 */
type PendingAuth = {
  clientId: string
  redirectUri: string
  codeChallenge: string
  scopes: string[]
  resource?: string
  limetryBearer: string
  exp: number
}

/**
 * OAuth server provider that mints signed tokens carrying a Limetry API key.
 */
export class LimetryMcpOAuthProvider implements OAuthServerProvider {
  readonly clientsStore: LimetryMcpClientsStore
  private readonly signingSecret: string
  private readonly accessTokenTtlSec: number
  private readonly authCodeTtlSec: number
  private readonly pending = new Map<string, PendingAuth>()

  /**
   * @param options - Signing secret and TTLs.
   * @param clientsStore - Optional shared clients store.
   */
  constructor(
    options: LimetryMcpOAuthProviderOptions,
    clientsStore = new LimetryMcpClientsStore(),
  ) {
    this.signingSecret = options.signingSecret
    this.accessTokenTtlSec = options.accessTokenTtlSec ?? 3600
    this.authCodeTtlSec = options.authCodeTtlSec ?? 300
    this.clientsStore = clientsStore
  }

  /**
   * Starts authorization by sending the user to the Limetry API-key consent form.
   */
  async authorize(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
    res: Response,
  ): Promise<void> {
    if (!client.redirect_uris.includes(params.redirectUri)) {
      throw new InvalidRequestError("Unregistered redirect_uri")
    }
    const search = new URLSearchParams()
    search.set("client_id", client.client_id)
    search.set("redirect_uri", params.redirectUri)
    search.set("code_challenge", params.codeChallenge)
    search.set("response_type", "code")
    if (params.state !== undefined) {
      search.set("state", params.state)
    }
    if (params.scopes?.length) {
      search.set("scope", params.scopes.join(" "))
    }
    if (params.resource) {
      search.set("resource", params.resource.toString())
    }
    res.redirect(`/authorize/consent?${search.toString()}`)
  }

  /**
   * Completes authorization after the user submits a Limetry API key.
   *
   * @param client - Registered OAuth client.
   * @param params - Authorization request params (PKCE, redirect, state).
   * @param limetryBearer - Limetry bearer / org API token.
   * @param res - Express response used for the redirect.
   * @returns Nothing.
   */
  async completeAuthorization(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
    limetryBearer: string,
    res: Response,
  ): Promise<void> {
    if (!client.redirect_uris.includes(params.redirectUri)) {
      throw new InvalidRequestError("Unregistered redirect_uri")
    }
    const trimmed = limetryBearer.trim()
    if (!trimmed) {
      throw new InvalidRequestError("API key is required")
    }

    const now = Math.floor(Date.now() / 1000)
    const code = signToken({
      typ: "auth_code",
      jti: randomUUID(),
      client_id: client.client_id,
      redirect_uri: params.redirectUri,
      code_challenge: params.codeChallenge,
      scopes: params.scopes ?? ["mcp:tools"],
      resource: params.resource?.toString(),
      limetry_token: trimmed,
      exp: now + this.authCodeTtlSec,
    }, this.signingSecret)

    this.pending.set(code, {
      clientId: client.client_id,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      scopes: params.scopes ?? ["mcp:tools"],
      resource: params.resource?.toString(),
      limetryBearer: trimmed,
      exp: now + this.authCodeTtlSec,
    })

    const targetUrl = new URL(params.redirectUri)
    targetUrl.searchParams.set("code", code)
    if (params.state !== undefined) {
      targetUrl.searchParams.set("state", params.state)
    }
    res.redirect(targetUrl.toString())
  }

  /**
   * Returns the PKCE challenge stored with the authorization code.
   */
  async challengeForAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<string> {
    const pending = this.resolvePending(authorizationCode)
    if (!pending || pending.clientId !== client.client_id) {
      throw new Error("Invalid authorization code")
    }
    return pending.codeChallenge
  }

  /**
   * Exchanges an authorization code for a signed access token.
   */
  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<OAuthTokens> {
    const pending = this.resolvePending(authorizationCode)
    if (!pending || pending.clientId !== client.client_id) {
      throw new Error("Invalid authorization code")
    }
    this.pending.delete(authorizationCode)

    const now = Math.floor(Date.now() / 1000)
    const accessToken = signToken({
      typ: "access",
      jti: randomUUID(),
      client_id: client.client_id,
      scopes: pending.scopes,
      resource: pending.resource,
      limetry_token: pending.limetryBearer,
      exp: now + this.accessTokenTtlSec,
    }, this.signingSecret)

    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: this.accessTokenTtlSec,
      scope: pending.scopes.join(" "),
    }
  }

  /**
   * Refresh is not supported in the first remote MCP release.
   */
  async exchangeRefreshToken(): Promise<OAuthTokens> {
    throw new Error("Refresh tokens are not supported")
  }

  /**
   * Verifies a signed access token (or a raw Limetry API key for static header clients).
   */
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const signed = verifyToken(token, this.signingSecret)
    if (signed && signed.typ === "access" && !isExpired(signed)) {
      const limetryBearer = typeof signed.limetry_token === "string" ? signed.limetry_token : ""
      if (!limetryBearer) {
        throw new Error("Invalid access token")
      }
      return {
        token: limetryBearer,
        clientId: typeof signed.client_id === "string" ? signed.client_id : "limetry",
        scopes: Array.isArray(signed.scopes)
          ? signed.scopes.filter((scope): scope is string => typeof scope === "string")
          : ["mcp:tools"],
        expiresAt: typeof signed.exp === "number" ? signed.exp : undefined,
      }
    }

    // Static header / custom connector: treat opaque bearer as the Limetry API key.
    // requireBearerAuth insists on a numeric expiresAt.
    if (token.length >= 8) {
      return {
        token,
        clientId: "static",
        scopes: ["mcp:tools"],
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      }
    }
    throw new Error("Invalid or expired token")
  }

  /**
   * No-op revocation (tokens are self-contained and short-lived).
   */
  async revokeToken(
    _client: OAuthClientInformationFull,
    _request: OAuthTokenRevocationRequest,
  ): Promise<void> {
    return
  }

  private resolvePending(authorizationCode: string): PendingAuth | null {
    const cached = this.pending.get(authorizationCode)
    if (cached) {
      if (cached.exp <= Math.floor(Date.now() / 1000)) {
        this.pending.delete(authorizationCode)
        return null
      }
      return cached
    }

    const payload = verifyToken(authorizationCode, this.signingSecret)
    if (!payload || payload.typ !== "auth_code" || isExpired(payload)) {
      return null
    }
    if (
      typeof payload.client_id !== "string"
      || typeof payload.redirect_uri !== "string"
      || typeof payload.code_challenge !== "string"
      || typeof payload.limetry_token !== "string"
      || typeof payload.exp !== "number"
    ) {
      return null
    }
    return {
      clientId: payload.client_id,
      redirectUri: payload.redirect_uri,
      codeChallenge: payload.code_challenge,
      scopes: Array.isArray(payload.scopes)
        ? payload.scopes.filter((scope): scope is string => typeof scope === "string")
        : ["mcp:tools"],
      resource: typeof payload.resource === "string" ? payload.resource : undefined,
      limetryBearer: payload.limetry_token,
      exp: payload.exp,
    }
  }
}
