/**
 * Sealed-token OAuth provider for the remote Limetry MCP.
 *
 * Authorization codes and access tokens encrypt the Limetry API key (AES-GCM).
 * Dynamic client registration is disabled — only seeded clients (e.g. Claude)
 * are supported so Lambda does not rely on process-local DCR state.
 *
 * @packageDocumentation
 */

import { randomUUID } from "node:crypto"

import type {
  AuthInfo,
  OAuthClientInformationFull,
  OAuthTokenRevocationRequest,
  OAuthTokens,
} from "@modelcontextprotocol/server"
import { OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server"

import {
  type ConsumedJtiStore,
  MemoryConsumedJtiStore,
} from "./consumed-jti.js"
import {
  isExpired,
  isSealedTokenShape,
  signToken,
  verifyToken,
} from "./signed-token.js"

/**
 * Options for {@link LimetryMcpOAuthProvider}.
 */
export type LimetryMcpOAuthProviderOptions = {
  /**
   * Secret used to seal auth codes and access tokens (AES-GCM key material).
   */
  signingSecret: string
  /**
   * Access token lifetime in seconds (default 3600).
   */
  accessTokenTtlSec?: number
  /**
   * Auth code lifetime in seconds (default 120).
   */
  authCodeTtlSec?: number
  /**
   * Optional one-time JTI store (defaults to process-local memory).
   */
  consumedJtis?: ConsumedJtiStore
}

/**
 * Authorization request parameters for consent / code issuance.
 */
export type AuthorizationParams = {
  state?: string
  scopes?: string[]
  codeChallenge: string
  redirectUri: string
  resource?: URL
}

/**
 * Seed-only OAuth client store (no dynamic registration).
 */
export class LimetryMcpClientsStore {
  private readonly clients = new Map<string, OAuthClientInformationFull>()

  /**
   * @param seed - Pre-registered clients (e.g. Anthropic-held Claude credentials).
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
}

/**
 * Pending authorization held between `/authorize` HTML POST and token exchange.
 */
type PendingAuth = {
  jti: string
  clientId: string
  redirectUri: string
  codeChallenge: string
  scopes: string[]
  resource?: string
  limetryBearer: string
  exp: number
}

/**
 * OAuth server provider that mints sealed tokens carrying a Limetry API key.
 */
export class LimetryMcpOAuthProvider {
  readonly clientsStore: LimetryMcpClientsStore
  private readonly signingSecret: string
  private readonly accessTokenTtlSec: number
  private readonly authCodeTtlSec: number
  private readonly pending = new Map<string, PendingAuth>()
  private readonly consumedJtis: ConsumedJtiStore

  /**
   * @param options - Sealing secret and TTLs.
   * @param clientsStore - Optional shared clients store.
   */
  constructor(
    options: LimetryMcpOAuthProviderOptions,
    clientsStore = new LimetryMcpClientsStore(),
  ) {
    this.signingSecret = options.signingSecret
    this.accessTokenTtlSec = options.accessTokenTtlSec ?? 3600
    this.authCodeTtlSec = options.authCodeTtlSec ?? 120
    this.clientsStore = clientsStore
    this.consumedJtis = options.consumedJtis ?? new MemoryConsumedJtiStore()
  }

  /**
   * Starts authorization by returning the Limetry API-key consent path.
   *
   * @param client - Registered OAuth client.
   * @param params - Authorization request params.
   * @returns Relative consent URL including query string.
   */
  async authorize(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
  ): Promise<string> {
    if (!client.redirect_uris.includes(params.redirectUri)) {
      throw new OAuthError(OAuthErrorCode.InvalidRequest, "Unregistered redirect_uri")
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
    return `/authorize/consent?${search.toString()}`
  }

  /**
   * Completes authorization after the user submits a Limetry API key.
   *
   * @param client - Registered OAuth client.
   * @param params - Authorization request params (PKCE, redirect, state).
   * @param limetryBearer - Limetry bearer / org API token.
   * @returns Absolute redirect URL for the OAuth client.
   */
  async completeAuthorization(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
    limetryBearer: string,
  ): Promise<string> {
    if (!client.redirect_uris.includes(params.redirectUri)) {
      throw new OAuthError(OAuthErrorCode.InvalidRequest, "Unregistered redirect_uri")
    }
    const trimmed = limetryBearer.trim()
    if (!trimmed) {
      throw new OAuthError(OAuthErrorCode.InvalidRequest, "API key is required")
    }

    const now = Math.floor(Date.now() / 1000)
    const jti = randomUUID()
    const code = signToken({
      typ: "auth_code",
      jti,
      client_id: client.client_id,
      redirect_uri: params.redirectUri,
      code_challenge: params.codeChallenge,
      scopes: params.scopes ?? ["mcp:tools"],
      resource: params.resource?.toString(),
      limetry_token: trimmed,
      exp: now + this.authCodeTtlSec,
    }, this.signingSecret)

    this.pending.set(code, {
      jti,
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
    return targetUrl.toString()
  }

  /**
   * Returns the PKCE challenge stored with the authorization code.
   *
   * @param client - Registered OAuth client.
   * @param authorizationCode - Issued authorization code.
   * @returns Stored S256 code challenge.
   */
  async challengeForAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<string> {
    const pending = this.resolvePending(authorizationCode)
    if (!pending || pending.clientId !== client.client_id) {
      throw new OAuthError(OAuthErrorCode.InvalidGrant, "Invalid authorization code")
    }
    return pending.codeChallenge
  }

  /**
   * Exchanges an authorization code for a sealed access token (single-use JTI).
   *
   * @param client - Registered OAuth client.
   * @param authorizationCode - Issued authorization code.
   * @returns Bearer token response.
   */
  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<OAuthTokens> {
    const pending = this.resolvePending(authorizationCode)
    if (!pending || pending.clientId !== client.client_id) {
      throw new OAuthError(OAuthErrorCode.InvalidGrant, "Invalid authorization code")
    }
    if (!this.consumedJtis.tryConsume(pending.jti, this.authCodeTtlSec)) {
      throw new OAuthError(OAuthErrorCode.InvalidGrant, "Authorization code already used")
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
    throw new OAuthError(OAuthErrorCode.UnsupportedGrantType, "Refresh tokens are not supported")
  }

  /**
   * Verifies a sealed access token (or a raw Limetry API key for static connectors).
   *
   * @param token - Bearer credential from the Authorization header.
   * @returns Auth info whose `token` is the Limetry API key.
   */
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    if (isSealedTokenShape(token)) {
      const signed = verifyToken(token, this.signingSecret)
      if (signed && signed.typ === "access" && !isExpired(signed)) {
        const limetryBearer = typeof signed.limetry_token === "string"
          ? signed.limetry_token
          : ""
        if (!limetryBearer) {
          throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid access token")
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
      throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid or expired token")
    }

    if (token.length >= 8) {
      return {
        token,
        clientId: "static",
        scopes: ["mcp:tools"],
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      }
    }
    throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid or expired token")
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
      typeof payload.jti !== "string"
      || typeof payload.client_id !== "string"
      || typeof payload.redirect_uri !== "string"
      || typeof payload.code_challenge !== "string"
      || typeof payload.limetry_token !== "string"
      || typeof payload.exp !== "number"
    ) {
      return null
    }
    return {
      jti: payload.jti,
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
