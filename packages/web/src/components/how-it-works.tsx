"use client"

/**
 * Four-step evaluate flow with animated circuit diagram, plus vertical
 * allow / deny / approval_required examples (CI, Shopify, SQL).
 */

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"

const STEPS = [
  {
    id: 0,
    title: "1. Agent tool call",
    subtitle: "Any SDK, MCP, or adapter loop",
    description:
      "Your agent or adapter submits an action intent before an irreversible tool runs. Send only fields the policy needs — no secrets, tokens, or chat transcripts in metadata.",
    badge: "Action intent in",
  },
  {
    id: 1,
    title: "2. Evaluate",
    subtitle: "Policy engine",
    description:
      "Limetry evaluates allowed and denied action types, resource patterns, cost caps, and approval gates. Same evaluator whether you self-run the server or point the SDK at Limetry Cloud.",
    badge: "Policy Engine Review",
  },
  {
    id: 2,
    title: "3. Allow, deny, or wait",
    subtitle: "Three outcomes, signed receipt",
    description:
      "Allow continues the tool. Deny blocks with reasons. Approval-required waits until an operator signs off. Enforcement is in the agent loop — the receipt is signed so an allow can be checked for tampering.",
    badge: "Signed Outcome Receipt",
  },
  {
    id: 3,
    title: "4. Audit trail",
    subtitle: "Privacy-safe telemetry",
    description:
      "Every policy check writes a privacy-safe audit record (policy.evaluated). Default audit_mode is minimal — outcome fields and redacted resource, not open metadata bags. Tail from the CLI or limetry_list_audit.",
    badge: "Audit trail",
  },
] as const

const STEP_COLOR = ["#38bdf8", "#f59e0b", "#a855f7", "#10b981"] as const
const STEP_BG = ["#0c1a2e", "#1c1408", "#1a0a2e", "#022c22"] as const
const STEP_BADGE_BG = ["#38bdf81a", "#f59e0b1a", "#a855f71a", "#10b9811a"] as const

const NODE = {
  agent: { x: 15, y: 22 },
  hub: { x: 50, y: 50 },
  engine: { x: 15, y: 78 },
  audit: { x: 85, y: 78 },
  gateway: { x: 85, y: 22 },
}

const PATHS: Array<Array<{ x: number; y: number }>> = [
  [NODE.agent, { x: NODE.hub.x, y: NODE.agent.y }, NODE.hub],
  [NODE.hub, { x: NODE.hub.x, y: NODE.engine.y }, NODE.engine],
  [NODE.hub, { x: NODE.hub.x, y: NODE.audit.y }, NODE.audit],
  [NODE.hub, { x: NODE.hub.x, y: NODE.gateway.y }, NODE.gateway],
]

const NODE_ACTIVE = {
  agent: [true, false, false, false],
  engine: [false, true, false, false],
  audit: [false, false, true, false],
  gateway: [false, false, false, true],
} as const

const NODE_META = [
  { key: "agent" as const, icon: "/home/howitworks-intercept.png", label: "AI call", pos: NODE.agent },
  { key: "engine" as const, icon: "/home/howitworks-policy.png", label: "Policy", pos: NODE.engine },
  { key: "audit" as const, icon: "/home/howitworks-audit.png", label: "Audit", pos: NODE.audit },
  { key: "gateway" as const, icon: "/home/howitworks-enforce.png", label: "Enforce", pos: NODE.gateway },
]

type Decision = "allow" | "deny" | "approval_required"

type DecisionCase = {
  decision: Decision
  title: string
  body: string
}

type VerticalExample = {
  id: string
  label: string
  agent: string
  href: string
  cases: DecisionCase[]
}

