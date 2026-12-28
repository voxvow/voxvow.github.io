// Spec §6 interoperability proofs. Pure runtime modules only (no DOM, no site.js/app.js).
import assert from "node:assert/strict";
import test from "node:test";
import { AgentNetwork, validateNetwork, filterSlyData, allowedDownstreamSly } from "../runtime/kernel.js";
import { dispatchToolCall, consumeAgentBudget, consumeRemoteBudget } from "../runtime/runner.js";

const BASE = "https://voxvow.github.io";
const trace = { note() {}, start() { return {}; }, end() {}, fail() {} };
function comp(over = {}) {
  return { deadline: Date.now() + 90000, remoteCalls: 0, maxRemoteCalls: 10,
    maxCallsPerPeer: 5, peerCalls: new Map(), agentCalls: 0, maxAgentCalls: 50, ...over };
}

// (a) malformed network (dangling tool reference) is rejected with a visible error
test("validateNetwork reports a dangling tool reference", () => {
  const net = new AgentNetwork({
    metadata: {},
    tools: [{ name: "front", function: { description: "d", parameters: { type: "object", properties: { request: { type: "string" } }, required: ["request"] } }, instructions: "i", tools: ["does_not_exist"] }],
  }, "badnet");
  const { errors } = validateNetwork(net);
  assert.ok(errors.length > 0, "expected validation errors");
  assert.ok(errors.some((e) => /missing tool/.test(e)), "expected a missing-tool error");
});

// (b) a composition cycle is stopped with a visible skip
test("composition cycle is stopped", async () => {
  const ctx = { baseOrigin: BASE, displayOrigin: "voxvow.github.io", trace, composition: comp(),
    resolveRemote: async () => { const e = new Error("cycle"); e.code = "COMPOSITION_CYCLE"; throw e; } };
  const out = await dispatchToolCall(ctx, { kind: "remote", url: BASE + "/voxvow_creator", label: "Creator" }, { request: "hi" }, null, []);
  assert.match(out, /already in this request's call chain/);
});

// (c) over-budget runs are refused
test("over-budget agent and remote calls are refused", () => {
  assert.match(consumeAgentBudget(comp({ agentCalls: 5, maxAgentCalls: 5 })), /agent invocations/);
  assert.match(consumeRemoteBudget(comp({ remoteCalls: 10 }), "k"), /third-party calls/);
  assert.match(consumeAgentBudget(comp({ deadline: Date.now() - 1 })), /deadline/);
});

// (d) a denied (cross-origin, not approved) peer is refused
test("denied peer origin is refused", async () => {
  const ctx = { baseOrigin: BASE, displayOrigin: "voxvow.github.io", trace, composition: comp(),
    requestConsent: async () => "decline" };
  const out = await dispatchToolCall(ctx, { kind: "remote", url: "https://other.example/net", label: "Other" }, { request: "hi" }, null, []);
  assert.match(out, /declined to contact/);
});

// (e) sly_data/private fields are NOT forwarded unless explicitly allowed
test("private sly_data is not forwarded unless allowed", () => {
  const sly = { private_secret: "s", public_data: "p" };
  assert.deepEqual(filterSlyData(sly, allowedDownstreamSly({})), {});
  const out = filterSlyData(sly, allowedDownstreamSly({ allow: { to_downstream: { sly_data: ["public_data"] } } }));
  assert.deepEqual(out, { public_data: "p" });
  assert.ok(!("private_secret" in out));
});
