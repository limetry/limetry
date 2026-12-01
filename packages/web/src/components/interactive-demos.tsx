"use client"

/**
 * Core interactive demos: SDK, CLI, MCP, Server, Policy + audit, evaluate.ts/py.
 */

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"

import { EVALUATE_PY_CODE, EVALUATE_TS_CODE } from "@/components/hero-code-sample"

type LineType = "cmd" | "out" | "ok" | "err" | "comment"

type TerminalStep = {
  delay: number
  line: string
  type: LineType
}

type DemoTabBase = {
  id: string
  label: string
  title: string
  description: string
  docsHref: string
  docsLabel: string
}

type TerminalDemo = DemoTabBase & {
  kind: "terminal"
  duration: number
  steps: TerminalStep[]
}

type CodeDemo = DemoTabBase & {
  kind: "code"
  filename: string
  code: string
}

type DemoTab = TerminalDemo | CodeDemo

const DEMOS: DemoTab[] = [
  {
    kind: "terminal",
    id: "sdk",
    label: "1. SDK evaluate",
    title: "Evaluate before the tool runs",
    description:
      "Call createRemoteEngine from any agent loop. Every evaluation returns allow, deny, or wait — plus a signed receipt.",
    docsHref: "/docs/sdk",
    docsLabel: "SDK docs",
    duration: 11000,
    steps: [
      { delay: 0, line: "# Install the SDK", type: "comment" },
      { delay: 500, line: "yarn add @limetry/sdk", type: "cmd" },
      { delay: 1200, line: "added 1 package in 0.8s", type: "out" },
      { delay: 1800, line: "", type: "out" },
      { delay: 2000, line: "# Evaluate a CI deploy intent", type: "comment" },
      { delay: 2600, line: "node agent.js", type: "cmd" },
      { delay: 3200, line: "→ evaluateAction(http_get status)", type: "out" },
      { delay: 4000, line: "✓ ALLOW  decision_id=dec_8f2a…  receipt=hmac", type: "ok" },
      { delay: 4800, line: "", type: "out" },
      { delay: 5000, line: "→ evaluateAction(deploy github.com/acme/api@abc)", type: "out" },
      { delay: 5800, line: "✗ DENY  action_type deploy is denied", type: "err" },
      { delay: 6600, line: "  reasons=[denied_action_type]  audit=minimal", type: "err" },
      { delay: 7600, line: "", type: "out" },
      { delay: 7800, line: "# Agent loop never ran the deploy tool", type: "comment" },
    ],
  },
  {
    kind: "terminal",
    id: "cli",
    label: "2. CLI",
    title: "Apply policy and eval from CI",
    description:
      "Define allowed and denied action types, resource patterns, and optional cost caps. Same evaluator as the SDK and MCP.",
    docsHref: "/docs/quick-start",
    docsLabel: "Quick start",
    duration: 10000,
    steps: [
      { delay: 0, line: "# Apply an action policy", type: "comment" },
      {
        delay: 400,
        line: "limetry policy apply --allow http_get --deny deploy \\",
        type: "cmd",
      },
      { delay: 800, line: "  --block-resource 'github.com/acme/*'", type: "cmd" },
      { delay: 1600, line: "✓ Applied policy pol_3c91…", type: "ok" },
      { delay: 2200, line: "", type: "out" },
      { delay: 2400, line: "# Evaluate an intent from stdin", type: "comment" },
      {
        delay: 3000,
        line: "echo '{...ActionIntent...}' | limetry eval",
        type: "cmd",
      },
      { delay: 4000, line: "✗ DENY deploy → github.com/acme/api@abc", type: "err" },
      { delay: 5000, line: "", type: "out" },
      { delay: 5200, line: "limetry audit tail --event-type policy.evaluated", type: "cmd" },
      { delay: 6200, line: "✓ policy.evaluated  deny  deploy  …", type: "ok" },
    ],
  },
  {
    kind: "terminal",
    id: "mcp",
    label: "3. MCP",
    title: "Evaluate from the editor",
    description:
      "Wire the MCP server into Cursor or Claude Desktop. Record outcomes and tail the audit trail without leaving the IDE.",
    docsHref: "/docs/mcp",
    docsLabel: "MCP docs",
    duration: 10000,
    steps: [
      { delay: 0, line: "# MCP tools (Cursor / Claude Desktop)", type: "comment" },
      { delay: 600, line: "limetry_evaluate({ action_type: \"sql.write\", … })", type: "cmd" },
      { delay: 1600, line: "→ outcome: approval_required", type: "out" },
      { delay: 2200, line: "→ approval_id: apr_9c21…", type: "out" },
      { delay: 2800, line: "", type: "out" },
      { delay: 3000, line: "limetry_sql_list_pending()", type: "cmd" },
      { delay: 3800, line: "✓ 1 pending write awaiting operator", type: "ok" },
      { delay: 4600, line: "", type: "out" },
      { delay: 4800, line: "limetry_record_action({ outcome: \"skipped\" })", type: "cmd" },
      { delay: 5600, line: "✓ recorded  skipped  sql.write", type: "ok" },
      { delay: 6400, line: "", type: "out" },
      { delay: 6600, line: "limetry_list_audit({ limit: 5 })", type: "cmd" },
      { delay: 7600, line: "✓ 5 policy.evaluated events (minimal)", type: "ok" },
    ],
  },
  {
    kind: "terminal",
    id: "server",
    label: "4. Server",
    title: "Self-run the evaluation server",
    description:
      "Run the evaluation server on machines you control. Point the SDK, CLI, and MCP package at that node — you own retention, keys, and uptime.",
    docsHref: "/docs/server/self-hosting",
    docsLabel: "Self-run guide",
    duration: 9000,
    steps: [
      { delay: 0, line: "# Start a local evaluation node", type: "comment" },
      {
        delay: 500,
        line: 'LIMETRY_BEARER_TOKEN="…min-32-chars…" \\',
        type: "cmd",
      },
      { delay: 900, line: "  yarn workspace @limetry/server start", type: "cmd" },
      { delay: 2000, line: "✓ listening on http://127.0.0.1:8787", type: "ok" },
      { delay: 2800, line: "", type: "out" },
      { delay: 3000, line: "# Point the SDK at your node", type: "comment" },
      {
        delay: 3600,
        line: "createRemoteEngine({ baseUrl: \"http://127.0.0.1:8787\", … })",
        type: "cmd",
      },
      { delay: 4800, line: "✓ evaluateAction → local policy engine", type: "ok" },
      { delay: 5800, line: "✓ audit records stay on your disk", type: "ok" },
    ],
  },
  {
    kind: "terminal",
    id: "policy",
    label: "5. Policy + audit",
    title: "Version policy and prove outcomes",
    description:
      "Upsert allow/deny rules, require approval on expensive actions, and tail privacy-safe policy.evaluated events.",
    docsHref: "/docs/quick-start",
    docsLabel: "Policy guide",
    duration: 10000,
    steps: [
      { delay: 0, line: "# Upsert an action policy", type: "comment" },
      {
        delay: 500,
        line: "limetry policy apply --allow http_get,ci_privilege \\",
        type: "cmd",
      },
      {
        delay: 900,
        line: "  --deny deploy --require-approval deploy",
        type: "cmd",
      },
      { delay: 1800, line: "✓ policy pol_aa12 version=3", type: "ok" },
      { delay: 2400, line: "", type: "out" },
      { delay: 2600, line: "# Trusted deploy still waits", type: "comment" },
      { delay: 3200, line: "echo '{...deploy intent...}' | limetry eval", type: "cmd" },
      { delay: 4200, line: "⏳ approval_required  approval_id=apr_44…", type: "out" },
      { delay: 5200, line: "", type: "out" },
      { delay: 5400, line: "limetry audit tail --event-type policy.evaluated", type: "cmd" },
      {
        delay: 6400,
        line: "✓ approval_required  deploy  resource=redacted",
        type: "ok",
      },
    ],
  },
  {
    kind: "code",
    id: "evaluate-ts",
    label: "6. evaluate.ts",
    title: "TypeScript evaluate sample",
    description:
      "Drop this into any agent loop. createRemoteEngine talks to your self-run server (or Limetry Cloud) and throws when the outcome is not approved.",
    docsHref: "/docs/sdk",
    docsLabel: "SDK docs",
    filename: "evaluate.ts",
    code: EVALUATE_TS_CODE,
  },
  {
    kind: "code",
    id: "evaluate-py",
    label: "7. evaluate.py",
    title: "Python evaluate sample",
    description:
      "Same evaluate contract in Python. create_remote_engine returns allow, deny, or wait — raise before irreversible tools run when approved is false.",
    docsHref: "/docs/sdk",
    docsLabel: "SDK docs",
    filename: "evaluate.py",
    code: EVALUATE_PY_CODE,
  },
]