const VERTICALS: VerticalExample[] = [
  {
    id: "ci",
    label: "CI/CD",
    agent: "Github Actions & Copilot",
    href: "/examples/ci",
    cases: [
      {
        decision: "allow",
        title: "PR typecheck",
        body: "Copilot calls run_ci_privilege. Limetry allows ci_privilege so tests run. Deploy secrets stay unavailable.",
      },
      {
        decision: "deny",
        title: "Fork production deploy",
        body: "request_production_deploy on pull_request is untrusted. Limetry evaluates, records deny, then require_trusted fails closed before production credentials load.",
      },
      {
        decision: "approval_required",
        title: "Main production deploy",
        body: "Trusted push to main still returns approval_required. The coding agent prints approval_id and exits closed.",
      },
    ],
  },
  {
    id: "shopify",
    label: "Shopify",
    agent: "Support / ops agent",
    href: "/examples/shopify",
    cases: [
      {
        decision: "allow",
        title: "$10 goodwill refund",
        body: "issue_customer_refund under $25 evaluates shopify.refund and executes. The agent never holds SHOPIFY_ADMIN_TOKEN.",
      },
      {
        decision: "deny",
        title: "Inventory wipe",
        body: "set_inventory_level is denied. This is a support agent, not a warehouse console — Admin API is never called.",
      },
      {
        decision: "approval_required",
        title: "$25 damaged-item refund",
        body: "Amount meets approval_cost_minor. executed stays false until an operator signs off via the approval API.",
      },
    ],
  },
  {
    id: "sql",
    label: "SQL",
    agent: "Cursor / Claude / etc.",
    href: "/examples/sql",
    cases: [
      {
        decision: "allow",
        title: "SELECT recent rows",
        body: "limetry_sql_query classifies sql.read, allows, and returns rows. DATABASE_URL never leaves the MCP process.",
      },
      {
        decision: "deny",
        title: "DROP TABLE",
        body: "DDL is denied before the database sees it. The agent must not open a direct SQL console to bypass the tool.",
      },
      {
        decision: "approval_required",
        title: "INSERT a user",
        body: "sql.write waits. limetry_sql_list_pending surfaces approval_id. This is a query tool, not a DBA console.",
      },
    ],
  },
]

