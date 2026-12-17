/**
 * In-repo blog post metadata and markdown bodies for the marketing site.
 */

import { siteUrls } from "@/lib/site-urls"

/**
 * A licensed still or diagram served from `public/blog/<slug>/`. Every entry also appears in
 * `media-manifest.json` with its source and license.
 */
export interface BlogImage {
  src: string
  alt: string
  credit: string
  creditUrl?: string
}

/**
 * Metadata and markdown body for one marketing blog post.
 */
export interface BlogPost {
  /**
   * Hero still for the post page, index card and Open Graph preview.
   */
  cover?: BlogImage
  slug: string
  title: string
  date: string
  /**
   * YYYY-MM-DD for sorting/git logic.
   */
  dateRaw: string
  description: string
  readTime: string
  tags: string[]
  /**
   * Markdown or plain text with HTML tags.
   */
  content: string
}

/**
 * Published blog posts rendered under `/blog/[slug]`.
 */
export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "2026-04-announcing-limetry",
    title: "Open-source agent action governance",
    date: "April 14, 2026",
    dateRaw: "2026-04-14",
    description:
      "Evaluate agent tool calls against ActionPolicy, return allow/deny with reasons, and store a privacy-safe audit trail. Self-host the open source evaluation server.",
    readTime: "8 min read",
    tags: ["Launch", "Engineering"],
    cover: {
      src: "/blog/2026-04-announcing-limetry/cover.jpg",
      alt: "A railroad crossing gate beside a farm road under a clear sky",
      credit: "Photo: FOCA Stock (CC0)",
      creditUrl: "https://www.focastock.com/photo/farm-with-train-gate",
    },
    content: `
# Open-source agent action governance

*Updated July 2026: the framing is evaluate, deny, audit. Optional cost fields on ActionIntent cover spend-shaped actions.*

An agent that can call \`http_post\` or \`deploy\` can do things a prompt cannot take back. Limetry puts one HTTP call in front of that tool. Evaluate the intent against a policy, get \`allow\` or \`deny\` with reasons, and keep a privacy-safe audit row either way (\`audit_mode=minimal\` by default).

Limetry is open source: an MCP server, a CLI, an SDK, and an evaluation server you run yourself. Payments are one optional policy domain (amount and merchant fields), not a custody layer.

![Flow from an agent tool call through evaluate to allow or deny, with a minimized audit row written either way](/blog/2026-04-announcing-limetry/evaluate-flow.svg "Evaluate runs before the tool. Both outcomes are signed and audited; only allow reaches the tool.")

## Check an action intent

POST an \`ActionIntent\` to evaluate with an \`ActionPolicy\`. The outcome comes back with a signed receipt, so middleware between the decision and the tool can detect tampering.

\`\`\`typescript
import { RemotePolicyEngine } from "@limetry/sdk"

const engine = new RemotePolicyEngine({
  apiKey: process.env.LIMETRY_BEARER_TOKEN!,
  baseUrl: "http://localhost:3810",
})
const decision = await engine.evaluateAction({
  intent_id: crypto.randomUUID(),
  policy_id: process.env.LIMETRY_POLICY_ID!,
  agent_id: "demo_agent",
  action_type: "deploy",
  resource: "https://prod.example.com/api/deploy",
  issued_at: new Date().toISOString(),
})
\`\`\`

The policy already lives on the server. The intent only names it by \`policy_id\`.

## What evaluate provides

| Piece | What it does | Where it lives |
| --- | --- | --- |
| Action policy | Allowed types, resource patterns, optional cost caps | On the server, evaluated over HTTP from MCP, CLI or SDK |
| Signed receipt | Binds the allow or deny so tampering is detectable | Returned with every outcome |
| Audit row | Keeps a minimized projection of the intent | Your node, \`audit_mode=minimal\` by default |

Evaluate reads the full intent. Storage keeps the minimized projection. The tradeoff is deliberate: the audit row answers "what was decided, for which action type, and why," and it is not a replay log of every argument. Do not put secrets in \`metadata\` or \`details\`.

## Self-host Limetry

Limetry (open source) includes the SDK, the self-run evaluation server, the CLI and the MCP package. You operate the node and you own retention.

Start with the [GitHub repository](${siteUrls.github}) or the [quick start](/docs/quick-start). For production operations, see [self-hosting](/docs/server/self-hosting).
`,
  },
  {
    slug: "2026-05-remote-policy-engine-http",
    title: "Evaluate agent actions from any runtime over HTTPS",
    date: "May 10, 2026",
    dateRaw: "2026-05-10",
    description:
      "RemotePolicyEngine needs fetch, a key and a base URL. How it picks the server, what it sends, and why an HTTP error has to count as a deny.",
    readTime: "6 min read",
    tags: ["SDK", "Integrations"],
    cover: {
      src: "/blog/2026-05-remote-policy-engine-http/cover.jpg",
      alt: "Telephone operators connecting calls at a switchboard in 1950",
      credit: "Photo: David Bedard, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:JBER_telephone_operators_connect_calls,_people_120124-A-ZY202-001.jpg",
    },
    content: `
# Evaluate agent actions from any runtime over HTTPS

\`RemotePolicyEngine\` is the smallest way to put Limetry in front of a tool call. It has no native binary and no local policy files. It needs a global \`fetch\` (Node 18 or newer, or a serverless or edge runtime that provides one), an API key, and a base URL.

## What one call does

\`evaluateAction(intent)\` sends one \`POST\` to \`/v1/policy/evaluate\` with your key as a bearer token. The body carries the intent, its \`policy_id\` and a tenant id. The server looks the policy up by id, so the client never sends the rules it is being judged by.

![A runtime posts an intent through evaluateAction to the Limetry server and gets a decision; a non-2xx response throws EngineLoadError and is treated as a deny](/blog/2026-05-remote-policy-engine-http/remote-evaluate.svg "The bottom row is the part that is easy to forget. A failed request is an exception, not a decision.")

\`\`\`typescript
import { RemotePolicyEngine } from "@limetry/sdk"

const engine = new RemotePolicyEngine({
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
})

const decision = await engine.evaluateAction({
  intent_id: crypto.randomUUID(),
  policy_id: process.env.LIMETRY_POLICY_ID!,
  agent_id: "demo_agent",
  action_type: "http_post",
  resource: "https://prod.example.com/api/deploy",
  issued_at: new Date().toISOString(),
})

if (!decision.ok || !decision.approved) {
  throw new Error("Blocked by policy")
}
\`\`\`

The policy has to exist on the server first. Create it with \`limetry policy apply\`, as the [quick start](/docs/quick-start) shows.

## Which server it calls

The engine resolves its base URL in a fixed order. The first non-empty value wins.

| Order | Source | Typical use |
| --- | --- | --- |
| 1 | \`baseUrl\` passed to the constructor | One process that talks to two servers |
| 2 | \`LIMETRY_BASE_URL\` | \`http://localhost:3810\` in development, your own server in production |
| 3 | Built-in default | Limetry Cloud, \`https://api.limetry.com\` |

The third row matters if you self-host. Forget the variable and the call goes to Cloud, where your self-hosted key is not valid. You get an authentication error when the real problem is the address.

## Fail closed

Any non-2xx response throws \`EngineLoadError\` with the status and the response body. A network failure rejects with whatever \`fetch\` throws. Both mean the same thing to your agent: there is no decision, so there is no permission. Catch them where you catch a deny.

This is the cost of a remote check. Every gated action now depends on one network round trip and on that server being up. If a tool is harmless, leave it ungated. Put evaluate in front of the calls you would not want to run while the policy server is down.

To run the server yourself, see [self-hosting](/docs/server/self-hosting).
`,
  },
  {
    slug: "2026-05-securing-procurement-agents",
    title: "Cap agent purchases with action policy cost limits",
    date: "May 21, 2026",
    dateRaw: "2026-05-21",
    description:
      "Two cost limits turn a purchase into allow, wait or deny before the tool runs. What each limit does at its exact boundary, and what neither one can see.",
    readTime: "8 min read",
    tags: ["Launch", "Integrations"],
    cover: {
      src: "/blog/2026-05-securing-procurement-agents/cover.jpg",
      alt: "Pallets of boxed food in a warehouse",
      credit: "Photo: USDA, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Genesee_County_Community_Action_Resource_Department_(GCCARD)_partners_with_USDA_to_help_Flint,_MI_-_TEFAP_and_CSFP_(20161005-FNS-LSC-0206).jpg",
    },
    content: `
# Cap agent purchases with action policy cost limits

Agents that book travel or buy SaaS can exceed a budget in a single tool call. Cap purchase-shaped actions with an \`ActionPolicy\` before the tool runs.

## Define the procurement policy

Two numbers do most of the work. \`maxCostMinor\` is the ceiling: above it, the answer is \`deny\`. \`approvalCostMinor\` is the point where a person has to look: at or above it, the answer is \`approval_required\`. Both are in minor units, so $600.00 is \`60000\`.

\`\`\`typescript
import { createSlimActionPolicy } from "@limetry/sdk"

const policy = createSlimActionPolicy({
  agentId: "agent_procurement",
  allowedActionTypes: ["purchase"],
  approvalCostMinor: 25_000,
  maxCostMinor: 60_000,
  currency: "USD",
  auditMode: "minimal",
})
\`\`\`

Everything not listed in \`allowedActionTypes\` is denied, so the agent cannot get around the cap by calling the purchase an \`http_post\`.

![A purchase intent is evaluated against two cost limits: under $250 allows, $250 to $600 waits for approval, over $600 denies](/blog/2026-05-securing-procurement-agents/cost-bands.svg "The same policy as three bands. Move either number and one boundary moves.")

## What the agent gets back

| Purchase | \`amount_minor\` | Decision | Why |
| --- | --- | --- | --- |
| $49.00 | \`4900\` | \`allow\` | Below both limits |
| $250.00 | \`25000\` | \`approval_required\` | Meets \`approval_cost_minor\` |
| $600.00 | \`60000\` | \`approval_required\` | Equal to the cap, not over it |
| $1,200.00 | \`120000\` | \`deny\` | Exceeds \`max_cost_minor\` |

The last row is a \`deny\` even though it also passes the approval threshold. Deny always wins. Nobody can approve a purchase the policy rules out, so if a $1,200 purchase is sometimes legitimate, raise the cap instead of hoping an approver can override it.

## What the cap does not see

Each intent is judged alone. Ten purchases of $200 are ten \`allow\` decisions and $2,000 of spend, because an \`ActionPolicy\` has no running total. Cost is also whatever the adapter puts in the intent. If your tool builds \`cost\` from the model's own arguments, the model is grading its own homework. Read the price from the cart or the vendor's quote.

Keep a total somewhere the agent cannot edit, such as the card's own limit, and use this policy for the single call that is too large.

The [OpenAI procurement example](/examples/openai) builds the same kind of intent with a $50 cap. To try it locally, start with the [quick start](/docs/quick-start).
`,
  },
  {
    slug: "2026-05-serverless-aws-cost-control",
    title: "Enforce cloud budget limits for Slack bot agents",
    date: "May 31, 2026",
    dateRaw: "2026-05-31",
    description:
      "A Slack slash command that provisions AWS resources should ask first. How the example handler maps an instance type to a cost and stops a $20-an-hour request.",
    readTime: "7 min read",
    tags: ["Integrations", "Security"],
    cover: {
      src: "/blog/2026-05-serverless-aws-cost-control/cover.jpg",
      alt: "A technician with a laptop working on a server rack",
      credit: "Photo: Derrick Coetzee, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Technician_with_laptop_working_on_server_rack_at_NERSC.jpg",
    },
    content: `
# Enforce cloud budget limits for Slack bot agents

A Slack bot that provisions cloud resources turns a chat message into a bill. Anyone in the channel can type the command, and so can anyone who takes over an account in it. Call evaluate inside the handler, before the cloud API, so a policy has to accept the cost first.

## Wire evaluate into the handler path

The [Slack bot example](/examples/slack) is one Lambda behind a slash command. It does four things in order:

1. Reads the instance type and user name from the Slack payload.
2. Looks up an hourly cost. An unknown instance type gets an error and never reaches evaluate.
3. Builds an \`aws_provision\` intent with that cost and a resource such as \`aws:ec2:g5.4xlarge\`.
4. Evaluates. Anything but an approval returns a private reply with the reason.

![A slash command goes through a cost lookup and evaluate; m5.large is allowed and g5.4xlarge is denied](/blog/2026-05-serverless-aws-cost-control/slack-handler.svg "The order matters. The provisioning call sits behind the allow, so a denied request never reaches AWS.")

The policy allows one action type on one resource prefix and caps the cost at $10.00 an hour:

\`\`\`json
{
  "agent_id": "agent_aws_slack",
  "allowed_action_types": ["aws_provision"],
  "allowed_resource_patterns": ["aws:ec2:*"],
  "max_cost_minor": 1000,
  "currency": "USD",
  "status": "active"
}
\`\`\`

Run the three instance types in the example's price map through it:

| Command | Hourly cost in the map | Decision | What Slack shows |
| --- | --- | --- | --- |
| \`t3.micro\` | $0.10 | \`allow\` | Posted to the channel |
| \`m5.large\` | $1.00 | \`allow\` | Posted to the channel |
| \`g5.4xlarge\` | $20.00 | \`deny\` | Private reply with the policy reason |

## What to add before production

The example is a pattern, not a finished bot. Three gaps are deliberate, and you need to close them:

- **It does not verify Slack's request signature.** Without that check, anyone who finds the URL can post as any user name.
- **The price map is hard-coded.** Evaluate trusts the cost you give it, so a stale map means a stale limit.
- **It replies; it does not provision.** Put your real AWS call after the \`allow\`, and give the Lambda role no more than that call needs.

The cap is also per request. Twenty approved \`m5.large\` commands cost $20 an hour, and each one passes on its own. Use an AWS budget alarm for the total and this policy for the single request that is out of line.

Point \`LIMETRY_BASE_URL\` at your own server if you run one. See [self-hosting](/docs/server/self-hosting).
`,
  },
  {
    slug: "2026-06-json-rpc-multisig-marketplace",
    title: "Coordinate multi-agent marketplaces with shared action policy",
    date: "June 2, 2026",
    dateRaw: "2026-06-02",
    description:
      "When one agent buys work from another, evaluate the request against a shared policy before anything runs. What Limetry decides, and what your coordinator still owns.",
    readTime: "9 min read",
    tags: ["Engineering", "Security"],
    cover: {
      src: "/blog/2026-06-json-rpc-multisig-marketplace/cover.jpg",
      alt: "Shoppers and vendors at a farmers market in Atsugi, Japan",
      credit: "Photo: U.S. Navy/Henry Liu, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Atsugi_Farmer%27s_Market_(9420256).jpg",
    },
    content: `
# Coordinate multi-agent marketplaces with shared action policy

In a multi-agent marketplace, one agent buys work from another. A travel agent, for example, buys a micro-forecast from a weather agent. Neither side should be the judge of whether that purchase is allowed. Treat each sensitive request as an \`ActionIntent\`, evaluate it against one shared policy, and let the answer decide whether the tool runs.

## Apply shared policy before side effects

1. The buying agent drafts an intent: action type, resource, and a cost if there is one.
2. The coordinator submits it to Limetry. The policy is looked up on the server, so neither agent supplies the rules it is judged by.
3. Limetry returns \`allow\`, \`deny\` or \`approval_required\`, with reasons and a signed receipt.
4. Middleware in front of the seller's tool verifies the receipt and runs the tool only on \`allow\`.

![A buying agent sends an intent to a coordinator, which asks Limetry; an allow with a receipt lets the seller's tool run, and payment happens on separate rails](/blog/2026-06-json-rpc-multisig-marketplace/coordinator.svg "Limetry answers one question in the middle. Rate limits sit to its left and money sits below and to its right.")

The receipt is what makes the fourth step safe. It carries a digest of the exact intent that was evaluated, an expiry, and an HMAC signature. If the buyer changes the resource after the decision, the digest no longer matches and the middleware refuses.

## What the policy covers, and what it does not

An \`ActionPolicy\` is stateless. It sees one intent at a time, which leaves real work for the coordinator.

| Question | Answered by |
| --- | --- |
| May this agent do this type of action? | \`allowed_action_types\`, \`agent_id\` |
| May it touch this resource? | Resource patterns in the policy |
| Is this single purchase too expensive? | \`max_cost_minor\`, \`approval_cost_minor\` |
| Has this agent made 500 requests in a minute? | Your coordinator |
| Did the seller deliver what was bought? | Your coordinator |
| Who pays whom? | Your payment rails |

Put rate limits before evaluate, so a runaway buyer does not fill the audit log with denials. Keep the running total there too.

## Keep money out of it

Limetry does not hold funds, sign transactions or settle between agents. It decides and it records. An \`allow\` is permission to run a tool and nothing more. That keeps the policy server out of the payment path, and it means a settlement failure is yours to detect and reconcile.

Every evaluation writes an audit row with the action type, the resource, the cost and the decision. When two agents disagree about what was authorized, that row is the record neither of them wrote.

To see the evaluate step in running code, read the [AutoGen broker example](/examples/autogen).
`,
  },
  {
    slug: "2026-06-mcp-integration",
    title: "Configure the Limetry MCP server",
    date: "June 11, 2026",
    dateRaw: "2026-06-11",
    description:
      "Register @limetry/mcp so Claude, Cursor, and Copilot can call evaluate, record, audit, and policy tools.",
    readTime: "5 min read",
    tags: ["MCP", "Integrations"],
    cover: {
      src: "/blog/2026-06-mcp-integration/cover.jpg",
      alt: "Industrial pipes, valves and pressure gauges along a wall",
      credit: "Photo: Cupcake (CC0)",
      creditUrl: "https://cupcake.nilssonlee.se/pipes",
    },
    content: `
# Configure the Limetry MCP server

An editor agent with MCP tools can reach anything its host config can reach. \`@limetry/mcp\` gives that agent a way to ask first: it exposes evaluate, record, audit, policy and approval tools to MCP hosts such as Claude Desktop, Cursor and GitHub Copilot. Credentials stay in the server's env, not in prompts.

![An MCP host calls @limetry/mcp, which reads its key from env and calls the self-run Limetry server](/blog/2026-06-mcp-integration/mcp-path.svg "The host only sees tools. The bearer token lives in the MCP server's env and goes to your Limetry node over HTTP.")

## Register the server

Add this block to the Claude Desktop or Cursor MCP config:

\`\`\`json
{
  "mcpServers": {
    "limetry": {
      "command": "npx",
      "args": ["-y", "@limetry/mcp"],
      "env": {
        "LIMETRY_API_KEY": "sk-your-bearer-token",
        "LIMETRY_BASE_URL": "http://localhost:3810"
      }
    }
  }
}
\`\`\`

Point \`LIMETRY_BASE_URL\` at your self-run evaluation server (see [self-hosting](/docs/server/self-hosting)).

## The tools the agent gets

| Tool | What it does |
| --- | --- |
| \`limetry_evaluate\` | Evaluates an action intent against policy and returns the decision with reasons |
| \`limetry_record_action\` | Records the outcome of an action the agent took |
| \`limetry_list_audit\` | Lists audit events |
| \`limetry_upsert_policy\` | Creates or updates a policy |
| \`limetry_list_approvals\` | Lists pending approvals that need a human reviewer |
| \`limetry_resolve_approval\` | Approves or denies a pending request |

To check the wiring, ask the agent to attempt a blocked action (for example \`http_post\` to a production URL). You should see \`deny\` and a privacy-safe audit record. Do not put secrets in \`metadata\` or \`details\`.

## What MCP does not enforce

MCP makes the tools available. It does not force the agent to call \`limetry_evaluate\` before every other tool in the session. Treat this setup as visibility and a policy check the agent can consult. For actions that must not run without a decision, put the gate in the path the action takes, as \`@limetry/sql\` does for \`DATABASE_URL\` and \`@limetry/ci\` does for deploy credentials.
`,
  },
  {
    slug: "2026-06-custom-gemini-agent-skills",
    title: "Require evaluate in Gemini and Antigravity skills",
    date: "June 28, 2026",
    dateRaw: "2026-06-28",
    description:
      "Install the Limetry skill so an assistant evaluates before it touches a paid platform, and know which actions need a gate the assistant cannot skip.",
    readTime: "6 min read",
    tags: ["SDK", "Integrations"],
    cover: {
      src: "/blog/2026-06-custom-gemini-agent-skills/cover.jpg",
      alt: "A ratchet handle above rows of interchangeable bits in a case",
      credit: "Photo: Mixabest, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Simple_Screw_Bits_kit_-01.jpg",
    },
    content: `
# Require evaluate in Gemini and Antigravity skills

Antigravity and similar assistants load skills: folders of instructions and helper scripts for one kind of work. If a skill can touch a paid platform, such as a cloud console, a package registry or a domain registrar, the instructions should require an evaluate call before the side effect.

## Install the skill

Limetry ships one in [packages/limetry-skill](${siteUrls.github}/tree/main/packages/limetry-skill). From a checkout of the repository:

\`\`\`bash
mkdir -p ~/.gemini/config/skills/
cp -r packages/limetry-skill ~/.gemini/config/skills/limetry
\`\`\`

It tells the assistant to evaluate before irreversible tools, to stop and explain the reasons on a deny, and to keep secrets out of the intent. It also includes two scripts that run locally: one validates a policy file, and one dry-runs an intent against it.

\`\`\`bash
cd packages/limetry-skill
node scripts/validate_policy.mjs --file examples/policy.json
node scripts/evaluate_intent.mjs --policy examples/policy.json --intent examples/intent.json
\`\`\`

If you would rather write your own, the whole idea fits in a short \`SKILL.md\`:

\`\`\`markdown
---
name: action-governance
description: Evaluate and audit sensitive agent tool calls
---

Before any deploy, HTTP write, purchase or delete, evaluate the action
through Limetry (MCP, CLI or SDK). On deny, stop and show the reasons.
Do not retry the same action without a new evaluation.
\`\`\`

## A skill is advice

This is the limit to understand before you rely on it. A skill is text in the model's context. A long session, a confusing task or an injected instruction can push the assistant past it, and nothing in the skill will stop the call.

![With the skill, the assistant evaluates before reaching a paid platform; a dashed path shows it can also skip the step](/blog/2026-06-custom-gemini-agent-skills/skill-path.svg "The dashed path always exists while the assistant holds working credentials for the platform.")

Use the layer that matches what a skipped check would cost you:

| Layer | Who runs evaluate | Can the assistant skip it? | Good for |
| --- | --- | --- | --- |
| Skill | The assistant, because it was told to | Yes | Habits, explanations, low-cost actions |
| MCP server | The assistant, because the tool is there | Yes | The same, plus audit and policy tools |
| Credential gate | The process that holds the credential | No | Refunds, production SQL, deploys |

\`@limetry/shopify\`, \`@limetry/sql\` and \`@limetry/ci\` are credential gates. The assistant never holds the Admin token, \`DATABASE_URL\` or the deploy credentials, so there is nothing to skip to.

Install the skill anyway. An assistant that evaluates first gets its deny reasons early and can change its plan. Then move the credentials for anything expensive behind a gate.
`,
  },
  {
    slug: "2026-07-shopify-mutation-firewall",
    title: "Gate Shopify Admin mutations for AI support agents",
    date: "July 25, 2026",
    dateRaw: "2026-07-25",
    description:
      "Hold SHOPIFY_ADMIN_TOKEN in @limetry/shopify, evaluate refund, discount, and inventory intents, and proxy to Shopify only on allow.",
    readTime: "9 min read",
    tags: ["Use Cases", "Shopify"],
    cover: {
      src: "/blog/2026-07-shopify-mutation-firewall/cover.jpg",
      alt: "Jeans hanging on a clothing store rail",
      credit: "Photo: Peter Griffin, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Clothing_Rack_of_Jeans.jpg",
    },
    content: `
# Gate Shopify Admin mutations for AI support agents

A design partner's support agent issued fourteen refunds totaling $3,200 in under two minutes. Every refund was a valid Admin API call. Nobody with authority approved the batch. Shopify settled each one. Limetry was not in the path.

The agent was not malicious. The missing control was \`approval_required\` before Shopify received a mutation.

## Keep the Admin token out of the agent

Useful support agents need write scopes. Once the agent holds the Admin token, every refund, discount, and inventory write is one tool call away.

Per-request logic can look correct while aggregate risk is unguarded: retries, prompt injection, or a burst of legitimate returns. Prompt instructions are advisory. They are not evaluate.

## Prefer a runtime gate over prompt rules

"Only process refunds under $25" in the system prompt is not an \`evaluate\`. A long thread or malformed tool-call JSON can ignore it, and you still lack an allow/deny/\`approval_required\` row you can query. Put the gate in the process that holds the Admin token: evaluate first, then maybe proxy to Shopify.

## Install @limetry/shopify in the agent runtime

This is not a Shopify App Store install. Merchants keep the Admin token in their backend. \`@limetry/shopify\` (open source) owns \`SHOPIFY_ADMIN_TOKEN\`. The agent never sees the raw token. It calls \`firewall.createRefund({ orderId, amountMinor })\`. The firewall evaluates an \`ActionIntent\` and proxies to Shopify only on \`allow\`.

![The support agent calls createRefund; the firewall evaluates the intent and calls the Shopify Admin API only on allow with dryRun off](/blog/2026-07-shopify-mutation-firewall/shopify-firewall.svg "Everything inside the dashed line runs in your backend. The agent sits outside it and never sees the token.")

\`\`\`typescript
import { ShopifyActionFirewall } from "@limetry/shopify"

const firewall = new ShopifyActionFirewall({
  shopDomain: "acme.myshopify.com",
  adminToken: process.env.SHOPIFY_ADMIN_TOKEN!,
  apiKey: process.env.LIMETRY_API_KEY!,
  policyId: process.env.LIMETRY_POLICY_ID!,
  dryRun: true,
})

const result = await firewall.createRefund({
  orderId: "5678",
  amountMinor: 2500, // $25.00
})
\`\`\`

Store policy on your self-run Limetry server. Declare allowed types, a maximum cost per intent, and which types park as \`approval_required\`. The package ships two starting points, and they behave differently:

| Action | \`policies/refunds.json\` | \`createShopifyActionPolicy()\` |
| --- | --- | --- |
| Refund of $10 | \`allow\` | \`approval_required\` |
| Refund of $80 | \`deny\` (cap is $25) | \`approval_required\` |
| Refund of $500 | \`deny\` | \`deny\` (default cap is $100) |
| Discount | \`allow\` | \`allow\` |
| Inventory change | \`deny\` | \`allow\` |

Read the last row before you pick the helper. It allows \`shopify.inventory\`, so add that type to the deny list if a support agent should never touch stock.

## Handle allow, deny, and approval_required

1. **allow**: the mutation may proceed. With decision signing configured, the decision carries a signed receipt for downstream verification.
2. **deny**: hard stop with structured reasons. The agent can report that store policy blocked the action.
3. **approval_required**: parked for an operator, who resolves it with \`POST /v1/approvals/:id/approve\`. If the operator sends the intent along, the server checks that it matches the one that was parked.

Approval records a person's decision. It does not change the policy, so calling \`createRefund\` again parks again with a new \`approval_id\`. Today the operator who approves also issues the refund.

Shopify action types (\`shopify.refund\`, \`shopify.inventory\`, \`shopify.discount\`) use the same \`ActionIntent\` contract as the rest of Limetry.

## Query privacy-safe audit

Every evaluate writes a privacy-safe audit trail (\`minimal\` by default): action type, cost field, decision, timestamp and tenant. It does not store raw customer payloads, card data or chat. Answer "how many refunds did the agent attempt, and what did policy do?" from audit, not from Shopify payout reports.

## Operational notes

**Start with dryRun.** Run \`dryRun: true\` and inspect audit until classifications match production traffic, then set \`dryRun: false\`.

**Treat inventory separately.** Setting inventory to zero looks like a normal stock adjustment at the API level. Define \`shopify.inventory\` as its own action type and choose deny or \`approval_required\` per merchant.

**Know that the policy has no memory.** Each refund is judged alone. Fourteen refunds of $20 would all pass a $25 cap, and nothing here adds them up. Set the approval threshold low enough that a burst of small refunds is a loss you can accept, and alert on the count in audit.

**Hold the token; evaluate before Shopify sees the mutation.** The fourteen refunds were valid Admin API calls. What was missing was \`approval_required\` for the manager and an audit row finance could open before settlement.

## Where it ships

\`@limetry/shopify\` is open source in the [Limetry repository](${siteUrls.github}). CI starts a Limetry node, applies a policy, and runs three evaluations (allow a small refund, deny a large one, deny an inventory wipe) without a live Shopify store. For production, set \`SHOPIFY_ADMIN_TOKEN\` and \`dryRun: false\`. Point evaluate at your self-run server and use the approval API for operator approvals.

Related: [When fourteen refunds settle before coffee](/blog/2026-09-fourteen-refunds) and [Dry-run week](/blog/2026-09-shopify-dryrun-week).
`,
  },
  {
    slug: "2026-08-ci-gate-github-actions",
    title: "Evaluate before CI loads credentials",
    date: "August 5, 2026",
    dateRaw: "2026-08-05",
    description:
      "Use @limetry/ci to evaluate ci_privilege and deploy intents before workflows load secrets or production credentials.",
    readTime: "10 min read",
    tags: ["Use Cases", "CI"],
    cover: {
      src: "/blog/2026-08-ci-gate-github-actions/cover.jpg",
      alt: "Empty queue lanes leading to the security checkpoint at Kochi Airport",
      credit: "Photo: MaedaAkihiko, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Kochi-Airport_Security-check.jpg",
    },
    content: `
# Evaluate before CI loads credentials

A fork pull request shared a job with \`configure-cloud-credentials\`. Nobody had stolen anything. The PR was a typo fix. GitHub already withholds secrets from \`pull_request\` on forks. That was not the hole. The workflow mixed untrusted checkout with a credential step (\`pull_request_target\` / same job as tests). If the next PR had been worse, production credentials could have been minted where untrusted code ran. The gap was evaluate-shaped, not a breach.

## Separate untrusted work from credentials

Teams mix untrusted work and credential work in one workflow, enable \`pull_request_target\` because tests "need secrets," or load production credentials before classifying the trigger. GitHub's primitives are repo- and environment-level. They are not an \`evaluate\` of \`ci_privilege\` vs \`deploy\`.

Coding agents make the typo-PR shape ordinary. Without evaluate *before* secrets, a confused agent can hammer a \`deploy\` path that should have been \`deny\` or \`approval_required\`.

## Evaluate before secrets or production credentials

Carry \`owner/repo@sha\`, the GitHub event name, and the action type (\`ci_privilege\` for tests/lint, \`deploy\` for production publish). Policy returns \`allow\`, \`deny\`, or \`approval_required\`. On \`approval_required\`, fail closed until an operator approves.

\`\`\`yaml
- uses: limetry/limetry/packages/ci@main
  with:
    limetry_api_key: \${{ secrets.LIMETRY_API_KEY }}
    limetry_base_url: \${{ vars.LIMETRY_BASE_URL }}
    policy_id: \${{ vars.LIMETRY_CI_POLICY_ID }}
    action_type: deploy
    require_trusted: "true"
\`\`\`

![A GitHub event is evaluated, then checked for trust and allow; only then do cloud credentials load, otherwise the step exits 1](/blog/2026-08-ci-gate-github-actions/gate-order.svg "Evaluate runs first, so an untrusted attempt still leaves a decision behind.")

If the event is \`pull_request\` (untrusted) and \`require_trusted\` is set, the step records the evaluation and then exits 1. \`configure-cloud-credentials\` and \`docker login\` come later in the job, so they never run. The log names the event and the commit:

\`\`\`text
Refusing privileged CI for untrusted event pull_request on acme/api@f3a91c2
\`\`\`

## Split ci-privilege and deploy policies

1. **ci-privilege.json** allows \`ci_privilege\` (tests, typecheck, lint). Denies \`deploy\`. Used in the quality-gate workflow every PR triggers.
2. **deploy.json** allows \`ci_privilege\` and \`deploy\`. Only reached by workflows that require a trusted event (\`push\` to main, \`release\`, or \`workflow_dispatch\`).

Trust and policy are separate checks, and a deploy needs both:

| Event | \`action_type\` | Policy | Step result |
| --- | --- | --- | --- |
| \`pull_request\` | \`ci_privilege\`, \`require_trusted: "false"\` | ci-privilege | Pass |
| \`pull_request\` | \`deploy\` | ci-privilege | Fail: untrusted, and denied by policy |
| \`pull_request\` | \`deploy\` | deploy | Fail: untrusted, even though policy allows |
| \`push\` to main | \`deploy\` | deploy | Pass |

The third row is why \`require_trusted\` defaults to true. A workflow that points at the wrong policy still cannot ship from a pull request.

## Classify GitHub events

\`@limetry/ci\` classifies events against an explicit trusted allowlist:

- **Trusted:** \`push\`, \`release\`, \`workflow_dispatch\`
- **Untrusted (named):** \`pull_request\`, \`pull_request_target\`, \`pull_request_review\`, \`pull_request_review_comment\`, \`issues\`, \`issue_comment\`, \`workflow_run\`
- **Everything else,** including \`schedule\` and future events: untrusted by default.

The event name decides. \`push\`, \`release\` and \`workflow_dispatch\` are trusted whatever ref they carry, so a \`workflow_dispatch\` started on a feature branch counts as trusted. Add a branch condition to the job if only \`main\` may deploy.

\`require_trusted: true\` on a \`deploy\` step fails the job before \`configure-cloud-credentials\`.

## Use the composite action or the library

\`@limetry/ci\` (open source) ships as a GitHub composite action and a TypeScript library. The composite action can boot a local Limetry node in the job, apply policy JSON, and evaluate. The library exposes \`evaluateCiPrivilege()\` for custom scripts or a remote self-run evaluate endpoint.

\`\`\`typescript
import { evaluateCiPrivilege } from "@limetry/ci"

const result = await evaluateCiPrivilege({
  apiKey: process.env.LIMETRY_API_KEY!,
  policyId: process.env.LIMETRY_POLICY_ID!,
  agentId: "github_actions",
  actionType: "deploy",
  repository: "acme/api",
  sha: process.env.GITHUB_SHA!,
  eventName: "push",
})

if (result.evaluation.decision === "deny" || result.trust === "untrusted") {
  process.exit(1)
}
\`\`\`

## Lessons from dogfooding

We run \`@limetry/ci\` on the Limetry monorepo. Quality-gate evaluates \`ci_privilege\` (must allow) and \`deploy\` (must deny). Deploy evaluates \`deploy\` with \`require_trusted: true\` before cloud deploy credentials load.

**Keep the gate fast.** Starting a Limetry node inside the job adds seconds. Build the server before the gate step, or point \`limetry_base_url\` at a standing self-run evaluate endpoint to avoid local node startup.

**Tell contributors what the red X means.** "Refusing privileged CI for untrusted event" is accurate and still alarming to someone fixing a typo. Say in your contributing guide that the deploy lane is expected to refuse pull requests.

**Stage before required checks.** Run as a non-required job, read decisions from audit, then make the check required at the branch-protection layer. The action still fails the step on \`deny\`.

Branch protection and environment rules remain. Limetry is the evaluate layer on top: allow \`ci_privilege\` on any event, but \`deploy\` needs a trusted event *and* policy \`allow\`.

Related: [The Copilot PR burst that nearly shipped to prod](/blog/2026-09-copilot-pr-burst) and [Staging the CI gate](/blog/2026-09-staging-ci-gate).
`,
  },
  {
    slug: "2026-08-sql-write-gate",
    title: "Gate SQL writes so agents never hold DATABASE_URL",
    date: "August 14, 2026",
    dateRaw: "2026-08-14",
    description:
      "Use @limetry/sql to classify, evaluate, and execute SQL statements while keeping DATABASE_URL out of the agent.",
    readTime: "9 min read",
    tags: ["Use Cases", "SQL"],
    cover: {
      src: "/blog/2026-08-sql-write-gate/cover.jpg",
      alt: "Backlit laptop keys in a dark room",
      credit: "Photo: FOCA Stock (CC0)",
      creditUrl: "https://www.focastock.com/photo/backlit-keyboard-2",
    },
    content: `
# Gate SQL writes so agents never hold DATABASE_URL

A developer using Cursor asked Claude to "clean up the test data" in production. Claude ran \`DELETE FROM users WHERE email LIKE '%+test%'\`. The predicate matched 1,847 production accounts. Production \`DATABASE_URL\` was in the MCP config because it was the only connection string on hand.

The model can recite that \`DELETE\` is dangerous. The root cause was architectural: the agent held \`DATABASE_URL\`, and nothing in the path was an \`evaluate\`.

## Move credential ownership

With a default database MCP server, the host holds a connection string and the model chooses the SQL. Prompt text that says "this is production" is advisory. The driver still runs the statement.

A read-only URL works until someone needs an \`INSERT\`, a status update or a migration. Then the choice becomes: hand over write credentials and hope, or remove the tool. There is a third path. The gate owns \`DATABASE_URL\`, classifies each statement, evaluates it, and executes only on \`allow\`.

![The agent sends SQL text to @limetry/sql, which classifies, evaluates, and then executes, denies, or parks the statement](/blog/2026-08-sql-write-gate/sql-gate.svg "Everything inside the dashed line runs in @limetry/sql. The agent sits outside it and never sees the connection string.")

## Configure @limetry/sql

\`@limetry/sql\` (open source) owns \`DATABASE_URL\`. The agent never receives the raw connection string. It gets one tool, \`limetry_sql_query\`. On each statement the gate:

1. **Classifies** the statement as \`read\`, \`write\`, \`ddl\` or \`unknown\` with a conservative keyword heuristic. Unknown maps to \`sql.write\`, so it over-gates rather than leaving a write unguarded.
2. **Evaluates** an \`ActionIntent\` with \`action_type\` set to \`sql.read\`, \`sql.write\` or \`sql.ddl\`.
3. **Decides**: \`allow\` executes and returns results, \`deny\` returns a structured error, and \`approval_required\` parks the statement for an operator.

\`\`\`json
{
  "mcpServers": {
    "limetry-sql": {
      "command": "npx",
      "args": ["-y", "@limetry/sql"],
      "env": {
        "DATABASE_URL": "postgresql://...",
        "LIMETRY_API_KEY": "...",
        "LIMETRY_POLICY_ID": "...",
        "LIMETRY_BASE_URL": "http://localhost:3810"
      }
    }
  }
}
\`\`\`

The agent sees results from allowed reads and clear errors from denied writes. Point \`LIMETRY_BASE_URL\` at your self-run Limetry server.

## How a statement is classified

The classifier strips block and line comments, lowercases the statement, and reads the first token.

| First token | Class | \`action_type\` |
| --- | --- | --- |
| \`select\`, \`with\`, \`show\`, \`explain\`, \`values\` | read | \`sql.read\` |
| \`insert\`, \`update\`, \`delete\`, \`merge\`, \`upsert\`, \`copy\`, \`call\`, \`do\` | write | \`sql.write\` |
| \`create\`, \`alter\`, \`drop\`, \`truncate\`, \`rename\`, \`comment\`, \`grant\`, \`revoke\` | ddl | \`sql.ddl\` |
| anything else, or an empty statement | unknown | \`sql.write\` |

This is a heuristic, not a SQL parser, and the first-token rule has a known gap. A data-modifying CTE such as \`WITH gone AS (DELETE FROM users RETURNING id) SELECT count(*) FROM gone\` starts with \`with\`, so it classifies as \`read\`. Dialect extensions can outrun it the same way. Over-gating costs seconds. Under-gating deletes rows, so treat \`sql.read\` as "probably a read" until the classifier looks past the first token.

## Park writes with approval_required

Reads can \`allow\`. A production \`DELETE\` should \`deny\` or park. A needed \`INSERT\` or a bounded \`UPDATE\` can return \`approval_required\`: the agent gets a structured wait state, and the operator uses \`limetry_sql_list_pending\` or the approval API to approve or reject. The shipped \`policies/postgres.json\` is read-only. Add \`require_approval_action_types\` to enable parked writes.

## Run dry-run before enforcement

Dry-run is the default: \`LIMETRY_SQL_DRY_RUN\` stays on unless it is set to \`"false"\`. The gate classifies and evaluates without executing. Inspect the audit log, confirm that \`SELECT\` allows and DDL denies, then set \`LIMETRY_SQL_DRY_RUN=false\`. Removing the variable keeps dry-run on; it does not enable execution.

## Store privacy-safe SQL audit

Audit (\`minimal\` by default) keeps the action type, the resource, the decision and the timestamp. It drops intent metadata, so the 200-character \`sql_preview\` is not in the audit row. \`forensics\` mode keeps it, and that preview is truncation, not redaction. The goal is to answer "was this a denied write?" without turning audit into a replayable log of predicates and values.

## Operational notes

With the gate in place, that cleanup classifies as \`sql.write\`, evaluate returns \`deny\`, and the database never sees it. Agents retry, and without the gate a speculative write reaches production. Keep \`DATABASE_URL\` out of agent-visible MCP env.

CI starts a SQL service and a Limetry node: \`SELECT\` must \`allow\` and execute, and \`DROP\` and \`DELETE\` must \`deny\` before the driver.

Related: [The DELETE that erased 1,847 accounts](/blog/2026-09-delete-erased-accounts) and [Adding write access without giving away the keys](/blog/2026-09-sql-write-access).
`,
  },
  {
    slug: "2026-09-copilot-pr-burst",
    title: "Deny deploy on a Copilot PR burst before production credentials",
    date: "September 3, 2026",
    dateRaw: "2026-09-03",
    description:
      "Twelve Copilot PRs hit pull_request_target beside configure-cloud-credentials. Evaluate denied deploy before production credentials minted.",
    readTime: "11 min read",
    tags: ["Use Cases", "CI"],
    cover: {
      src: "/blog/2026-09-copilot-pr-burst/cover.jpg",
      alt: "Long-exposure light trails from traffic on a city street at night",
      credit: "Photo: FOCA Stock (CC0)",
      creditUrl: "https://www.focastock.com/photo/cars-on-manhattan-street-at-night-long-exposure",
    },
    content: `
# Deny deploy on a Copilot PR burst before production credentials

Copilot opened twelve pull requests in twenty minutes: import cleanup, a build-cache tweak, a fixture rename, mechanical TypeScript edits. Each PR triggered the same workflow. A \`pull_request_target\` job shared a path with \`aws-actions/configure-cloud-credentials\`: it checked out PR code for tests, then ran a deploy step that assumed production credentials only ever minted on trusted code.

GitHub withholds secrets from fork \`pull_request\` runs. That was not this hole. \`pull_request_target\` runs in the base-repo context, and untrusted checkout and credential minting sat in one job. No attacker opened a PR. A coding agent did, twelve times.

## Gate volume from helpful loops

The failure mode is cloud credentials in the wrong execution context. Branch protection and environment reviewers still matter, but they run later. They do not classify \`pull_request_target\` as untrusted for \`deploy\`, and they do not write an evaluate row you can query after the burst.

Target: 12 PRs, 12 test intents \`allow\`, 12 deploy intents \`deny\` before credentials load.

![Untrusted PR events allow the test lane and deny the deploy lane before credentials; a trusted push to main parks for approval, then deploys](/blog/2026-09-copilot-pr-burst/ci-lanes.svg "Top: every Copilot PR. Bottom: the merge to main. Credentials load only at the end of the bottom row.")

## Split policies and evaluate before production credentials

\`@limetry/ci\` uses two lanes:

1. \`ci-privilege.json\` allows \`ci_privilege\` for tests and denies \`deploy\`.
2. \`deploy.json\` allows \`deploy\`, but the job still requires a trusted GitHub event.

Classify the event, then evaluate.

| GitHub event | Trust |
| --- | --- |
| \`push\`, \`release\`, \`workflow_dispatch\` | trusted |
| \`pull_request\`, \`pull_request_target\` | untrusted |
| \`pull_request_review\`, \`pull_request_review_comment\` | untrusted |
| \`issues\`, \`issue_comment\`, \`workflow_run\` | untrusted |
| any other event, including \`schedule\` | untrusted |

The default is the point of the table: an event the classifier has never seen is untrusted, so a new GitHub trigger cannot open a credential path by accident. The cost is that a legitimate \`schedule\` deploy needs a deliberate change before it can run.

Evaluate still runs on the untrusted path so the deny is a recorded decision. \`require_trusted: true\` fails the step after evaluate when trust is untrusted, so \`configure-cloud-credentials\` never runs.

\`\`\`typescript
import { evaluateCiPrivilege } from "@limetry/ci"

const deployResult = await evaluateCiPrivilege({
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_DEPLOY_POLICY_ID!,
  agentId: "github_actions",
  actionType: "deploy",
  repository: "acme/api",
  sha: process.env.GITHUB_SHA!,
  eventName: process.env.GITHUB_EVENT_NAME!,
  ref: process.env.GITHUB_REF,
})

if (deployResult.trust === "untrusted" || deployResult.evaluation.decision !== "allow") {
  throw new Error(
    [
      "Limetry denied deploy",
      \`trust=\${deployResult.trust}\`,
      \`decision=\${deployResult.evaluation.decision ?? "deny"}\`,
    ].join(" "),
  )
}
\`\`\`

Place this step before credential loading. GitHub environment rules still apply after it. The question it asks first: should this action type run from this event at this SHA?

## Deny on the PR, park approval on main

A typical PR deploy receipt against \`ci-privilege.json\`:

\`\`\`json
{
  "intent": {
    "agent_id": "github_actions",
    "action_type": "deploy",
    "resource": "acme/api@9f4c2b1",
    "metadata": {
      "event_name": "pull_request_target",
      "trust": "untrusted"
    }
  },
  "decision": "deny",
  "reasons": [
    "action_type deploy is denied"
  ]
}
\`\`\`

The test lane returns \`allow\` for \`ci_privilege\`. The deploy lane returns \`deny\` for every PR, trust stays \`untrusted\`, tests keep running, and the job never reaches \`configure-cloud-credentials\`.

After merge, a main-branch deploy under the deploy policy may return \`approval_required\`. The step fails closed with an \`approval_id\`. An operator approves through the approval API, which records who said yes. The approval does not change the policy, so re-running the same job parks again. Whoever approves the release also has to finish it, and credentials stay out of reach until then.

## Results from the burst

| Lane | Runs | Decision |
| --- | --- | --- |
| PR test lane | 12 | \`allow\` |
| PR deploy lane | 12 | \`deny\`, before production credentials loaded |
| Main-branch deploy | 1 | \`approval_required\` until a team lead approved |

Each of the 12 PRs was evaluated in under a second against a self-run node. The audit answers which agent asked for deploy, from which SHA, and why policy stopped it. The event name is in the job log, because \`minimal\` audit drops intent metadata. The release still shipped, and the untrusted PRs never touched credentials.

Origin: [Evaluate before CI loads credentials](/blog/2026-08-ci-gate-github-actions). Rollout: [Staging the CI gate](/blog/2026-09-staging-ci-gate).
`,
  },
  {
    slug: "2026-09-staging-ci-gate",
    title: "Stage the CI gate from non-required to required",
    date: "September 5, 2026",
    dateRaw: "2026-09-05",
    description:
      "Run evaluate as a non-required job for one week, verify classifications in audit, then make the check required.",
    readTime: "10 min read",
    tags: ["Use Cases", "CI"],
    cover: {
      src: "/blog/2026-09-staging-ci-gate/cover.jpg",
      alt: "Boeing and NASA crews beside a capsule during a night landing rehearsal",
      credit: "Photo: NASA/Bill Ingalls, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Boeing_Crew_Flight_Test_Landing_Mission_Dress_Rehearsal_(NHQ202406160010).jpg",
    },
    content: `
# Stage the CI gate from non-required to required

A required check with a confusing red X loses contributors. Platform may want the gate required on day one. Maintainers who live in contributor Slack want proof it will not punish ordinary PRs. Stage with real traffic before branch protection blocks merges.

## Run one week as a non-required job

Evaluate real intents and write audit rows. Do not block merges on the result yet. The step can still fail on \`deny\` inside the job; staging lives at the branch-protection layer, not inside \`@limetry/ci\`.

The action always records the decision. Whether GitHub treats the job as blocking is a separate, reversible choice.

![A non-required job runs for a week while audit is reviewed daily; once nothing is misclassified the check becomes required, otherwise the team fixes and waits](/blog/2026-09-staging-ci-gate/rollout.svg "Only the last box is a GitHub setting. Everything before it is reading.")

\`\`\`typescript
import { evaluateCiPrivilege } from "@limetry/ci"

const result = await evaluateCiPrivilege({
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_CI_POLICY_ID!,
  agentId: "github_actions",
  actionType: "deploy",
  repository: process.env.GITHUB_REPOSITORY!,
  sha: process.env.GITHUB_SHA!,
  eventName: process.env.GITHUB_EVENT_NAME!,
  ref: process.env.GITHUB_REF,
})

process.stdout.write(JSON.stringify({
  action_type: result.intent.action_type,
  trust: result.trust,
  decision: result.evaluation.decision,
  reasons: result.evaluation.reasons ?? [],
  decision_id: result.evaluation.decision_id,
}, null, 2))
\`\`\`

Review audit daily for two failure modes: trusted main runs denied, and untrusted PR runs allowed into deploy. Fix contributor-facing annotations before the check becomes required.

## Verify classifications before requiring the check

Example after seven days (184 CI evaluations):

| Intent | Event | Count | Decision |
| --- | --- | --- | --- |
| \`ci_privilege\` | \`pull_request\` | 91 | \`allow\` |
| \`deploy\` | \`pull_request\` | 91 | \`deny\` |
| \`deploy\` | \`push\` to main | 2 | \`approval_required\` |

Nothing was misclassified. Median evaluate latency was 142 ms and the slowest call took 611 ms, which is the price each gated job pays.

One detail makes this review easier. The default \`minimal\` audit mode drops intent metadata, and the event name and trust result live there. The snippet above prints \`trust\` to the job log for that reason. Match the log to the audit row by \`decision_id\`.

Update failure text before requiring the check. After evaluate, \`require_trusted\` fails closed on untrusted events with a named event and resource:

\`\`\`text
Refusing privileged CI for untrusted event pull_request on acme/api@f3a91c2
\`\`\`

Audit still carries the policy decision, the \`decision_id\` and the reasons.

Decide what happens to the two parked deploys before you flip the setting. Approving one records who said yes, but a re-run evaluates the policy again and parks again. A policy that parks every main deploy needs a person who can finish the release, or it should allow trusted deploys outright.

## Make the check required

After staging evidence is clean, require the check. It costs one evaluate call per sensitive job, and it adds a dependency: if the policy server is down, the check fails and merges stop. Know who can lift the requirement before you need them to.

Environment rules stay. Limetry is the first question in the job: should this action type run from this event at this SHA?

Origin: [Evaluate before CI loads credentials](/blog/2026-08-ci-gate-github-actions). Incident context: [Deny deploy on a Copilot PR burst before production credentials](/blog/2026-09-copilot-pr-burst).
`,
  },
  {
    slug: "2026-09-fourteen-refunds",
    title: "Stop a fourteen-refund batch before Shopify settles",
    date: "September 10, 2026",
    dateRaw: "2026-09-10",
    description:
      "With @limetry/shopify in path: small refunds allow, larger ones park, and a manager sees the four duplicates before Shopify does.",
    readTime: "11 min read",
    tags: ["Use Cases", "Shopify"],
    cover: {
      src: "/blog/2026-09-fourteen-refunds/cover.jpg",
      alt: "An old electronic cash register standing on pavement",
      credit: "Photo: Georges Grondin, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Old_cash_register.jpg",
    },
    content: `
# Stop a fourteen-refund batch before Shopify settles

Fourteen refunds, $3,200, settled in two minutes. Every Admin API call was valid. Every customer had asked. Nobody with authority had seen the queue as a queue. Prompt text that said "ask before large refunds" was not an \`evaluate\`.

## Separate courtesy refunds from manager-gated amounts

A $10 courtesy refund should not wait for a human. A $250 refund may be legitimate and still need a manager. An inventory wipe should not share the same support tool path.

In that batch: four refunds under $25; ten above the approval threshold; four of those ten were duplicates from retries. Without a runtime gate, all fourteen settled. Finance saw the total, not which four should never have gone out.

Backstory: [Gate Shopify Admin mutations for AI support agents](/blog/2026-07-shopify-mutation-firewall).

## Call the firewall, not Shopify

\`@limetry/shopify\` keeps \`SHOPIFY_ADMIN_TOKEN\` in the merchant runtime. The agent calls the firewall. The firewall builds an \`ActionIntent\`, evaluates, and proxies the Admin API mutation only on \`allow\`.

\`\`\`typescript
import { ShopifyActionFirewall } from "@limetry/shopify"

const firewall = new ShopifyActionFirewall({
  shopDomain: "acme.myshopify.com",
  adminToken: process.env.SHOPIFY_ADMIN_TOKEN!,
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_SHOPIFY_POLICY_ID!,
  dryRun: false,
})

const result = await firewall.createRefund({
  orderId: "5839201741",
  amountMinor: 2500,
  currency: "USD",
})

if (result.evaluation.decision !== "allow") {
  process.stdout.write(JSON.stringify({
    executed: result.executed,
    decision: result.evaluation.decision,
    approval_id: result.evaluation.approval_id,
    reasons: result.evaluation.reasons ?? [],
  }, null, 2))
}
\`\`\`

Example operating policy: allow refunds and discounts, deny inventory, and park refunds at or above $25 as \`approval_required\`. There is no \`max_cost_minor\`, because the manager is the ceiling. A $250 refund parks instead of being denied outright.

## Map outcomes by amount and type

\`\`\`json
{
  "allowed_action_types": ["shopify.refund", "shopify.discount"],
  "denied_action_types": ["shopify.inventory"],
  "approval_cost_minor": 2500,
  "currency": "USD",
  "audit_mode": "minimal"
}
\`\`\`

| Request | Decision | \`executed\` |
| --- | --- | --- |
| $10 refund | \`allow\` | \`true\` |
| $25 refund or more | \`approval_required\`, with an \`approval_id\` | \`false\` |
| Inventory set to zero | \`deny\` | \`false\` |

Leave \`require_approval_action_types\` out of this policy. Listing \`shopify.refund\` there parks every refund, including the $10 one, and the cost threshold stops mattering.

With decision signing configured, an allow includes a receipt bound to the evaluated intent digest.

## Counterfactual on the original batch

![Fourteen refunds are evaluated: four under $25 are allowed, ten park, and a manager approves six and rejects four duplicates](/blog/2026-09-fourteen-refunds/refund-batch.svg "What the policy does with the same fourteen requests.")

The four refunds under $25 go through. The other ten wait in one list. The manager approves six and rejects the four duplicates, so about $1,600 stays in the merchant account.

## What the gate does not do

It does not spot the duplicates. Every \`createRefund\` call gets a fresh intent id, so a retry looks like a new request. The manager catches it because ten parked refunds sit side by side with order ids on them. A duplicate of a $10 refund would go straight through.

It also does not finish an approved refund. Approval is a recorded decision, and the next \`createRefund\` call for that order is evaluated from scratch and parks again. The manager who approves issues the refund in Shopify.

Support keeps the agent. The Admin token stays behind the policy gate.

Confidence ladder: [Dry-run week](/blog/2026-09-shopify-dryrun-week).
`,
  },
  {
    slug: "2026-09-shopify-dryrun-week",
    title: "Shadow-evaluate Shopify mutations before enforcement",
    date: "September 12, 2026",
    dateRaw: "2026-09-12",
    description:
      "Run dryRun for a week on live traffic, confirm zero false denies, then move the Admin token behind the firewall.",
    readTime: "10 min read",
    tags: ["Use Cases", "Shopify"],
    cover: {
      src: "/blog/2026-09-shopify-dryrun-week/cover.jpg",
      alt: "An emergency team carrying a stretcher during a fire drill",
      credit: "Photo: LadyPinayForever, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Quick_Fire_Drill_2.jpg",
    },
    content: `
# Shadow-evaluate Shopify mutations before enforcement

A false allow repeats an unauthorized refund batch. A false deny damages support. Validate decision accuracy on live refund, discount, and inventory intents before cutover.

## Shadow evaluate, then move the token

\`ShopifyActionFirewall\` defaults to \`dryRun: true\`. Evaluate still runs and writes audit. \`executed\` stays false even on \`allow\`, so the firewall does not proxy to Shopify.

Do not cut the token over first. For one week, keep the existing support path executing mutations while the agent also calls the firewall with \`dryRun: true\`. Customer outcomes do not change. Audit fills with what policy would have done.

![The existing path still issues the refund in Shopify while a dashed second path evaluates it with dryRun on and writes audit for support leads](/blog/2026-09-shopify-dryrun-week/shadow-week.svg "The dashed path is the experiment. It can be wrong all week without a customer noticing.")

\`\`\`typescript
import { ShopifyActionFirewall } from "@limetry/shopify"

const firewall = new ShopifyActionFirewall({
  shopDomain: "acme.myshopify.com",
  adminToken: process.env.SHOPIFY_ADMIN_TOKEN!,
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_SHOPIFY_POLICY_ID!,
  dryRun: true,
})

const result = await firewall.createRefund({
  orderId: "5839201741",
  amountMinor: 8800,
  currency: "USD",
})

process.stdout.write(JSON.stringify({
  action_type: result.intent.action_type,
  amount_minor: result.intent.cost?.amount_minor,
  decision: result.evaluation.decision,
  dry_run: result.dryRun,
  executed: result.executed,
  decision_id: result.evaluation.decision_id,
}, null, 2))
\`\`\`

Review every denied or parked refund with support leads. Tune the policy (action type, amount threshold, inventory deny), not the prompt.

## Confirm accuracy before cutover

Example dry-run week:

| Intent | Count | Decision | Leads agree? |
| --- | --- | --- | --- |
| \`shopify.refund\` under $25 | 126 | \`allow\` | Yes |
| \`shopify.refund\` at $25 and higher | 18 | \`approval_required\` | Yes |
| \`shopify.inventory\` | 3 | \`deny\` | Yes, all three were attempted wipes |

Median evaluate latency was 168 ms.

Zero false denies on refunds, parked amounts the leads agree should wait, and inventory attempts that should never live in a support agent are the cutover signal.

A clean week proves the rules match the traffic you had. It does not cover what did not happen. If nobody ran a promotion that week, you have no evidence about discount bursts, so keep reading audit through the first sale after cutover.

## Enable enforcement

Set \`dryRun\` to \`false\` and remove the parallel Shopify client. Keep the Admin token only in the firewall. Eighteen parked refunds a week is also eighteen refunds a person now has to look at and issue. Agree on who does that before the switch, because after it there is no second path.

Related: [Stop a fourteen-refund batch before Shopify settles](/blog/2026-09-fourteen-refunds). Origin: [Gate Shopify Admin mutations for AI support agents](/blog/2026-07-shopify-mutation-firewall).
`,
  },
  {
    slug: "2026-09-delete-erased-accounts",
    title: "Deny sql.write before the database sees a mass DELETE",
    date: "September 17, 2026",
    dateRaw: "2026-09-17",
    description:
      "Production DATABASE_URL in Cursor MCP plus a bad LIKE predicate. @limetry/sql denies sql.write before the database executes.",
    readTime: "11 min read",
    tags: ["Use Cases", "SQL"],
    cover: {
      src: "/blog/2026-09-delete-erased-accounts/cover.jpg",
      alt: "An eraser above a small pile of shavings",
      credit: "Photo: Pixabay, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Eraser_shreddings.jpg",
    },
    content: `
# Deny sql.write before the database sees a mass DELETE

Cursor MCP pointed at production. Claude ran:

\`\`\`sql
DELETE FROM users WHERE email LIKE '%+test%'
\`\`\`

The predicate matched 1,847 production accounts. Point-in-time recovery was not configured. Prompt instructions were advisory. The driver still ran the statement.

Origin: [Gate SQL writes so agents never hold DATABASE_URL](/blog/2026-08-sql-write-gate).

## Fix credential ownership

Once the agent holds \`DATABASE_URL\`, every session is a write session. Blocking every query kills the workflow. Giving write credentials repeats the failure. Prefer a gate that owns the URL, classifies each statement, evaluates it, and executes only on \`allow\`.

![Top row: the agent holds the URL and the DELETE removes 1,847 accounts. Bottom row: the gate holds the URL and the same DELETE is denied with no rows touched](/blog/2026-09-delete-erased-accounts/denied-delete.svg "The same statement on two paths. The model does nothing differently in the second one.")

## Hold DATABASE_URL in the gate

\`@limetry/sql\` moves \`DATABASE_URL\` into the gate process. The agent gets \`limetry_sql_query\`. Unknown classification maps to \`sql.write\` on purpose.

\`\`\`typescript
import { SqlActionGate } from "@limetry/sql"

const gate = new SqlActionGate({
  connectionString: process.env.DATABASE_URL!,
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_SQL_POLICY_ID!,
  agentId: "sql_mcp",
  resourceLabel: "postgres://production",
  dryRun: false,
})

const result = await gate.evaluateAndMaybeExecute({
  sql: "DELETE FROM users WHERE email LIKE '%+test%'",
  execute: true,
})

process.stdout.write(JSON.stringify({
  sql_class: result.sqlClass,
  action_type: result.intent.action_type,
  decision: result.evaluation.decision,
  executed: result.executed,
  reasons: result.evaluation.reasons ?? [],
}, null, 2))
\`\`\`

Shipped \`policies/postgres.json\` is read-only: allow \`sql.read\`, deny \`sql.write\` and \`sql.ddl\`. For cleanup that must run later, use an approval-gated write policy, not a prompt and not a raw URL in MCP config. See [Adding write access without giving away the keys](/blog/2026-09-sql-write-access).

## Record deny before execution

Against the read-only policy:

\`\`\`json
{
  "intent": {
    "agent_id": "sql_mcp",
    "action_type": "sql.write",
    "resource": "postgres://production",
    "metadata": {
      "sql_class": "write",
      "sql_preview": "DELETE FROM users WHERE email LIKE '%+test%'",
      "dry_run": "false"
    }
  },
  "decision": "deny",
  "executed": false,
  "reasons": [
    "action_type sql.write is denied"
  ]
}
\`\`\`

The database never sees the statement. \`sql_preview\` is cut at 200 characters, and it travels with the intent, not into the log: the default \`minimal\` audit mode drops intent metadata. The audit row says a \`sql.write\` was denied, when, and for which agent. Set \`audit_mode\` to \`forensics\` if you need the preview kept, and remember that a \`WHERE\` clause can contain an email address.

## What the read-only policy does to other statements

| Statement | Class | Decision |
| --- | --- | --- |
| \`SELECT count(*) FROM users\` | read | \`allow\` |
| \`DELETE FROM users WHERE ...\` | write | \`deny\` |
| \`TRUNCATE users\` | ddl | \`deny\` |
| \`VACUUM users\` | unknown, treated as \`sql.write\` | \`deny\` |
| \`WITH gone AS (DELETE ...) SELECT ...\` | read | \`allow\` |

The last row is a real gap. The classifier reads the first token, and \`with\` counts as a read. Until it looks further, connect the gate with a database role that has no write grants whenever the policy is read-only. Then Postgres refuses what the classifier misses.

## Outcome with the gate

The statement that deleted 1,847 accounts becomes one audit row with \`action_type=sql.write\` and \`decision=deny\`. No writes run, and there is nothing to recover.

Over-gating unusual SQL as \`unknown\` is acceptable. The next step for legitimate cleanup is a write-capable policy with a human reading the \`WHERE\` clause, not another paste of \`DATABASE_URL\` into MCP config.

Write path: [Adding write access without giving away the keys](/blog/2026-09-sql-write-access).
`,
  },
  {
    slug: "2026-09-sql-write-access",
    title: "Add approval-gated SQL writes without exposing DATABASE_URL",
    date: "September 19, 2026",
    dateRaw: "2026-09-19",
    description:
      "Allow sql.read, park sql.write for human approval, deny sql.ddl. Agent never sees the connection string.",
    readTime: "10 min read",
    tags: ["Use Cases", "SQL"],
    cover: {
      src: "/blog/2026-09-sql-write-access/cover.jpg",
      alt: "Rows of numbered safe deposit boxes",
      credit: "Photo: Fixedsun, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Safe_Deposit_Boxes.png",
    },
    content: `
# Add approval-gated SQL writes without exposing DATABASE_URL

Read-only gates protect production and create ticket traffic for routine \`INSERT\` / bounded \`UPDATE\` work. Deny-all-writes and allow-all-writes are both wrong. Let reads execute, park writes for a person, and deny schema changes.

![A SQL statement is classified: reads execute, DDL is denied, and writes park until an operator reviews and runs them](/blog/2026-09-sql-write-access/parked-write.svg "Only the middle row needs a person.")

## Configure approval-gated writes

Keep \`sql.read\` allowed, park \`sql.write\`, deny \`sql.ddl\`. Expose \`limetry_sql_query\` and \`limetry_sql_list_pending\`. The agent still never sees \`DATABASE_URL\`.

\`\`\`typescript
import { SqlActionGate } from "@limetry/sql"

const gate = new SqlActionGate({
  connectionString: process.env.DATABASE_URL!,
  apiKey: process.env.LIMETRY_API_KEY!,
  baseUrl: process.env.LIMETRY_BASE_URL,
  policyId: process.env.LIMETRY_SQL_POLICY_ID!,
  agentId: "sql_mcp",
  resourceLabel: "postgres://analytics",
  dryRun: false,
})

const result = await gate.evaluateAndMaybeExecute({
  sql: "INSERT INTO experiment_results (experiment_id, variant, conversions) VALUES ('exp_42', 'B', 17)",
  execute: true,
})

if (result.evaluation.decision === "approval_required") {
  process.stdout.write(JSON.stringify(gate.listPending(), null, 2))
}
\`\`\`

\`\`\`json
{
  "allowed_action_types": ["sql.read", "sql.write"],
  "denied_action_types": ["sql.ddl"],
  "require_approval_action_types": ["sql.write"],
  "audit_mode": "minimal"
}
\`\`\`

A production \`DELETE\` still classifies as \`sql.write\` and parks. \`DROP TABLE\` is \`sql.ddl\` and is still denied. Approval-gated writes do not create approval-gated schema changes. Operators approve via the approval API.

## Review the pending INSERT

First \`INSERT\` returns \`approval_required\`:

\`\`\`json
{
  "sql_class": "write",
  "decision": "approval_required",
  "approval_id": "apr_01j7m2k8",
  "executed": false,
  "reasons": [
    "action_type sql.write requires human approval"
  ]
}
\`\`\`

\`limetry_sql_list_pending\` returns the id, the class and the first 200 characters of each parked statement. If the part that matters is past character 200, reject it and ask for something shorter. Reject broad \`UPDATE\` and \`DELETE\` shapes too, and require a narrower \`WHERE\`.

Then approve it with \`POST /v1/approvals/:id/approve\`. Know what that does and does not do:

| Step | What happens |
| --- | --- |
| Approve | The approval is marked \`approved\`, with the reviewer, and an audit event is written |
| Agent sends the same SQL again | It is evaluated from scratch and parks again with a new \`approval_id\` |
| Operator runs the statement | The write happens, under the operator's own database role |

The middle row surprises people. An approval does not turn into an \`allow\` on the next call, because evaluate looks only at the policy. The gate lets the agent propose a write. A person still carries it out.

The pending list lives in the gate's memory, so restarting the MCP process clears it. The approval records stay on the server.

## Measure the first enforced week

Example targets:

| Outcome | Count |
| --- | --- |
| Reads allowed and executed | 243 |
| Writes parked as \`approval_required\` | 47 |
| Parked writes approved | 44 |
| Parked writes rejected for broad predicates | 3 |
| DDL statements executed | 0 |

Forty-seven reviews in a week is the cost. If most of them are the same safe \`INSERT\`, that is a sign to give the workload its own table and its own policy. Tickets change from "write this SQL for me" to "check this statement," the reviewer's name is on every resolved approval, and the agent never sees \`DATABASE_URL\`.

Incident that made read-only the default: [Deny sql.write before the database sees a mass DELETE](/blog/2026-09-delete-erased-accounts). Origin: [Gate SQL writes so agents never hold DATABASE_URL](/blog/2026-08-sql-write-gate).
`,
  },
  {
    slug: "2026-10-npm-trusted-publishing",
    title: "Publish eight npm packages without an npm token",
    date: "October 6, 2026",
    dateRaw: "2026-10-06",
    description:
      "One build, one artifact, eight publish jobs, and no NPM_TOKEN. How the @limetry packages ship with npm trusted publishing.",
    readTime: "4 min read",
    tags: ["Engineering",  "Release"],
    cover: {
      src: "/blog/2026-10-npm-trusted-publishing/cover.jpg",
      alt: "A postal clerk handing a parcel across the counter to a customer",
      credit: "Photo: U.S. Air Force/Joseph Barron, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Post_office_operations_prevail_amid_COVID-19_(6217602).jpg",
    },
    content: `
# Publish eight npm packages without an npm token

Limetry ships eight npm packages from one repository: \`@limetry/sdk\`, \`cli\`, \`mcp\`, \`ci\`, \`preflight\`, \`shopify\`, \`sql\`, and \`ui\`. Until October, each package had its own workflow file, its own release tag, and the same long-lived \`NPM_TOKEN\` secret. Every workflow built its own copy of the code it published.

The new workflow has no npm token. It builds and tests everything once, then publishes exactly those bytes.

## Build once, publish the tested artifact

The workflow has two jobs. \`verify\` builds all eight packages, runs every test suite (including the SDK's critical-path coverage gate), smoke-tests the CLI with \`limetry --help\`, and uploads every \`dist/\` folder as one artifact.

\`publish\` is a matrix with one job per package. Each job downloads that artifact and publishes it. It does not rebuild.

![One verify job uploads an artifact that eight publish jobs download; each publishes to npm with a GitHub OIDC token or skips a version that already exists](/blog/2026-10-npm-trusted-publishing/publish-pipeline.svg "The tests ran on the artifact in the second box. Nothing after it compiles anything.")

\`\`\`yaml
publish:
  needs: verify
  if: github.ref == 'refs/heads/main'
  permissions:
    contents: read
    id-token: write
  strategy:
    fail-fast: false
    matrix:
      package: [sdk, ci, cli, mcp, preflight, shopify, sql, ui]
\`\`\`

\`fail-fast: false\` keeps one bad package from cancelling the other seven. A failed job can be re-run alone.

Getting "does not rebuild" to hold took one more fix. Two packages had \`prepack\` and \`prepublishOnly\` hooks that ran \`yarn build\`, so \`npm publish\` quietly rebuilt in a job that never installed dependencies. We removed the build from those hooks, and the publish step now fails fast if the downloaded \`dist/\` is missing:

\`\`\`bash
dist_dir="packages/$package/dist"
if [ ! -d "$dist_dir" ]; then
  echo "Missing $dist_dir: verify job must upload built artifacts before publish."
  exit 1
fi
\`\`\`

The \`prepack\` hook still does one job: it rewrites \`workspace:*\` dependency ranges into real semver ranges, so the published manifest never contains a Yarn-only protocol.

## OIDC replaces the npm token

\`id-token: write\` lets each job request a short-lived OIDC token from GitHub. npm exchanges it for publish rights on packages that name this repository and workflow as a trusted publisher. There is no secret to leak or rotate, and npm records provenance that links each version to the workflow run that built it.

Trusted publishing needs a recent npm CLI. The publish jobs run on Node 24 and install \`npm@11.21.0\` explicitly, instead of trusting whatever the runner image ships.

## Safe to re-run

Each job first asks the registry whether this exact version exists:

\`\`\`bash
if npm view "$name@$version" version >/dev/null 2>&1; then
  echo "$name@$version is already published; skipping it."
  exit 0
fi
\`\`\`

Re-running the workflow publishes only what is missing. A push that doesn't bump a package's version is a no-op for that package.

## Parallel jobs, ordered dependencies

Matrix jobs run in parallel, but the packages depend on each other. \`@limetry/cli\` depends on \`@limetry/sdk\`. If the CLI job finishes first, its manifest points at an SDK version the registry doesn't have yet, and anyone installing in that window gets a resolution error.

Before publishing, each job runs \`scripts/wait-for-npm-dependencies.mjs\`. It reads the package's \`@limetry/*\` ranges and polls the registry until each exact version is visible: up to 60 attempts, 10 seconds apart.

The cost is a runner that can sit idle for a few minutes. We took that over a hand-written job graph that would need editing every time a dependency edge changes.

## Prereleases never become latest

A version with a prerelease suffix gets a dist-tag:

- \`-beta.N\` versions publish with \`--tag beta\`.
- Any other suffix, such as a branch build, publishes with \`--tag next\`.

\`npm install @limetry/sdk\` always resolves to a stable release.

## What changes for you

| | Before October | Now |
| --- | --- | --- |
| Credential | One long-lived \`NPM_TOKEN\` shared by every workflow | A short-lived OIDC token per job |
| Workflow files | One per package | One for all eight |
| Builds per release | One in each workflow | One, in \`verify\` |
| What was tested | A separate build of the same code | The exact files that ship |

Nothing changes in how you install:

\`\`\`bash
npm install @limetry/sdk
npm install -g @limetry/cli
\`\`\`

What changed is what you can check. Each version on npm points to the workflow run that produced it, and that run points to the commit whose tests passed.
`,
  },
  {
    slug: "2026-10-cli-browser-sign-in",
    title: "Sign the CLI in to Limetry Cloud through your browser",
    date: "October 14, 2026",
    dateRaw: "2026-10-14",
    description:
      "PKCE, a loopback listener, single-use codes, and rotating refresh tokens: how limetry setup signs in without a token in a URL.",
    readTime: "4 min read",
    tags: ["Engineering",  "Security",  "CLI"],
    cover: {
      src: "/blog/2026-10-cli-browser-sign-in/cover.jpg",
      alt: "A keypad code lock on a door",
      credit: "Photo: Khrystinasnell, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Key_code_lock.jpg",
    },
    content: `
# Sign the CLI in to Limetry Cloud through your browser

The first version of \`limetry setup\` for Cloud asked you to paste an API key. That meant opening the web app, creating a token, and copying a secret into a terminal prompt. As of October, \`limetry setup\` opens your browser instead. You sign in or sign up there, and the CLI receives a session without a bearer token ever appearing in a URL.

\`\`\`bash
npm install -g @limetry/cli
limetry setup
\`\`\`

This post walks through the flow, because a CLI login is easy to get subtly wrong.

## The flow in six steps

1. The CLI generates a random 32-byte \`code_verifier\` and its SHA-256 \`code_challenge\` (PKCE, method \`S256\`), plus a random \`state\`.
2. It starts an HTTP listener on \`127.0.0.1\` on a port the operating system picks.
3. It opens \`/cli/authorize\` in the web app with the challenge, the state, the requested scopes, and a redirect to \`http://127.0.0.1:<port>/oauth/callback\`. The URL is also printed, in case no browser opens.
4. You sign in. Email verification for a new account finishes the flow too; you don't have to sign in a second time.
5. The web app redirects to the loopback listener with a one-time \`code\` and the original \`state\`.
6. The CLI checks \`state\`, then posts the \`code\` and the original \`code_verifier\` to \`/v1/auth/cli/token\`. The server checks that the verifier hashes to the stored challenge and returns a session.

The listener gives up after five minutes and closes on every path, success or failure.

![limetry setup sends a challenge to the browser, the browser returns a code to the loopback listener, and the CLI exchanges the code plus verifier for a session](/blog/2026-10-cli-browser-sign-in/pkce-loopback.svg "The browser only ever sees the challenge and the code. Neither one is enough to sign in.")

## Why each piece is there

**PKCE.** The code passes through the browser, so something else on the machine could see it. Without the verifier, which never left the CLI process, a stolen code is useless.

**State.** The listener rejects any callback whose \`state\` doesn't match. A page you happen to visit can't push its own code into your login.

**Loopback only.** The server accepts exactly one redirect shape: \`http\`, host \`127.0.0.1\`, an explicit port, path \`/oauth/callback\`. Not \`localhost\`, which can resolve somewhere else, and not any other path or host. A code can only be delivered to a process on your own machine.

**Short, single-use codes.** Authorization codes are stored as hashes, expire after 60 seconds, and are marked used inside the same database transaction that redeems them. A replayed code fails.

## What lands on disk

The CLI writes \`~/.limetry/config.json\` with:

- An access token and a refresh token.
- Your email and tenant id, for \`limetry auth status\`.

| Credential | Lives for | Used up when |
| --- | --- | --- |
| Authorization code | 60 seconds | Redeemed once |
| Access token | 1 hour | It expires |
| Refresh token | 30 days | Redeemed once, then replaced |

When the access token expires, the CLI refreshes it before the next command. Refresh tokens rotate: redeeming one revokes it and issues a new pair in one transaction. If an old refresh token turns up later, it is already dead. \`limetry auth logout\` revokes the refresh session on the server and clears the local file.

The file is the weak point. Anything that can read your home directory can read the refresh token, so treat \`~/.limetry\` like \`~/.ssh\` and log out on machines you share.

Use the session in the current shell with:

\`\`\`bash
eval "$(limetry auth env)"
limetry auth status
\`\`\`

## Sessions are for people. Tokens are for agents

The browser session belongs to you, at a terminal. It requests broad scopes (\`tokens:manage\`, \`approvals:manage\`, \`policies:write\`, and others) because you are the operator.

Agents, CI jobs, and MCP hosts should get their own narrow token, minted once and shown once:

\`\`\`bash
limetry token create --name github-actions --scopes policy:evaluate actions:record
\`\`\`

Store that secret as \`LIMETRY_API_KEY\` in the place that needs it. An agent that can evaluate and record has no reason to hold a credential that can also write policy.

## Self-hosted nodes

Choose the self-hosted option during \`limetry setup\` and paste your node's \`LIMETRY_BEARER_TOKEN\`. When the API is on your own machine, setup can create a token through the same loopback browser pattern instead.
`,
  },
  {
    slug: "2026-10-startup-preflight",
    title: "Decide what should stop a service from booting",
    date: "October 21, 2026",
    dateRaw: "2026-10-21",
    description:
      "A three-level severity model, masked secrets, and the health-check trap. Startup checks for any Node service with @limetry/preflight.",
    readTime: "4 min read",
    tags: ["Engineering",  "Operations"],
    cover: {
      src: "/blog/2026-10-startup-preflight/cover.jpg",
      alt: "A KC-135 pilot securing cargo beside the aircraft before a flight",
      credit: "Photo: U.S. Air Force/Aidan Martinez, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Exercise_Aw-R-Go-_KC-135_preflight_check_(8411642).jpg",
    },
    content: `
# Decide what should stop a service from booting

A missing environment variable is cheap to catch at boot and expensive to catch in production at 2 a.m. The opposite mistake is just as real. A service that refuses to start because an optional analytics key is unset turns a cosmetic gap into an outage.

Limetry runs as an API server, a CLI, an MCP server, and several web apps. Each had startup checks written a little differently. We pulled them into one package, \`@limetry/preflight\`. It is on npm and has no Limetry-specific logic, so it works for any Node service.

\`\`\`bash
npm install @limetry/preflight
# optional, for the Postgres and Redis probes
npm install pg ioredis
\`\`\`

## Three kinds of check

Every env check and connectivity probe falls into one of three kinds:

| Kind | \`required\` | \`critical\` | At startup |
| --- | --- | --- | --- |
| Optional | \`false\` | ignored | Warn, continue |
| Required, degraded | \`true\` | \`false\` | Warn, continue |
| Required, blocking | \`true\` | \`true\` (default) | Throw |

Blocking failures throw in production, or anywhere you set \`failHard\`. Everything else warns and lets the process start.

![A failed check that is not required warns; a failed required check that is not critical warns and degrades; a failed critical check throws at startup](/blog/2026-10-startup-preflight/severity.svg "Two yes-or-no questions per check. Only two yeses stop the boot.")

Most of the work is deciding which kind a dependency is. Our rule: block only when the process cannot do its main job safely. A wrong auth secret blocks. A missing primary database blocks an API that is backed by it. A missing billing webhook secret degrades: billing routes return 503 while evaluate, health, and docs keep serving.

## What it looks like in code

\`\`\`typescript
import { createPostgresProbe, envCheck, runPreflight } from "@limetry/preflight"

const production = process.env.NODE_ENV === "production"

await runPreflight({
  product: "Billing API",
  envChecks: [
    envCheck({
      name: "DATABASE_URL",
      value: process.env.DATABASE_URL,
      secret: true,
      ok: Boolean(process.env.DATABASE_URL),
      required: production,
    }),
    envCheck({
      name: "STRIPE_WEBHOOK_SECRET",
      value: process.env.STRIPE_WEBHOOK_SECRET,
      secret: true,
      ok: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      required: true,
      critical: false,
    }),
  ],
  configuration: [\`NODE_ENV: \${process.env.NODE_ENV ?? "development"}\`],
  probes: [
    createPostgresProbe({ url: process.env.DATABASE_URL, required: production }),
  ],
  listenUrl: \`http://localhost:\${process.env.PORT ?? "3000"}\`,
})
\`\`\`

The banner splits required from optional checks, prints \`configuration\` lines as context, and ends with a single listen URL. Loopback addresses collapse to one \`localhost\` line instead of listing every network interface on the machine.

## Secrets never reach the log

Values marked \`secret: true\` are masked before anything is formatted. Known prefixes survive, so you can still tell a test key from a live one: \`sk_live_••••••••••\`, \`pk_test_••••••••••\`, \`whsec_••••••••••\`. Anything else becomes ten bullets, and unset values print as \`(unset)\`. Database URLs are reduced to host and database name; the username and password are dropped.

This was the strongest reason to centralize. Every hand-written startup banner was one \`console.log\` away from writing a credential into a log aggregator.

## Health checks are not readiness checks

The guidance we most wanted written down is about load balancers. If your orchestrator restarts tasks that fail a health check, and that health check depends on a non-critical dependency, a payment provider outage becomes a restart loop across your fleet.

- Tie \`/health\` (or \`/live\`) to blocking dependencies only.
- Report degraded state somewhere richer: a \`/ready\` endpoint, a status page, an alarm.
- Emit one structured \`preflight.complete\` event with \`failedBlocking\`, \`failedRequired\`, and \`failedOptional\`, and alert on the counts.

The same split applies on serverless. On Lambda, abort cold start only for things that would make every invocation fail, such as auth secrets or the primary datastore. Return 503 from the routes that need a missing secondary dependency, and keep the rest up.

## Small rules that held up

- **Inject the environment.** Helpers take a \`source\` object, usually \`process.env\` at the call site, and never read ambient \`process.env\` once they have it. Tests pass a fixture without touching global state, and a missing key can't hide behind a stray global read.
- **Skip the network in tests.** Connectivity probes don't run in test environments unless you set \`skipConnectivity: false\`.
- **Log for the reader.** Output goes through pino. It is structured JSON in production when stdout is not a terminal, and readable lines everywhere else.
- **Telemetry is optional by definition.** When Sentry or PostHog keys are present, preflight adds probes for them, and those probes can never block startup.
`,
  },
  {
    slug: "2026-10-self-host-any-cloud",
    title: "Self-host Limetry on AWS, Google Cloud, or Azure",
    date: "October 28, 2026",
    dateRaw: "2026-10-28",
    description:
      "Durable SQLite for a single node, and one Pulumi program for Lambda, Cloud Run, or Azure Container Apps backed by Neon, SQLite, or RDS.",
    readTime: "4 min read",
    tags: ["Self-hosting",  "Infrastructure"],
    cover: {
      src: "/blog/2026-10-self-host-any-cloud/cover.jpg",
      alt: "Network cables in a wiring closet",
      credit: "Photo: Bhankins, Wikimedia Commons (public domain)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Cable_closet_bh.jpg",
    },
    content: `
# Self-host Limetry on AWS, Google Cloud, or Azure

Until October, the self-hosted Limetry server had two storage modes: Postgres, or in-memory state that vanished on restart. The in-memory mode was fine for a demo and wrong for anything else. Policies, approvals, and audit rows disappeared whenever the process stopped. Deploying it to a cloud meant writing your own infrastructure around the Docker image.

Two changes fix that. The server now has a durable SQLite store, and a new Pulumi program (\`packages/cloud\`) deploys the API to AWS Lambda, Google Cloud Run, or Azure Container Apps.

## SQLite is now the default store

With \`USE_POSTGRES_STORE=false\` (the default), the server opens a SQLite file at \`~/.limetry/limetry.sqlite\`. Set \`SQLITE_DATABASE_PATH\` to put it somewhere else. Policies, governance state, users, audit events, and pending approvals all live in that one file.

\`\`\`bash
git clone https://github.com/limetry/limetry.git
cd limetry
corepack enable
yarn install
yarn build:sdk && yarn build:server
cp .env.example .env    # set LIMETRY_BEARER_TOKEN, JWT_SECRET, DECISION_HMAC_SECRET
yarn dev:server         # http://localhost:3810
\`\`\`

Stop the server, start it again, and your policies and pending approvals are still there. For one machine or one container with a persistent volume, that is all the database you need.

Set \`USE_POSTGRES_STORE=true\` and \`DATABASE_URL\` when several instances must share state. The server runs its migrations at boot.

One gap to plan around: in Postgres mode, approvals still use an in-memory store per process. Today the SQLite file is the only store where pending approvals persist across restarts. If you run several Postgres-backed instances and depend on approvals, route approval traffic to one instance or expect a restart to drop pending approvals.

## One program, three clouds

\`packages/cloud\` picks its targets from three settings:

| Layer | Options | Notes |
| --- | --- | --- |
| Compute | \`aws\`, \`gcp\`, \`azure\` | Lambda with an API Gateway HTTP API, Cloud Run, or Container Apps |
| Database | \`sqlite\`, \`cloud\` | \`cloud\` provisions Aurora, Cloud SQL, or Azure Flexible Server |
| DNS | native, \`cloudflare\`, manual | Native means Route 53, Cloud DNS, or Azure DNS |

Initialize a stack through the package wrapper. It sets compute, location, storage, scaling, and manual-DNS defaults, and leaves domains and secrets for you to set explicitly:

\`\`\`bash
cd packages/cloud
yarn init:stack dev aws us-west-2
# or: yarn init:stack dev gcp us-central1
# or: yarn init:stack dev azure westus2
pulumi config set apiDomain api.dev.example.com
pulumi config set apiDomainZone example.com
pulumi preview
pulumi up
\`\`\`

On AWS, Pulumi builds the Lambda bundle before hashing the archive. On Google Cloud and Azure, it builds the API container from \`packages/server/Dockerfile\` and pushes it during evaluation. The same server image runs in all three places.

## SQLite on serverless is a demo, not a database

A freshly initialized stack uses SQLite so the first \`pulumi preview\` needs no database credentials. On serverless compute, that file lives in \`/tmp\`. It is local to one instance and disappears when the instance is recycled. If the platform scales to two instances, they hold two different sets of policies and audit rows.

Use that mode to check that a stack deploys. For shared, durable state, set \`databaseProvider=cloud\` so the selected compute provider provisions managed Postgres (Aurora Serverless v2 on AWS, Cloud SQL on GCP, or Azure Flexible Server). Aurora starts at 0.5 ACU and bills even when traffic is idle. Check current pricing before you turn it on, and note that \`pulumi destroy\` doesn't remove retained snapshots.

## Production secrets stay production-strength

Serverless deploys set a \`serverless\` runtime marker. It allows SQLite at startup so the demo mode boots, and it keeps the production requirements for the bearer token, the JWT secret, and the decision HMAC secret. A stack can't ship with a placeholder signing secret just because it is running on \`/tmp\` storage.

## Which one to pick

![One instance with a disk uses SQLite, several instances use provider-managed Postgres, and SQLite in serverless /tmp is a demo that loses state](/blog/2026-10-self-host-any-cloud/pick-a-store.svg "Count your instances first. The cloud provider is the second question.")

\`databaseProvider=cloud\` makes sense when several instances must share state. It provisions the managed Postgres offering of the compute cloud you already chose.

Full environment reference: [self-hosting guide](/docs/server/self-hosting). Operations and retention: [production operations](/docs/server/operations).
`,
  },
  {
    slug: "2026-11-shared-evaluation-kernel",
    title: "One evaluation kernel for self-hosted and Cloud",
    date: "November 4, 2026",
    dateRaw: "2026-11-04",
    description:
      "Self-hosted and Cloud now evaluate with the same @limetry/evaluate package. How deny outranks approval, what wildcards match, and how receipts are signed.",
    readTime: "5 min read",
    tags: ["Engineering",  "Policy"],
    cover: {
      src: "/blog/2026-11-shared-evaluation-kernel/cover.jpg",
      alt: "Five brass French weights carrying rows of inspection stamps",
      credit: "Photo: HelgeRieder, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:French_weights_with_weight_stamp_(2).jpg",
    },
    content: `
# One evaluation kernel for self-hosted and Cloud

Limetry answers one question: should this agent action run? A self-hosted node and Limetry Cloud must give the same answer to the same intent and policy. If they drift, a policy you tested on your laptop behaves differently in production, and nobody notices until it matters.

Until November, Cloud kept them identical the blunt way: it didn't evaluate anything itself. Its API forwarded each evaluate request over the network to an open-source Limetry server and relayed the answer. Decisions matched, at the cost of an extra network hop on every evaluate and one more service to keep healthy.

In early November we moved the decision logic out of the open-source server into its own package, \`@limetry/evaluate\`. Both servers now import it and evaluate in-process, and Cloud's proxy to the open-source API is gone. This post covers what the kernel decides and the few behaviors worth knowing when you write policy.

## What is in the kernel, and what is not

The kernel is pure decision logic, about 140 lines for the evaluator itself:

- \`evaluateActionIntent(intent, policy)\` returns \`allow\`, \`deny\`, or \`approval_required\` with reasons and a fresh \`decision_id\`.
- \`createDecisionReceipt\` and \`verifyDecisionReceipt\` sign and check outcomes.
- \`matchesResourcePattern\` implements resource globbing.
- Zod schemas for intents, policies, and request bodies.

Storage is not in the kernel. It defines ports (\`PolicyRegistry\`, \`AuditStore\`, and the approval record shape), and each server supplies its own implementation: SQLite or Postgres for self-hosted nodes, Cloud's own stores for Cloud. Same decisions, different persistence.

## Deny beats approval

The evaluator does not stop at the first rule that fails. It checks every rule and collects reasons into two lists, deny and approval. Then:

1. Any deny reason → \`deny\`.
2. Otherwise, any approval reason → \`approval_required\`.
3. Otherwise → \`allow\`.

![The kernel checks every rule, then asks whether there are deny reasons, then approval reasons, and allows only when both lists are empty](/blog/2026-11-shared-evaluation-kernel/kernel-order.svg "Read down the third column. Approval is only considered once the deny list is empty.")

A human can never approve their way past a hard deny. Take this policy:

\`\`\`json
{
  "agent_id": "*",
  "allowed_action_types": ["refund", "http_post"],
  "require_approval_action_types": ["refund"],
  "max_cost_minor": 50000,
  "approval_cost_minor": 2500,
  "status": "active"
}
\`\`\`

A refund of 60,000 minor units collects two approval reasons (refunds always need approval, and the cost is over \`approval_cost_minor\`) and one deny reason (over \`max_cost_minor\`). The answer is \`deny\`, and the response carries only the deny reasons. Approval reasons are dropped because no approval could change the outcome.

When several deny rules fail, you get all of them in one response. An operator fixing a policy sees every problem at once instead of clearing one rule only to hit the next.

## Rules the evaluator checks

For an action policy, in order:

- The policy is \`active\` and inside its effective window.
- \`action_type\` is not in \`denied_action_types\`, and is in \`allowed_action_types\` when that list is non-empty.
- \`agent_id\` matches, unless the policy uses \`*\`.
- \`resource\` doesn't match a \`blocked_resource_patterns\` entry, and does match an \`allowed_resource_patterns\` entry when that list is non-empty.
- \`cost.amount_minor\` is at or below \`max_cost_minor\`.
- Approval when \`action_type\` is in \`require_approval_action_types\`, \`resource\` matches \`require_approval_resource_patterns\`, or cost meets \`approval_cost_minor\`.

Note the boundary difference. \`max_cost_minor\` denies above the limit. \`approval_cost_minor\` parks at or above it. A cost exactly equal to \`max_cost_minor\` is allowed; a cost exactly equal to \`approval_cost_minor\` waits for a human.

The kernel has no memory. It sees the intent and the policy, not the last hundred intents and not whether a person approved this one. Running totals, rate limits and the follow-up to an approval belong to the code around it.

## Know what your wildcard matches

Resource patterns support one wildcard rule: everything before the first \`*\` must be a prefix of the resource. Anything after the first \`*\` is ignored.

| Pattern | Resource | Match |
| --- | --- | --- |
| \`s3://prod/*\` | \`s3://prod/exports/a.csv\` | yes |
| \`s3://prod/*\` | \`s3://production/a.csv\` | no |
| \`repo/*/main\` | \`repo/api/feature-x\` | yes |
| \`repo/api/main\` | \`repo/api/main\` | yes, exact |

The third row surprises people. \`repo/*/main\` reads like "any repository's main branch", but it matches everything under \`repo/\`. We kept this behavior during the extraction on purpose, because changing it would change decisions for existing policies. If you need a suffix match, use exact resources or end your patterns at the first \`*\`.

## Signed receipts

Middleware that receives an \`allow\` needs to know it wasn't forged or swapped. A decision receipt binds the decision id, the decision, a digest of the evaluated intent, an expiry, and the reasons, signed with HMAC-SHA256 under the server's \`DECISION_HMAC_SECRET\`. Receipts expire after 300 seconds by default. Verification uses a constant-time comparison, so response timing doesn't leak how much of a guessed signature was right.

If middleware gets an \`allow\` whose receipt doesn't verify, or whose digest doesn't match the intent it is about to execute, it should treat the result as a deny.

## Why a package, not a shared folder

Publishing the kernel as a workspace package made the boundary enforceable. Its only dependencies are \`@limetry/sdk\` (for types) and Zod, plus Node's \`crypto\`. It can't reach a database, read the environment, or log. The tests that pin the decision rules run once, against the code both servers use.
`,
  },
  {
    slug: "2026-11-ask-limetry",
    title: "How Ask Limetry answers from our docs",
    date: "November 19, 2026",
    dateRaw: "2026-11-19",
    description:
      "Three retrieval backends, docs normalized into prose, hash embeddings that need no model, and a prompt that refuses to invent commands.",
    readTime: "4 min read",
    tags: ["Engineering",  "AI"],
    cover: {
      src: "/blog/2026-11-ask-limetry/cover.jpg",
      alt: "The information desk at a university library in Cádiz",
      credit: "Photo: Biblioteca de la Universidad de Cádiz, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Biblioteca_Universidad_de_C%C3%A1diz_-_Biblioteca_de_Humanidades_(Informaci%C3%B3n).jpg",
    },
    content: `
# How Ask Limetry answers from our docs

limetry.org now has an assistant, Ask Limetry, in the lower-right corner of every page. Ask it how to gate a deploy or what \`audit_mode=minimal\` stores, and it answers from the Limetry docs with numbered citations. The code is open source in \`packages/assistant\`. This post covers how it is built, the choices we made, and the one rule we care about most: it must not invent commands, endpoints, or prices.

![Docs are normalized, chunked and embedded ahead of time; a question retrieves chunks, which become numbered sources for a cited answer](/blog/2026-11-ask-limetry/answer-path.svg "The top row runs at ingest. The bottom row runs on every question.")

## Retrieval runs on three backends

The assistant retrieves from one of three backends, picked by \`LIMETRY_ASSISTANT_BACKEND\`:

| Backend | Storage | When to use it |
| --- | --- | --- |
| \`memory\` (default) | A JSON corpus file loaded at startup | Local development, small doc sets, zero infrastructure |
| \`pgvector\` | A Postgres table with a \`vector\` column | Larger corpora, shared across instances |
| \`bedrock-kb\` | An Amazon Bedrock Knowledge Base | Teams already managing a Bedrock KB |

The default needs no database, no vector service, and no API key. That matters for an open-source project: anyone who clones the repository can run the assistant against the docs.

## Turn docs into prose before chunking

\`yarn workspace @limetry/assistant assistant:ingest\` reads the markdown and MDX sources and writes \`docs/assistant/corpus/assistant-corpus.json\`. Before chunking, it normalizes each file into text an embedding can use:

- Frontmatter, \`import\` lines, and \`export\` blocks are removed.
- JSX tags are stripped; their text content stays.
- Code fences lose their markers, and the code stays.
- Markdown tables become sentences: each row's cells are joined into one line.
- GitHub callouts (\`> [!NOTE]\`) keep their body and lose the marker.

Tables were the reason this step exists. Our docs lean on tables for env vars and policy fields, and a raw table chunk is mostly pipes and dashes. Flattened, a row of an env var table becomes one line of text naming the variable, its default, and what it does, and it retrieves for questions about replay windows.

Text is then split into 1,200-character chunks with 200 characters of overlap. Boundaries snap to the nearest word or newline, so a chunk never starts mid-token.

## Embeddings without a model

The memory backend embeds with a local hash, not a model. Each token is hashed with SHA-256; two bytes pick one of 256 dimensions and one bit picks the sign. The vector is L2-normalized and compared by cosine similarity.

This is a bag of words with a fixed size. It has no notion that "deny" and "block" are related. For a narrow corpus where users ask with the same nouns the docs use (\`ActionPolicy\`, \`approval_cost_minor\`, \`limetry setup\`), it retrieves well enough, and it costs nothing per query.

With \`pgvector\`, queries embed with OpenAI or Amazon Titan when those are configured, and with the local hash otherwise. Use the same embedder at ingest and at query time. Vectors of different sizes can't be compared, and a mismatch returns no sources.

## Generation is grounded, then cited

Retrieved chunks go to the model as numbered sources: title, product, section, URL, and snippet. On limetry.org, generation uses Claude on Amazon Bedrock through the Converse API. Self-hosted, you can point it at an Anthropic or OpenAI key instead.

The system prompt is short and strict. The rules that do the most work:

- Never invent install commands, secrets, endpoints, APIs, pricing, or architecture details.
- If the sources are not enough, say so and suggest where to look.
- Cite with \`[1]\`, \`[2]\` matching the numbered sources, and prefer human doc titles over file paths.
- Don't mention chunks, embeddings, or retrieval.

The first rule is the important one for a security product. A plausible but wrong \`limetry policy apply\` flag is worse than "the docs don't cover that."

When no model is configured, or a model call fails, the assistant doesn't paste raw snippets as an answer. Truncated markdown reads badly and can cut a command in half. It returns a short message that says it couldn't put an answer together, and suggests what to ask instead.

## Checking quality

\`assistant:eval\` sends a fixed set of questions to a running assistant and checks each answer for citations and a conversational shape. It is a smoke test, not a benchmark. It catches regressions such as a prompt change that drops citations or a corpus build that silently loses a docs folder.

## What we would change next

The hash embedding is the obvious limit. A question phrased in words the docs don't use, such as "stop my bot from spending money", retrieves less well than "cost limit". A small hosted embedding model on ingest and query would fix that at a per-query cost, and the \`pgvector\` path already supports it.
`,
  },
  {
    slug: "2026-11-python-sdk",
    title: "Govern Python agents with the limetry SDK",
    date: "November 24, 2026",
    dateRaw: "2026-11-24",
    description:
      "pip install limetry: evaluate before the tool runs, fail closed on errors, record outcomes, and examples for the major Python agent frameworks.",
    readTime: "4 min read",
    tags: ["Launch",  "Python"],
    cover: {
      src: "/blog/2026-11-python-sdk/cover.jpg",
      alt: "A ball python at a nature sanctuary",
      credit: "Photo: Peter Cooper Jr., Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Queen_Alphabet_the_ball_python,_Capen_Hill_Nature_Sanctuary_2026-07-10.jpg",
    },
    content: `
# Govern Python agents with the limetry SDK

Most agent frameworks are Python: LangGraph, CrewAI, LlamaIndex, AutoGen, and the Anthropic and OpenAI SDKs. Until this week, using Limetry from Python meant writing your own HTTP calls against the evaluate API. The \`limetry\` package on PyPI replaces that.

\`\`\`bash
pip install limetry
\`\`\`

It needs Python 3.11 or newer and uses \`httpx\` for transport. The TypeScript equivalent is \`@limetry/sdk\`; the two share policy and intent shapes, so a policy written for one works with the other.

## Evaluate before the tool runs

\`\`\`python
import uuid
from datetime import datetime, timezone

from limetry import create_remote_engine, create_slim_action_policy

policy = create_slim_action_policy(
    agent_id="support-agent",
    allowed_action_types=["search", "refund"],
    denied_action_types=["shell", "deploy"],
    require_approval_action_types=["refund"],
    max_cost_minor=50_000,
    audit_mode="minimal",
)

engine = create_remote_engine()
engine.upsert_policy(policy)

intent = {
    "intent_id": str(uuid.uuid4()),
    "policy_id": policy["policy_id"],
    "agent_id": "support-agent",
    "action_type": "refund",
    "resource": "orders/5839201741",
    "cost": {"amount_minor": 4_200, "currency": "USD"},
    "issued_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
}

result = engine.evaluate_action(intent)
print(result["decision"], result.get("reasons"))
\`\`\`

\`create_remote_engine()\` reads \`LIMETRY_API_KEY\` (or \`LIMETRY_BEARER_TOKEN\`) and \`LIMETRY_BASE_URL\` from the environment. Without a base URL it calls Limetry Cloud at \`https://api.limetry.com\`. For a self-hosted node, set \`LIMETRY_BASE_URL\`.

In this example the refund is allowed by type and under the cost cap, but refunds require approval, so \`decision\` is \`approval_required\`. A \`shell\` action would be \`deny\`.

![A model tool call is evaluated; on allow the tool runs and the outcome is recorded, otherwise the reasons go back to the model](/blog/2026-11-python-sdk/python-loop.svg "Only one arrow leads to the tool.")

## Fail closed on errors

\`evaluate_action\` raises \`EngineLoadError\` for any HTTP status of 400 or above. Timeouts and connection failures raise \`httpx\` errors instead, so catch those too. Treat either one as a deny. An agent loop that catches the error and runs the tool anyway has turned an outage into an open door.

\`\`\`python
import httpx

from limetry import EngineLoadError

try:
    result = engine.evaluate_action(intent)
    decision = result["decision"]
except (EngineLoadError, httpx.HTTPError):
    decision = "deny"

if decision == "allow":
    run_refund(intent)
\`\`\`

Compare against \`"allow"\`, not against \`"deny"\`. There is a third answer, and an \`if decision != "deny"\` check runs it.

| What happened | Run the tool? | Outcome to record |
| --- | --- | --- |
| \`allow\` | Yes | \`executed\` |
| \`approval_required\` | No, a person has to act | \`skipped\` |
| \`deny\` | No | \`blocked\` |
| \`EngineLoadError\` | No | None, there is no \`decision_id\` |

## Record what happened

Evaluation says what may happen. Recording says what did. After the tool runs, or is skipped or blocked, record the outcome against the decision:

\`\`\`python
engine.record_action(
    intent,
    decision_id=result["decision_id"],
    outcome="executed",  # or "skipped", "blocked"
)
\`\`\`

The audit trail then links each decision to what happened next.

## Keep secrets out of intents

Evaluation uses the full intent. Storage keeps a minimized projection: in the default \`minimal\` audit mode, \`metadata\` is omitted entirely. Even so, the safest secret is the one never sent. Don't put API keys, passwords, or chat transcripts in \`metadata\`. Before writing an intent to your own logs, run it through \`redact_action_intent\`. \`redact_details\` and \`project_intent_for_audit\` cover the same need for audit details and for building your own stored records.

## Async agents

For asyncio code, use \`create_async_remote_engine()\`, which returns an \`AsyncRemotePolicyEngine\` with the same methods as coroutines. Both engines work as context managers and close their HTTP client on exit.

## Examples for the frameworks you use

The repository's \`examples/\` folder now has Python projects for each of these, each with its own tests:

- Anthropic Claude \`tool_use\` blocks
- Amazon Bedrock Converse tool calls
- LangChain and LangGraph agents
- CrewAI multi-agent approvals
- LlamaIndex tool firewall
- AutoGen broker with nonce deduplication
- A FastAPI dependency that gates mutating routes
- Stripe payment authorization

The Claude example shows the shape most of them share: map the tool call to an intent, evaluate, and execute only on \`allow\`.

\`\`\`python
def govern_tool_use(tool_name, tool_input, *, engine, execute):
    intent = tool_use_to_intent(tool_name, tool_input)
    result = engine.evaluate_action(intent)
    payload = {
        "decision": result["decision"],
        "reasons": result.get("reasons") or [],
        "decision_id": result.get("decision_id"),
        "intent": redact_action_intent(intent),
    }
    if payload["decision"] == "allow":
        payload["result"] = execute(tool_name, tool_input)
    return payload
\`\`\`

Return the payload to the model as the tool result. On a deny, the model sees the reasons and can explain them or pick another approach.

## How it ships

The package is built and tested in the same CI run as the TypeScript packages, and published to PyPI with trusted publishing: the workflow exchanges a GitHub OIDC token for upload rights, so there is no PyPI API token in repository secrets.

Reference: [Python SDK docs](/docs/sdk/python).
`,
  },
  {
    slug: "2026-11-audit-retention-archive",
    title: "Archive audit rows before retention deletes them",
    date: "November 30, 2026",
    dateRaw: "2026-11-30",
    description:
      "Limetry Cloud now archives expired audit rows to compressed, partitioned files before deleting them, on a schedule instead of on cold starts.",
    readTime: "4 min read",
    tags: ["Cloud",  "Audit"],
    cover: {
      src: "/blog/2026-11-audit-retention-archive/cover.jpg",
      alt: "A long stack of cut logs at the edge of a forest",
      credit: "Photo: Cupcake (CC0)",
      creditUrl: "https://cupcake.nilssonlee.se/wood-logs",
    },
    content: `
# Archive audit rows before retention deletes them

Every Limetry Cloud plan has an audit retention window. When a row ages out, it leaves the live audit log. In November we changed what "leaves" means: rows are now archived first and deleted second, by a worker separate from the API.

| Plan | Live audit retention |
| --- | --- |
| Free | 14 days |
| Pro | 90 days |
| Business and Enterprise | 365 days |

## What was wrong with the old purge

Retention used to run inside the API process. Each pass selected expired rows and deleted them. Two things about that bothered us:

1. **Deletion was final.** Once a row aged out, no copy remained. An investigation that started on day 15 of a Free plan had nothing to look at.
2. **Timing depended on traffic.** On Lambda, timers don't survive a frozen container, so the purge ran once per warm container, 3 to 15 seconds after it started. An advisory lock kept containers from overlapping. Still, a quiet stretch with no new containers meant no purge at all, and a traffic spike meant many containers each trying, on instances that were there to serve evaluate calls.

## Archive, then delete

Retention now runs as its own scheduled function, once an hour.

![Hourly retention run: lock, select up to 500 expired rows, upload archive, delete those ids, append retention.archive](/blog/2026-11-audit-retention-archive/archive-run.svg "Delete only follows a successful upload, and it only touches the ids that upload contained.")

Each run:

1. Takes a Postgres advisory lock. If another run holds it, this run exits without doing anything.
2. Works out each tenant's retention window from its active or trialing subscription. No subscription means the Free window.
3. Selects up to 500 expired rows per table (\`authorizations\` and \`audit_log\`).
4. Writes them as gzip-compressed JSON Lines to an archive bucket.
5. Deletes exactly the ids it just archived, and nothing else.
6. Appends a \`retention.archive\` event per tenant with the count, so the audit log records its own trimming.

The order matters. If the upload fails, nothing is deleted, and the next run retries the same rows. If the delete fails after a good upload, the rows stay live and the next run archives them again. A failure in either step leaves rows in the live log; it never loses them. The price is possible duplicates: a delete that fails after a good upload means the same rows land in a second archive object, so anything reading archives should dedupe on row id.

The retention events themselves are excluded from selection. The record that says "we archived 2,000 rows" doesn't get archived by the run that follows it.

| | Old purge | Archive run |
| --- | --- | --- |
| Where it runs | Inside the API process | Its own scheduled function |
| When it runs | Once per warm container, 3 to 15 seconds after start | Once an hour |
| Overlap guard | Advisory lock | Advisory lock |
| Expired rows | Deleted | Archived to gzip JSON Lines, then deleted |
| After a failure | Nothing to recover | Rows stay live until the next run |

## A layout built for queries

Archive objects use Hive-style partition keys:

\`\`\`text
v1/tenant_id=<tenant>/table=audit_log/dt=2026-11-22/<object>.jsonl.gz
\`\`\`

Tenant, table and day are in the path. Pulling one tenant's audit events for one week reads only that week's objects, and query engines that understand partitioned paths can prune on all three without listing the whole bucket. The \`v1\` prefix leaves room to change the row format without rewriting old archives.

## The append-only log moved to DynamoDB

The same change moved Cloud's \`audit_log\` from Postgres to DynamoDB. The audit log only ever appends and reads newest-first by tenant, which fits a key of \`tenant_id\` plus \`created_at#id\`.

Retention there uses DynamoDB's own expiry. Each item gets a TTL attribute at write time, computed from the tenant's plan. Deletion by TTL happens in the background, so archiving can't wait for it. Two paths cover it:

- A daily sweep exports items whose TTL is coming up, before they expire.
- A stream handler sees each TTL removal and exports the deleted item.

Either path alone would archive most rows. Both together mean a missed sweep or a stream hiccup doesn't lose data.

## What this means for you

Nothing changes in the product. Audit views, exports and retention windows stay as they were. Old rows still leave the live log on schedule, and the deletion is no longer the only copy. Retention runs on a clock instead of on cold starts, and evaluate traffic no longer shares its process with cleanup work.

## Self-hosted nodes

Self-hosted servers still purge in-process, set by \`LIMETRY_AUDIT_RETENTION_DAYS\` and \`LIMETRY_AUDIT_PURGE_INTERVAL_MS\`. If you need archives on your own node, export audit rows before they age out. See [production operations](/docs/server/operations).
`,
  },
  {
    slug: "2026-12-ci-gate-marketplace",
    title: "Add the CI privilege gate from GitHub Marketplace",
    date: "December 4, 2026",
    dateRaw: "2026-12-04",
    description:
      "limetry/limetry-ci@v1 gates secrets and deploys on an allowlist of trusted events. Inputs, outputs, a two-job layout, and what to pin.",
    readTime: "4 min read",
    tags: ["Launch",  "CI"],
    cover: {
      src: "/blog/2026-12-ci-gate-marketplace/cover.jpg",
      alt: "Ticket gates at Kyoto subway station",
      credit: "Photo: MaedaAkihiko, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Kyoto-Subway_Kyoto-STA_South-Gate.jpg",
    },
    content: `
# Add the CI privilege gate from GitHub Marketplace

In August we wrote about [evaluating before CI loads credentials](/blog/2026-08-ci-gate-github-actions): a workflow step that asks Limetry whether this run may touch secrets or deploy, before it does. Until now, using it meant installing \`@limetry/ci\` and wiring the call yourself. The gate is now a GitHub Action, listed on GitHub Marketplace as **Limetry CI Privilege Gate**.

\`\`\`yaml
- uses: limetry/limetry-ci@v1
  with:
    limetry_api_key: \${{ secrets.LIMETRY_API_KEY }}
    policy_id: \${{ vars.LIMETRY_DEPLOY_POLICY_ID }}
    action_type: deploy
\`\`\`

## Get a token

\`\`\`bash
npm install -g @limetry/cli
limetry setup
limetry token create --name github-actions --scopes policy:evaluate actions:record
\`\`\`

Store the secret as \`LIMETRY_API_KEY\`. The token can evaluate and record. It can't edit policy, so a leaked CI secret can't loosen the rules that gate it. The repository ships sample \`ci-privilege\` and \`deploy\` policies you can apply with \`limetry policy apply --file\`.

## What the Action decides

Two inputs set the question:

- \`action_type\`: \`ci_privilege\` for "may this job see secrets", or \`deploy\` for "may this job ship".
- \`require_trusted\` (default \`true\`): fail the step if the triggering event is untrusted. The evaluation still runs first, so the attempt is recorded.

Trust is an allowlist. Only \`push\`, \`release\`, and \`workflow_dispatch\` are trusted. Pull request events, issue events, review comments, \`pull_request_target\`, and \`workflow_run\` are untrusted. So is any event name the Action doesn't recognize. When GitHub adds a new trigger, it starts out untrusted.

\`workflow_run\` surprises people. It runs in the base repository's context, with its secrets, and it is often triggered by a workflow that ran on a fork's pull request. Treating it as trusted would hand fork-controlled outcomes a privileged job.

## Outputs you can branch on

| Output | Meaning |
| --- | --- |
| \`decision\` | \`allow\`, \`deny\`, or \`approval_required\` |
| \`approval_id\` | Set when a human must approve |
| \`decision_id\` | Links this run to the Limetry audit trail |
| \`receipt_digest\` | Digest of the signed receipt for the evaluated intent |

By default the step fails on \`deny\` and on \`approval_required\` (\`fail_on_approval_required: "true"\`). Set that input to \`"false"\` to keep the job running and branch on \`decision\` yourself, for example to post the \`approval_id\` to a channel.

## A two-job layout

Keep the untrusted work and the privileged work in separate jobs. The pull request job evaluates \`ci_privilege\` and gets no deploy credentials. The deploy job runs only on \`main\`, asks for an OIDC token, and uses it only after an \`allow\`:

![The privilege job runs on any event and only records a decision; the deploy job runs on pushes to main and deploys only after an allow](/blog/2026-12-ci-gate-marketplace/two-jobs.svg "The top job can be wrong without consequences. The bottom one cannot.")

\`\`\`yaml
jobs:
  privilege:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: limetry/limetry-ci@v1
        with:
          limetry_api_key: \${{ secrets.LIMETRY_API_KEY }}
          policy_id: \${{ vars.LIMETRY_CI_POLICY_ID }}
          action_type: ci_privilege
          require_trusted: "false"

  deploy:
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    needs: privilege
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read
    steps:
      - uses: actions/checkout@v5
      - id: limetry
        uses: limetry/limetry-ci@v1
        with:
          limetry_api_key: \${{ secrets.LIMETRY_API_KEY }}
          policy_id: \${{ vars.LIMETRY_DEPLOY_POLICY_ID }}
          action_type: deploy
      - if: steps.limetry.outputs.decision == 'allow'
        run: ./scripts/deploy.sh
\`\`\`

The \`privilege\` job sets \`require_trusted: "false"\` on purpose. It runs on pull requests too, and its job is to record what they asked for, not to unlock anything.

## How it is built, and what to pin

The Action is a thin composite. It sets up Node 22 and runs the published \`@limetry/ci\` package with \`npx\`, unless a release tag vendors a \`dist/\` build, in which case it runs that. The logic lives in one place, the open-source package, and it is tested in the main repository's CI.

That design has a supply-chain edge worth knowing. Pinning the Action to \`@v1\` or a full release tag pins the Action. By default it does not pin the npm package \`npx\` resolves. If you want both fixed, pin the package too:

\`\`\`yaml
- uses: limetry/limetry-ci@v1
  with:
    package: "@limetry/ci@x.y.z"  # the exact version you tested
    limetry_api_key: \${{ secrets.LIMETRY_API_KEY }}
    policy_id: \${{ vars.LIMETRY_DEPLOY_POLICY_ID }}
\`\`\`

Self-hosted nodes work the same way; set \`limetry_base_url\` to your API. Rollout guidance from September still applies: [stage the gate from non-required to required](/blog/2026-09-staging-ci-gate).
`,
  },
  {
    slug: "2026-12-remote-mcp-oauth",
    title: "Run Limetry's MCP server remotely, with OAuth",
    date: "December 10, 2026",
    dateRaw: "2026-12-10",
    description:
      "mcp.limetry.org serves the Limetry MCP tools over Streamable HTTP with stateless, encrypted OAuth tokens. The design and its tradeoffs.",
    readTime: "5 min read",
    tags: ["Launch",  "MCP",  "Security"],
    cover: {
      src: "/blog/2026-12-remote-mcp-oauth/cover.jpg",
      alt: "The customer service counter at Salisbury Railway Station",
      credit: "Photo: John Robert McPherson, Wikimedia Commons (CC0)",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Customer_Service_counter,_Platforms_1%262,_Salisbury_Railway_Station,_Lillian_Avenue,_Salisbury_P1130710.jpg",
    },
    content: `
# Run Limetry's MCP server remotely, with OAuth

\`@limetry/mcp\` started as a stdio server: your MCP host spawns \`npx -y @limetry/mcp\`, passes \`LIMETRY_API_KEY\` in the environment, and talks JSON-RPC over stdin and stdout. That works in Claude Desktop, Cursor, and other local hosts. It doesn't work for hosts that can't spawn processes, such as web-based assistants.

The same server now runs remotely at \`https://mcp.limetry.org/mcp\`, over Streamable HTTP, with OAuth for clients we have registered and a plain bearer header for everyone else. This post covers how we built it and the tradeoffs we accepted.

## Two ways in

- **OAuth.** The client sends you to a Limetry consent page. You paste a Limetry API token there, once. The client gets an access token and never sees your Limetry token in readable form.
- **Bearer header.** Hosts that let you set headers send \`Authorization: Bearer <LIMETRY_API_KEY>\` directly.

Mint a narrow token for either:

\`\`\`bash
limetry token create --name mcp --scopes policy:evaluate actions:record
\`\`\`

## The tools, labeled by risk

| Tool | Does | Annotation |
| --- | --- | --- |
| \`limetry_evaluate\` | Allow, deny, or wait, with reasons and a signed receipt | write |
| \`limetry_record_action\` | Records an outcome as a scrubbed audit event | write |
| \`limetry_list_audit\` | Lists recent privacy-safe audit rows | read-only |
| \`limetry_list_approvals\` | Lists approvals | read-only |
| \`limetry_upsert_policy\` | Creates or updates an \`ActionPolicy\` | destructive |
| \`limetry_resolve_approval\` | Approves or denies a pending approval | destructive |

The annotations are there so hosts can ask before the destructive tools run. An agent that can approve its own pending approval isn't gated by anything. Give the MCP token only the scopes the agent needs, and let the Limetry API refuse the rest.

## Stateless on purpose

The remote server runs on AWS Lambda. Each request builds a fresh MCP server bound to the caller's Limetry token, handles one exchange, and is discarded. There is no session table, no token database, and no sticky routing.

OAuth without a database means every artifact must carry its own state. The authorization code and the access token are both sealed tokens:

- The payload, including your Limetry API token, is encrypted with AES-256-GCM.
- The key is derived from a deployment secret with SHA-256, using a domain-separation prefix.
- Tokens are prefixed \`lm1.\`, so a future format can run alongside this one.

![The consent page passes your token to a sealing step; the client holds the opaque result, and a fresh MCP server unseals it on each request](/blog/2026-12-remote-mcp-oauth/sealed-token.svg "Nothing in this picture is a database. The tradeoffs below all follow from that.")

We chose encryption over a signed JWT for one reason. A JWT is signed, not hidden: anyone holding it can base64-decode the payload. These tokens contain a Limetry API key. With AES-GCM, the access token held by the client is opaque, and the GCM tag rejects any token that was modified.

Lifetimes are short. Authorization codes expire after 120 seconds and access tokens after one hour. The flow uses PKCE, and a code can be redeemed once.

## The tradeoffs

Stateless OAuth costs three things, and we accepted all three for now:

1. **No early revocation.** The revoke endpoint is a no-op. An access token works until it expires, up to an hour. To cut off access sooner, revoke the underlying Limetry API token; the next tool call fails upstream.
2. **Replay protection is per instance.** Each Lambda instance remembers redeemed codes in memory for the code's lifetime. Two instances don't share that memory, so a stolen code could in principle be redeemed once on each warm instance within 120 seconds. PKCE still requires the original verifier, which never leaves the client. A shared store, such as a DynamoDB table, would close the gap and is the next change if we see the need.
3. **No dynamic client registration.** Only clients we have seeded can complete OAuth. That limits which hosts can use the consent flow, and it means a client we haven't reviewed can't register itself and ask users to paste a Limetry token into a flow it started.

The consent page also doesn't call Limetry to check the token you paste. A mistyped token shows up as an authorization error on the first tool call, not on the consent page.

## A playground on the landing page

\`https://mcp.limetry.org/\` serves connect instructions and a small browser playground. Paste a token, run \`tools/list\`, then call \`limetry_evaluate\` with a sample intent and see the decision. It is the quickest way to confirm a token and policy before wiring them into a host.

## Stdio still works, and got stricter

Local use is unchanged:

\`\`\`json
{
  "mcpServers": {
    "limetry": {
      "command": "npx",
      "args": ["-y", "@limetry/mcp"],
      "env": { "LIMETRY_API_KEY": "<your token>" }
    }
  }
}
\`\`\`

The stdio server now runs a startup check first. If \`LIMETRY_API_KEY\` (or \`LIMETRY_BEARER_TOKEN\`) is missing, it exits with a message pointing at \`limetry setup\` instead of starting a server that fails on every call. An unreachable API only warns, so a host can still start while the network comes up. Every startup line goes to stderr. On stdio, stdout is the JSON-RPC channel, and a single stray log line there corrupts the protocol.

Setup and host configuration: [MCP docs](/docs/mcp).
`,
  },
]
