/**
 * Branded Limetry MCP landing page with connect instructions and playground.
 *
 * @packageDocumentation
 */

import type { FC } from "hono/jsx"

import { DocumentShell, SiteHeader } from "./layout.js"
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
      <div class="shell" data-mcp-path={mcpPath}>
        <SiteHeader mcpPath={mcpPath} docsUrl={docsUrl} />

        <section class="hero">
          <p class="eyebrow">Governance over MCP</p>
          <h1>Evaluate agent actions before they land.</h1>
          <p class="lede">
            Limetry MCP exposes policy evaluation, approvals, audit, and action recording
            as Model Context Protocol tools — locally over stdio or remotely at
            {" "}
            <code class="mono">{endpoint}</code>
            .
          </p>
          <div class="cta-row">
            <a class="btn btn-primary" href="#playground">Open playground</a>
            <a class="btn btn-ghost" href={docsUrl} rel="noreferrer" target="_blank">Read the docs</a>
          </div>
        </section>

        <section id="connect">
          <h2 class="section-title">Connect</h2>
          <div class="grid">
            <article class="card">
              <h3>1. Create a token</h3>
              <ol>
                <li>Install the CLI: <code>npm i -g @limetry/cli</code></li>
                <li>Run <code>limetry setup</code></li>
                <li>
                  Create a token with
                  {" "}
                  <code>limetry token create --name mcp --scopes policy:evaluate actions:record</code>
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
        </section>

        <section>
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
        </section>

        <section id="playground">
          <h2 class="section-title">MCP playground</h2>
          <p class="lede" style={{ marginBottom: "1rem" }}>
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
                <button class="btn btn-primary" id="pg-connect" type="button">Connect &amp; list tools</button>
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
                <button class="btn btn-ghost" id="pg-call" type="button">Call tool</button>
              </div>
              <p class="status" id="pg-status"></p>
            </div>
            <div class="card">
              <h3>Response</h3>
              <pre id="pg-out">Connect to see initialize / tools/list output.</pre>
            </div>
          </div>
        </section>

        <footer class="footer">
          Registry id <code class="mono">io.github.limetry/mcp</code>
          {" · "}
          <a href="https://github.com/limetry/limetry/tree/main/packages/mcp">Source</a>
          {" · "}
          <a href={docsUrl} rel="noreferrer" target="_blank">Documentation</a>
        </footer>
      </div>
      <script>{playgroundScript}</script>
    </DocumentShell>
  )
}
