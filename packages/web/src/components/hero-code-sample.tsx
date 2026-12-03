/**
 * Shared evaluate snippets for TypeScript and Python SDK samples.
 */

export const EVALUATE_TS_CODE = `import { createRemoteEngine } from "@limetry/sdk"

const engine = createRemoteEngine({
  baseUrl: process.env.LIMETRY_BASE_URL,
  apiKey: process.env.LIMETRY_BEARER_TOKEN,
})

const decision = await engine.evaluateAction({
  intent_id: crypto.randomUUID(),
  policy_id: policyId,
  agent_id: "ci-bot",
  action_type: "deploy",
  resource: "github.com/acme/api@abc123",
  issued_at: new Date().toISOString(),
})

if (!decision.ok || !decision.approved) {
  throw new Error((decision.reasons ?? ["denied"]).join("; "))
}`

export const EVALUATE_PY_CODE = `from limetry import create_remote_engine
import uuid
from datetime import datetime, timezone

engine = create_remote_engine()
decision = engine.evaluate_action({
  "intent_id": str(uuid.uuid4()),
  "policy_id": policy_id,
  "agent_id": "ci-bot",
  "action_type": "deploy",
  "resource": "github.com/acme/api@abc123",
  "issued_at": datetime.now(timezone.utc).isoformat(),
})

if not decision.get("ok") or not decision.get("approved"):
  raise RuntimeError("; ".join(decision.get("reasons") or ["denied"]))`
