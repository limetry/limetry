/**
 * Browser playground script for Streamable HTTP MCP against `/mcp`.
 *
 * @packageDocumentation
 */

/**
 * Client-side playground logic injected into the landing page.
 */
export const playgroundScript = `
(() => {
  const $ = (id) => document.getElementById(id);
  const tokenEl = $("pg-token");
  const toolEl = $("pg-tool");
  const argsEl = $("pg-args");
  const outEl = $("pg-out");
  const statusEl = $("pg-status");
  const mcpPath = document.querySelector(".shell")?.dataset.mcpPath || "/mcp";

  let rpcId = 1;
  const tools = [];

  function setStatus(message, kind) {
    statusEl.textContent = message || "";
    statusEl.className = "status" + (kind ? " " + kind : "");
  }

  function setOutput(value) {
    outEl.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  }

  async function mcp(method, params, isNotification) {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    const token = (tokenEl.value || "").trim();
    if (token) headers.authorization = "Bearer " + token;

    const body = isNotification
      ? { jsonrpc: "2.0", method, params }
      : { jsonrpc: "2.0", id: rpcId++, method, params };

    const res = await fetch(mcpPath, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    const text = await res.text();
    let parsed = null;
    if (text) {
      if (text.startsWith("event:") || text.includes("data:")) {
        const dataLines = text.split("\\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim());
        const last = dataLines[dataLines.length - 1];
        parsed = last ? JSON.parse(last) : null;
      } else {
        parsed = JSON.parse(text);
      }
    }

    if (!res.ok) {
      const err = new Error((parsed && parsed.error && parsed.error.message) || ("HTTP " + res.status));
      err.payload = parsed || text;
      throw err;
    }
    if (parsed && parsed.error) {
      const err = new Error(parsed.error.message || "MCP error");
      err.payload = parsed;
      throw err;
    }
    return parsed;
  }

  async function connect() {
    setStatus("Initializing…");
    await mcp("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "limetry-mcp-playground", version: "1.0.0" },
    });
    await mcp("notifications/initialized", {}, true);
    const listed = await mcp("tools/list", {});
    const nextTools = (listed && listed.result && listed.result.tools) || [];
    tools.length = 0;
    tools.push(...nextTools);
    toolEl.innerHTML = "";
    for (const tool of tools) {
      const option = document.createElement("option");
      option.value = tool.name;
      option.textContent = tool.name;
      toolEl.appendChild(option);
    }
    if (tools[0]) {
      toolEl.value = tools[0].name;
      fillSample(tools[0].name);
    }
    setStatus("Connected — " + tools.length + " tools", "ok");
    setOutput(listed);
  }

  function fillSample(name) {
    const samples = {
      limetry_list_audit: { limit: 10 },
      limetry_list_approvals: { status: "pending" },
      limetry_evaluate: {
        tenant_id: "default",
        intent: {
          policy_id: "00000000-0000-4000-8000-000000000001",
          agent_id: "playground",
          action_type: "http_post",
          resource: "https://example.com/api",
        },
      },
    };
    argsEl.value = JSON.stringify(samples[name] || {}, null, 2);
  }

  async function callTool() {
    const name = toolEl.value;
    let args = {};
    try {
      args = JSON.parse(argsEl.value || "{}");
    } catch {
      setStatus("Arguments must be valid JSON", "error");
      return;
    }
    setStatus("Calling " + name + "…");
    const result = await mcp("tools/call", { name, arguments: args });
    setStatus("Tool result", "ok");
    setOutput(result);
  }

  $("pg-connect").addEventListener("click", () => {
    connect().catch((error) => {
      setStatus(error.message || String(error), "error");
      setOutput(error.payload || String(error));
    });
  });

  $("pg-call").addEventListener("click", () => {
    callTool().catch((error) => {
      setStatus(error.message || String(error), "error");
      setOutput(error.payload || String(error));
    });
  });

  toolEl.addEventListener("change", () => fillSample(toolEl.value));
})();
`
