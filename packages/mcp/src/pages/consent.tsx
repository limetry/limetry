/**
 * OAuth consent page — paste a Limetry API token.
 *
 * @packageDocumentation
 */

import type { FC } from "hono/jsx"

import { DocumentShell } from "./layout.js"

export type ConsentPageProps = {
  query: string
}

/**
 * Renders the consent form with OAuth fields preserved as hidden inputs.
 */
export const ConsentPage: FC<ConsentPageProps> = ({ query }) => {
  const params = new URLSearchParams(query)
  const fields = [
    "client_id",
    "redirect_uri",
    "code_challenge",
    "code_challenge_method",
    "state",
    "scope",
    "resource",
    "response_type",
  ] as const

  return (
    <DocumentShell title="Connect Limetry" description="Authorize a Claude or MCP client with your Limetry API token.">
      <div class="consent-shell">
        <main class="card consent-card">
          <a class="brand" href="/" style={{ marginBottom: "1rem" }}>
            <span class="brand-mark" aria-hidden="true">L</span>
            <span>Limetry</span>
          </a>
          <h1 style={{ fontSize: "1.35rem", marginBottom: "0.5rem" }}>Connect Limetry</h1>
          <p class="lede" style={{ fontSize: "0.95rem", marginBottom: "1rem" }}>
            Paste a Limetry API token from your Cloud portal or OSS server. Claude will use it only for this connection.
          </p>
          <form method="post" action="/authorize/consent">
            {fields.map((name) => {
              const value = params.get(name)
              if (!value) {
                return null
              }
              return <input key={name} type="hidden" name={name} value={value} />
            })}
            <div class="field">
              <label for="limetry_token">Limetry API token</label>
              <input
                id="limetry_token"
                name="limetry_token"
                type="text"
                autocomplete="off"
                spellcheck={false}
                required
                placeholder="limetry_…"
              />
            </div>
            <button class="btn btn-primary" type="submit" style={{ width: "100%" }}>
              Authorize
            </button>
          </form>
        </main>
      </div>
    </DocumentShell>
  )
}
