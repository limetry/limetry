/**
 * Branded Limetry MCP landing page with connect instructions and playground.
 *
 * Header / hero / footer chrome match limetry.org via shared `@limetry/ui`
 * link builders + CSS; body sections stay MCP-specific.
 *
 * @packageDocumentation
 */

import {
  SITE_HERO_BADGE,
  SITE_HERO_FOOTNOTE,
  SITE_HERO_HEADLINE,
  SITE_HERO_HIGHLIGHT,
  SITE_HERO_STATS,
} from "@limetry/ui/site-hero-copy"
import type { FC } from "hono/jsx"

import { MarketingFooter, MarketingHeader } from "./chrome.js"
import { DocumentShell } from "./layout.js"
import { playgroundScript } from "./playground-script.js"

export type LandingPageProps = {
  publicBaseUrl: string
  mcpPath: string
  docsUrl: string
}

const TOOLS = [
  {
    name: "limetry_evaluate",
    purpose: "Allow / deny / wait + reasons + signed receipt",
    kind: "write",
  },
  {
    name: "limetry_record_action",
    purpose: "Scrubbed action.recorded event",
    kind: "write",
  },
  {
    name: "limetry_list_audit",
    purpose: "List recent privacy-safe audit rows",
    kind: "read-only",
  },
  {
    name: "limetry_upsert_policy",
    purpose: "Create or update ActionPolicy",
    kind: "destructive",
  },
  {
    name: "limetry_list_approvals",
    purpose: "List approvals waiting on a human",
    kind: "read-only",
  },
  {
    name: "limetry_resolve_approval",
    purpose: "Approve or deny a pending approval",
    kind: "destructive",
  },
] as const

/**
 * Public landing page for the hosted MCP endpoint.
 */
export const LandingPage: FC<LandingPageProps> = ({
  publicBaseUrl,
  mcpPath,
  docsUrl,
}) => {
  const endpoint = `${publicBaseUrl}${mcpPath}`
  const cursorConfig = JSON.stringify({
    mcpServers: {
      limetry: {
        command: "npx",
        args: ["-y", "@limetry/mcp"],
        env: {
          LIMETRY_API_KEY: "paste-token-from-limetry-token-create",
          LIMETRY_BASE_URL: "https://api.limetry.com",
        },
      },
    },
  }, null, 2)

  return (
    <DocumentShell title="Limetry MCP">
      <div class="page" data-mcp-path={mcpPath}>
        <MarketingHeader />

        <main class="page-main">
          <section class="gradient-mesh">
            <div class="hero-inner">
              <div class="hero-copy">
                <div class="hero-badge">
                  <span class="hero-badge-dot" aria-hidden="true" />
                  {SITE_HERO_BADGE}
                </div>
                <h1 class="hero-title">
                  {SITE_HERO_HEADLINE.prefix}
                  {" "}
                  <span class="hero-emphasis">{SITE_HERO_HEADLINE.emphasis}</span>
                </h1>
                <p class="hero-lede">
                  {SITE_HERO_HIGHLIGHT}
                  {" "}
                  Remote MCP lives at
                  {" "}
                  <code class="mono">{endpoint}</code>
                  .
                </p>
                <div class="hero-cta">
                  <a class="btn btn-primary" href="#playground">
                    Open playground
                    <span aria-hidden="true">→</span>
                  </a>
                  <a class="btn btn-secondary" href={docsUrl} rel="noreferrer" target="_blank">
                    Read the docs
                  </a>
                  <a
                    class="btn btn-secondary"
                    href="https://github.com/limetry/limetry"
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    Star on GitHub
                  </a>
                </div>
                <div class="hero-stats">
                  {SITE_HERO_STATS.map((stat) => (
                    <div class="hero-stat" key={stat.value}>
                      <span class="hero-stat-value">{stat.value}</span>
                      <span>{stat.label}</span>
                    </div>
                  ))}
                </div>
                <p class="hero-footnote">{SITE_HERO_FOOTNOTE}</p>
              </div>
            </div>
          </section>

          <section class="section" id="connect">
            <div class="content">
              <h2 class="section-title">Connect</h2>
              <p class="section-lede">
                Use Limetry MCP locally over stdio or remotely at the Streamable HTTP endpoint.
              </p>
              <div class="card-grid">
                <article class="card">
                  <h3>1. Create a token</h3>
                  <ol>
                    <li>Install the CLI: <code>npm i -g @limetry/cli</code></li>
                    <li>
                      Run <code>limetry setup</code> (opens limetry.com — sign up or sign in)
                    </li>
                    <li>
                      Create a token with
                      {" "}
                      <code>limetry token create --name mcp --scopes policy:evaluate actions:record</code>
                    </li>
                    <li>
                      Use the secret as <code>LIMETRY_API_KEY</code> (stdio) or paste it on the
                      OAuth consent page (remote)
                    </li>
                  </ol>
                </article>
                <article class="card">
                  <h3>2. Local / Cursor / Claude Desktop</h3>
                  <p>Stdio server via npx:</p>
                  <pre>{cursorConfig}</pre>
                </article>
                <article class="card">
                  <h3>3. Remote MCP</h3>
                  <p>
                    Point Claude Connectors, ChatGPT, or Gemini at the Streamable HTTP endpoint.
                    OAuth opens a consent page; custom connectors can send
                    {" "}
                    <code>Authorization: Bearer &lt;LIMETRY_API_KEY&gt;</code>.
                  </p>
                  <pre>{endpoint}</pre>
                </article>
              </div>
            </div>
          </section>

          <section class="section">
            <div class="content">
              <h2 class="section-title">Tools</h2>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tool</th>
                      <th>Purpose</th>
                      <th>Annotations</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TOOLS.map((tool) => (
                      <tr key={tool.name}>
                        <td><code class="mono">{tool.name}</code></td>
                        <td>{tool.purpose}</td>
                        <td><span class="pill">{tool.kind}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section class="section" id="playground">
            <div class="content">
              <h2 class="section-title">MCP playground</h2>
              <p class="section-lede">
                Call the live Streamable HTTP endpoint from this browser. Paste a Limetry API token,
                list tools, then invoke one. Tokens stay in the page — they are not stored by Limetry MCP.
              </p>
              <div class="playground">
                <div class="card stack">
                  <div class="field">
                    <label for="pg-token">Bearer token</label>
                    <input id="pg-token" type="password" autocomplete="off" placeholder="limetry_…" />
                  </div>
                  <div class="cta-row">
                    <button class="btn btn-primary" id="pg-connect" type="button">
                      Connect &amp; list tools
                    </button>
                  </div>
                  <div class="field">
                    <label for="pg-tool">Tool</label>
                    <select id="pg-tool">
                      <option value="">Connect first</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="pg-args">Arguments (JSON)</label>
                    <textarea id="pg-args">{"{}"}</textarea>
                  </div>
                  <div class="cta-row">
                    <button class="btn btn-secondary" id="pg-call" type="button">Call tool</button>
                  </div>
                  <p class="status" id="pg-status"></p>
                </div>
                <div class="card">
                  <h3>Response</h3>
                  <pre id="pg-out">Connect to see initialize / tools/list output.</pre>
                </div>
              </div>
            </div>
          </section>
        </main>

        <MarketingFooter />
      </div>
      <script>{playgroundScript}</script>
    </DocumentShell>
  )
}
