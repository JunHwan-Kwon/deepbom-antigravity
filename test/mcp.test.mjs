import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, copyFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "test", "fixtures", "sample_cnn_float.onnx");

test("installed plugin engine: selected evidence, hash binding, and allowed roots", { timeout: 60000 }, async () => {
  const workspace = await mkdtemp(path.join(tmpdir(), "deepbom workspace "));
  const fixture = path.join(workspace, "model with spaces.onnx");
  await copyFile(source, fixture);
  const config = JSON.parse(await readFile(path.join(root, "mcp_config.json"), "utf8")).mcpServers.deepbom;
  config.cwd = workspace;
  config.env.DEEPBOM_MCP_ALLOWED_ROOTS = workspace;
  const expand = (v) => v.replaceAll("${PLUGIN_ROOT}", root).replaceAll("${workspacePath}", workspace);
  await copyFile(path.join(root, "test/fixtures/relu.tflite"), path.join(workspace, "relu.tflite"));
  const clock = path.join(workspace, "future-clock.mjs");
  await writeFile(clock, "Date.now = () => Date.parse('2100-01-01');\n");
  const child = spawn(process.execPath, ["--import", pathToFileURL(clock).href, ...config.args.map(expand)], {
    cwd: expand(config.cwd),
    env: { ...process.env, ...Object.fromEntries(Object.entries(config.env).map(([k, v]) => [k, expand(v)])) },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const waiters = new Map();
  let buffer = "", stderr = "", nextId = 0;
  child.stderr.on("data", chunk => { stderr += chunk; });
  const closed = new Promise(resolve => child.on("close", resolve));
  const rejectAll = (error) => { for (const w of waiters.values()) { clearTimeout(w.timer); w.reject(error); } waiters.clear(); };
  child.on("error", rejectAll);
  child.on("close", code => rejectAll(new Error(`MCP closed (${code}): ${stderr}`)));
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    buffer += chunk;
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl); buffer = buffer.slice(nl + 1);
      if (!line) continue;
      let frame;
      try { frame = JSON.parse(line); } catch (error) { rejectAll(error); return; }
      const w = waiters.get(frame.id);
      if (!w) continue;
      clearTimeout(w.timer); waiters.delete(frame.id);
      frame.error ? w.reject(new Error(frame.error.message)) : w.resolve(frame.result);
    }
  });
  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { waiters.delete(id); reject(new Error(`Timeout: ${method}`)); }, 20000);
    waiters.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const call = (name, args) => request("tools/call", { name, arguments: args });
  try {
    const init = await request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "deepbom-plugin-test", version: "1.0.0" } });
    assert.equal(init.serverInfo.version, "2.9.0");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    assert.deepEqual((await request("tools/list")).tools.map(t => t.name), ["deepbom_bom_input_template", "deepbom_export_bom", "deepbom_model_hierarchy", "deepbom_evidence_workflow", "deepbom_optimization_report", "deepbom_export_optimization_report", "deepbom_capabilities", "deepbom_audit", "deepbom_lineage", "deepbom_diff", "deepbom_explain_rule"]);
    const caps = JSON.parse((await call("deepbom_capabilities", {})).content[0].text);
    assert.equal(caps.privacy.analysis_location, "local_process");
    assert.equal(caps.privacy.model_bytes_network_transfer, false);
    const result = await call("deepbom_audit", { path: fixture, output_format: "json-compact", section: "summary" });
    assert.ok(!result.isError, JSON.stringify(result));
    const selected = JSON.parse(result.content[0].text);
    const summary = selected.sections.summary;
    const sha = createHash("sha256").update(await readFile(fixture)).digest("hex");
    assert.equal(summary.artifact.sha256, sha);
    assert.equal(summary.verdict.artifact_defect_count, summary.findings.artifact_defects.length);
    assert.equal(summary.verdict.caution_count, summary.findings.cautions.length);
    assert.equal(summary.verdict.evidence_needed_count, summary.findings.evidence_needed.length);
    assert.ok(summary.findings.cautions.some(f => f.id === "EA-WGT-0001"), "third caution must not be lost");
    assert.ok(!summary.findings.evidence_needed.some(f => f.id === "EA-PROV-0001"), "use release engine provenance");
    assert.ok(Buffer.byteLength(result.content[0].text) < 10000, "routine fixture report stays small");
    const detail = await call("deepbom_audit", { path: fixture, output_format: "json-compact", section: "model_summary", expected_sha256: sha });
    assert.ok(!detail.isError, JSON.stringify(detail));
    const model = JSON.parse(detail.content[0].text).sections.model_summary;
    assert.equal(model.artifact.sha256, sha);
    assert.equal(model.rows.length, 9);
    assert.equal(model.projection.ordering.runtime_order_claim, false);
    const tflite = await call("deepbom_audit", { path: path.join(workspace, "relu.tflite"), output_format: "json-compact", section: "summary" });
    assert.ok(!tflite.isError, JSON.stringify(tflite));
    assert.equal(JSON.parse(tflite.content[0].text).sections.summary.artifact.sha256,
      createHash("sha256").update(await readFile(path.join(workspace, "relu.tflite"))).digest("hex"));
    const lineage = await call("deepbom_lineage", { baseline: fixture, candidate: fixture, lineage_policy: "candidate_parameters" });
    assert.ok(!lineage.isError, JSON.stringify(lineage));
    assert.equal(lineage.structuredContent.policy.decision, "ACCEPT");
    assert.ok(lineage.structuredContent.receipt.coverage.matched > 0);
    const badHash = await call("deepbom_audit", { path: fixture, expected_sha256: "0".repeat(64) });
    assert.equal(badHash.isError, true);
    const outside = await call("deepbom_audit", { path: source });
    assert.equal(outside.isError, true);
    const safetensors = path.join(workspace, "weight.safetensors");
    const header = Buffer.from(JSON.stringify({ weight: { dtype: "F32", shape: [1], data_offsets: [0, 4] } }).padEnd(72, " "));
    const length = Buffer.alloc(8); length.writeBigUInt64LE(BigInt(header.length));
    const value = Buffer.alloc(4); value.writeFloatLE(1);
    await writeFile(safetensors, Buffer.concat([length, header, value]));
    const tensorResult = await call("deepbom_audit", { path: safetensors, output_format: "json-compact", section: "summary" });
    assert.ok(!tensorResult.isError, JSON.stringify(tensorResult));
    const tensorSummary = JSON.parse(tensorResult.content[0].text).sections.summary;
    assert.equal(tensorSummary.artifact.sha256, createHash("sha256").update(await readFile(safetensors)).digest("hex"));
  } finally {
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 2000);
    await closed; clearTimeout(timer);
    await rm(workspace, { recursive: true, force: true });
  }
});
