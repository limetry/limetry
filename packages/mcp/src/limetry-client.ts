/**
 * Thin authenticated HTTP client for the Limetry evaluate/Cloud API.
 *
 * @packageDocumentation
 */

/**
 * Options for {@link createLimetryClient}.
 */
export type LimetryClientOptions = {
  /**
   * Bearer token used for all Limetry API calls.
   */
  apiKey: string
  /**
   * Limetry HTTP API origin with trailing slash stripped.
   */
  baseUrl: string
}

/**
 * Authenticated fetch helpers bound to one API key and base URL.
 */
export type LimetryClient = {
  /**
   * Sends a JSON request to the Limetry HTTP API.
   *
   * @param path - API path beginning with `/`.
   * @param body - JSON-serializable request body (ignored for `GET`).
   * @param method - HTTP method; defaults to `POST`.
   * @returns Parsed JSON response body.
   */
  fetch: (path: string, body: unknown, method?: string) => Promise<unknown>
  /**
   * Performs an authenticated GET against the Limetry HTTP API.
   *
   * @param path - API path beginning with `/`, including query string when needed.
   * @returns Parsed JSON response body.
   */
  get: (path: string) => Promise<unknown>
}

/**
 * Builds a Limetry API client for MCP tool handlers.
 *
 * @param options - Bearer token and API origin.
 * @returns Bound fetch helpers.
 */
export function createLimetryClient(options: LimetryClientOptions): LimetryClient {
  const baseUrl = options.baseUrl.replace(/\/$/, "")
  const apiKey = options.apiKey

  return {
    async fetch(path, body, method = "POST") {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: method === "GET" ? undefined : JSON.stringify(body),
      })
      return response.json()
    },
    async get(path) {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { "Authorization": `Bearer ${apiKey}` },
      })
      return response.json()
    },
  }
}