const LINE_CLASS: Record<LineType, string> = {
  cmd: "text-white",
  out: "text-slate-400",
  ok: "text-emerald-400",
  err: "text-red-400",
  comment: "italic text-slate-500",
}

// Fixed terminal body height so the panel does not grow as lines appear.
const TERMINAL_LINE_COUNT = 14
// matches leading-5
const TERMINAL_LINE_HEIGHT_REM = 1.25

/**
 * Animated Core demos for SDK, CLI, MCP, Server, Policy + audit, and evaluate samples.
 *
 * @returns Interactive demos section.
 */
export function InteractiveDemos(): React.JSX.Element {
  const [activeId, setActiveId] = useState(DEMOS[0]!.id)
  const [progress, setProgress] = useState(0)
  const [replayKey, setReplayKey] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const demo = DEMOS.find((d) => d.id === activeId) ?? DEMOS[0]!
  const isTerminal = demo.kind === "terminal"

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const start = useCallback(() => {
    clearTimer()
    if (demo.kind !== "terminal") {
      setProgress(0)
      return
    }
    const started = Date.now()
    const duration = demo.duration
    setProgress(0)
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - started
      if (elapsed >= duration) {
        clearTimer()
        setProgress(duration)
        return
      }
      setProgress(elapsed)
    }, 80)
  }, [clearTimer, demo])

  useEffect(() => {
    start()
    return clearTimer
  }, [activeId, replayKey, start, clearTimer])

  return (
    <section className="border-t border-border bg-muted/30 py-20 sm:py-28" id="demos">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">
            Interactive demos
          </p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
            Core Limetry surfaces
          </h2>
          <p className="mt-4 text-muted-foreground">
            SDK, CLI, MCP, a self-run server, policy + audit, and evaluate samples — the same path
            from every surface.
          </p>
        </div>

        <div className="
          mt-10 overflow-hidden rounded-2xl border border-border bg-slate-900 shadow-xl
        ">
          <div className="
            flex flex-col items-stretch justify-between gap-2 border-b border-slate-700/50
            bg-slate-800/80 px-3 py-2.5
            md:flex-row md:items-center
          ">
            <div
              role="tablist"
              aria-label="Core demos"
              className="flex flex-row flex-wrap gap-1"
            >
              {DEMOS.map((tab) => {
                const selected = tab.id === activeId
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveId(tab.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${selected
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:bg-slate-700 hover:text-slate-200"
                      }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
            {isTerminal ? (
              <button
                type="button"
                onClick={() => setReplayKey((key) => key + 1)}
                className="
                  self-end rounded-lg border border-slate-700 px-3 py-1 font-mono text-[0.6875rem]
                  font-semibold text-slate-400
                  hover:bg-slate-700/50
                  md:self-auto
                "
              >
                Replay
              </button>
            ) : null}
          </div>

          <div className="grid gap-6 p-4 md:grid-cols-2 md:p-6">
            <div>
              <h3 className="text-lg font-bold text-slate-100">{demo.title}</h3>
              <p className="mt-2 text-sm/relaxed text-slate-400">{demo.description}</p>
              <Link
                href={demo.docsHref}
                className="
                  mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-400
                  hover:text-emerald-300
                "
              >
                {demo.docsLabel}
                <svg className="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </Link>
            </div>

            {demo.kind === "code" ? (
              <div className="
                overflow-hidden rounded-xl border border-slate-700 bg-slate-950 font-mono text-xs
                leading-5
              ">
                <div className="flex items-center gap-1.5 border-b border-slate-800 px-4 py-3">
                  <span className="size-2.5 rounded-full bg-red-400/80" />
                  <span className="size-2.5 rounded-full bg-yellow-400/80" />
                  <span className="size-2.5 rounded-full bg-green-400/80" />
                  <span className="ml-2 text-[0.625rem] text-slate-500">{demo.filename}</span>
                </div>
                <pre className="
                  max-h-88 overflow-auto border-none bg-transparent p-4 text-left
                  text-[0.8125rem]/relaxed text-slate-200
                ">
                  <code>{demo.code}</code>
                </pre>
              </div>
            ) : (
              <div className="
                overflow-hidden rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono
                text-xs leading-5
              ">
                <div className="mb-3 flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-red-400/80" />
                  <span className="size-2.5 rounded-full bg-yellow-400/80" />
                  <span className="size-2.5 rounded-full bg-green-400/80" />
                  <span className="ml-2 text-[0.625rem] text-slate-600">terminal</span>
                </div>
                <div
                  className="overflow-hidden"
                  style={{ height: `${TERMINAL_LINE_COUNT * TERMINAL_LINE_HEIGHT_REM}rem` }}
                >
                  {Array.from({ length: TERMINAL_LINE_COUNT }, (_, slot) => {
                    const step = demo.steps[slot]
                    if (!step || progress < step.delay) {
                      return (
                        <p key={`${demo.id}-empty-${slot}`} className="h-5 text-transparent">
                          &nbsp;
                        </p>
                      )
                    }
                    if (step.line === "") {
                      return <p key={`${demo.id}-${slot}`} className="h-5">&nbsp;</p>
                    }
                    const prefix =
                      step.type === "cmd" ? "$ " : step.type === "comment" ? "" : "  "
                    const isLastVisible =
                      progress < demo.duration
                      && (slot === demo.steps.length - 1
                        || !demo.steps[slot + 1]
                        || progress < demo.steps[slot + 1]!.delay)
                    return (
                      <p key={`${demo.id}-${slot}`} className={`h-5 truncate ${LINE_CLASS[step.type]}`}>
                        {prefix}
                        {step.line}
                        {isLastVisible ? (
                          <span className="
                            ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-emerald-400
                            align-middle
                          " />
                        ) : null}
                      </p>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