const DECISION_STYLES: Record<Decision, { label: string; className: string }> = {
  allow: {
    label: "allow",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  deny: {
    label: "deny",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  },
  approval_required: {
    label: "approval required",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
  },
}

function interpolatePath(
  path: Array<{ x: number; y: number }>,
  t: number,
): { x: number; y: number } {
  const clamped = Math.min(1, Math.max(0, t))
  const segments = path.length - 1
  const scaled = clamped * segments
  const index = Math.min(Math.floor(scaled), segments - 1)
  const local = scaled - index
  const a = path[index]!
  const b = path[index + 1]!
  return {
    x: a.x + (b.x - a.x) * local,
    y: a.y + (b.y - a.y) * local,
  }
}

/**
 * Evaluate-flow diagram + vertical decision examples for the OSS home page.
 *
 * @returns How-it-works section.
 */
export function HowItWorks(): React.JSX.Element {
  const [activeStep, setActiveStep] = useState(0)
  const [autoKey, setAutoKey] = useState(0)
  const [progress, setProgress] = useState(0)
  const [puddle, setPuddle] = useState({ opacity: 0, scale: 1 })
  const [verticalId, setVerticalId] = useState(VERTICALS[0]!.id)
  const rafRef = useRef<number | null>(null)
  const startRef = useRef(0)

  const travelMs = 2200

  const runPacket = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
    }
    startRef.current = performance.now()
    setProgress(0)
    setPuddle({ opacity: 0, scale: 1 })

    const tick = (now: number) => {
      const elapsed = now - startRef.current
      const t = Math.min(1, elapsed / travelMs)
      // cubic in-out
      const eased =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      setProgress(eased)

      if (elapsed >= travelMs) {
        const puddleElapsed = elapsed - travelMs
        const puddleT = Math.min(1, puddleElapsed / 700)
        setPuddle({
          opacity: puddleT < 0.1 ? 0.9 : 0.9 * (1 - puddleT),
          scale: 1 + puddleT * 2.4,
        })
        if (puddleT < 1) {
          rafRef.current = requestAnimationFrame(tick)
        }
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((step) => (step + 1) % 4)
    }, 4000)
    return () => clearInterval(timer)
  }, [autoKey])

  useEffect(() => {
    runPacket()
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current)
      }
    }
  }, [activeStep, runPacket])

  const handleStepClick = (stepId: number) => {
    setActiveStep(stepId)
    setAutoKey((key) => key + 1)
  }

  const path = PATHS[activeStep]!
  const packet = interpolatePath(path, progress)
  const accent = STEP_COLOR[activeStep]!
  const active = VERTICALS.find((v) => v.id === verticalId) ?? VERTICALS[0]!

  return (
    <section className="py-20 sm:py-28" id="how-it-works">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="
          mb-4 inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5
        ">
          <p className="
            text-xs font-semibold tracking-widest text-emerald-600 uppercase
            dark:text-emerald-400
          ">
            Evaluate flow
          </p>
        </div>

        <h2 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
          How policy checks work
        </h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          Agents call evaluate before irreversible tools run. Limetry returns allow, deny, or
          approval_required with a signed receipt — then writes a privacy-safe audit record you can
          tail from the CLI or MCP.
        </p>

        <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          <div
            role="tablist"
            aria-label="Evaluate flow steps"
            className="flex flex-wrap gap-1 border-b border-border bg-muted/40 p-1.5"
          >
            {STEPS.map((step) => {
              const isActive = step.id === activeStep
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleStepClick(step.id)}
                  className={`
                    flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs transition-colors
                    ${isActive
                      ? "border border-border bg-background font-semibold text-foreground shadow-sm"
                      : `
                        border border-transparent font-medium text-muted-foreground
                        hover:text-foreground
                      `
                    }`}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{
                      backgroundColor: isActive ? STEP_COLOR[step.id] : "#94a3b8",
                      opacity: isActive ? 1 : 0.45,
                    }}
                  />
                  {step.title}
                </button>
              )
            })}
          </div>

          <div className="
            flex flex-col items-stretch gap-0
            lg:flex-row lg:items-center lg:gap-8 lg:p-6
          ">
            <div className="
              flex flex-1 flex-col justify-start gap-3 p-4
              md:px-6
              lg:justify-center lg:p-0
            ">
              <span
                className="w-fit rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold"
                style={{
                  borderColor: accent,
                  backgroundColor: STEP_BADGE_BG[activeStep],
                  color: accent,
                }}
              >
                {STEPS[activeStep]!.badge}
              </span>
              <h3 className="text-xl font-bold text-foreground md:text-2xl">
                {STEPS[activeStep]!.title}
              </h3>
              <p className="text-xs font-semibold" style={{ color: accent }}>
                {STEPS[activeStep]!.subtitle}
              </p>
              <p className="mt-1 max-w-md text-sm/relaxed text-muted-foreground">
                {STEPS[activeStep]!.description}
              </p>
            </div>

            <div
              className="
                relative mx-auto w-full max-w-[450px] overflow-hidden border-t border-border
                bg-slate-900
                lg:mx-0 lg:w-[450px] lg:shrink-0 lg:rounded-2xl lg:border
              "
              style={{ aspectRatio: "4 / 3" }}
            >
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: "radial-gradient(#ffffff08 1px, transparent 1px)",
                  backgroundSize: "16px 16px",
                }}
              />
              <div className="absolute top-[22%] left-[15%] h-0.5 w-[70%] bg-slate-700" />
              <div className="absolute top-[78%] left-[15%] h-0.5 w-[70%] bg-slate-700" />
              <div className="absolute top-[22%] left-1/2 h-[56%] w-0.5 bg-slate-700" />

              {/* Packet + puddle — explicit translate so nodes stay centered on % coords */}
              <div
                className="pointer-events-none absolute z-30 size-3.5 rounded-full"
                style={{
                  left: `${packet.x}%`,
                  top: `${packet.y}%`,
                  backgroundColor: accent,
                  boxShadow: `0 0 8px ${accent}`,
                  opacity: 0.4 + 0.6 * Math.abs(Math.sin(progress * Math.PI * 4)),
                  transform: "translate(-50%, -50%)",
                }}
              />
              <div
                className="pointer-events-none absolute z-20 size-3.5 rounded-full border-2"
                style={{
                  left: `${packet.x}%`,
                  top: `${packet.y}%`,
                  borderColor: accent,
                  backgroundColor: STEP_BADGE_BG[activeStep],
                  opacity: puddle.opacity,
                  transform: `translate(-50%, -50%) scale(${puddle.scale})`,
                }}
              />

              {/* Hub */}
              <div
                className="
                  absolute z-20 flex size-[72px] flex-col items-center justify-center rounded-full
                  border-2
                "
                style={{
                  left: `${NODE.hub.x}%`,
                  top: `${NODE.hub.y}%`,
                  borderColor: accent,
                  backgroundColor: STEP_BG[activeStep],
                  boxShadow: `0 0 18px ${accent}88`,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <Image
                  src="/limetry-icon.png"
                  alt="Limetry"
                  width={32}
                  height={32}
                  className="size-8 object-contain"
                />
                <span className="mt-0.5 text-[8px] font-bold tracking-wide text-white">
                  Evaluate
                </span>
              </div>

              {NODE_META.map((node, index) => {
                const isActive = NODE_ACTIVE[node.key][activeStep]
                return (
                  <div
                    key={node.key}
                    className="
                      absolute z-10 flex size-[72px] flex-col items-center justify-center
                      rounded-[14px] border-2 bg-slate-950 transition-transform duration-300
                    "
                    style={{
                      left: `${node.pos.x}%`,
                      top: `${node.pos.y}%`,
                      borderColor: isActive ? STEP_COLOR[index] : "#1e293b",
                      boxShadow: isActive ? `0 0 18px ${STEP_COLOR[index]}80` : undefined,
                      transform: `translate(-50%, -50%) scale(${isActive ? 1.12 : 1})`,
                    }}
                  >
                    <Image
                      src={node.icon}
                      alt=""
                      width={40}
                      height={40}
                      className="size-10 rounded-lg object-cover"
                    />
                    <span className="mt-0.5 font-mono text-[9px] text-slate-400">{node.label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="
          mt-6 w-full rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-4
        ">
          <p className="text-sm font-bold text-foreground">What evaluate actually enforces</p>
          <p className="mt-2 text-sm/relaxed text-muted-foreground">
            Limetry does not custody funds or co-sign payments.{" "}
            <span className="font-semibold text-foreground">evaluateAction</span> is a pre-flight
            check: allow, deny, or approval-required, plus a signed receipt. Agents still enforce
            deny. Audit stores a privacy-safe record — policy matching sees the full intent; storage
            does not keep open metadata bags.
          </p>
        </div>

        {/* Decision verticals */}
        <div className="mt-14">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">Use cases</p>
          <h3 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            Every tool call gets an outcome
          </h3>
          <p className="mt-2 max-w-3xl text-muted-foreground">
            The same evaluate path works for any irreversible tool. These loops show allow, deny, or
            wait before the side effect runs.
          </p>

          <div
            role="tablist"
            aria-label="Agent verticals"
            className="
              mx-auto mt-8 flex w-full max-w-xl flex-col flex-row flex-wrap justify-center gap-1
              rounded-xl border border-border bg-muted/40 p-1
            "
          >
            {VERTICALS.map((vertical) => {
              const selected = vertical.id === active.id
              return (
                <button
                  key={vertical.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setVerticalId(vertical.id)}
                  className={`
                    flex-1 rounded-lg px-4 py-2.5 text-sm whitespace-nowrap transition-colors
                    ${selected
                      ? "bg-background font-semibold text-foreground shadow-sm"
                      : "font-medium text-muted-foreground hover:text-foreground"
                    }`}
                >
                  {vertical.label}
                </button>
              )
            })}
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Agent surface: <span className="font-semibold text-foreground">{active.agent}</span>
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {active.cases.map((item) => {
              const style = DECISION_STYLES[item.decision]
              return (
                <article
                  key={item.title}
                  className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-sm"
                >
                  <span
                    className={`w-fit rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.className}
                    `}
                  >
                    {style.label}
                  </span>
                  <h4 className="mt-4 font-bold text-foreground">{item.title}</h4>
                  <p className="mt-2 text-sm/relaxed text-muted-foreground">{item.body}</p>
                </article>
              )
            })}
          </div>

          <div className="mt-10 text-center">
            <Link
              href={active.href}
              className="
                inline-flex items-center gap-2 text-sm font-semibold text-primary
                hover:text-primary/80
              "
            >
              Open the {active.label} example
              <svg className="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
