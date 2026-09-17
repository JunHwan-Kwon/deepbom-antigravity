import { cp, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
if (args.includes("--help")) {
  console.log("Usage: node /path/to/deepbom/install.mjs --workspace /path/to/models\nInstalls the plugin for one explicit model directory. Does not change tool approvals.");
  process.exit(0);
}
if (args.length !== 2 || args[0] !== "--workspace") {
  throw new Error("Specify the model directory: node install.mjs --workspace /path/to/models");
}
if (Number(process.versions.node.split(".")[0]) < 20) throw new Error("Node.js 20 or newer is required.");
const workspace = await realpath(path.resolve(args[1]));
if (!(await stat(workspace)).isDirectory()) throw new Error("Workspace must be a directory.");
const enginePath = path.join(root, "node_modules", "deepbom");
const engine = JSON.parse(await readFile(path.join(enginePath, "package.json"), "utf8"));
if (engine.version !== "1.103.0") throw new Error("Expected DEEPBOM 1.103.0. From source, first run npm ci --ignore-scripts.");
const staging = await mkdtemp(path.join(tmpdir(), "deepbom-plugin-install-"));
try {
  const plugin = path.join(staging, "deepbom");
  await mkdir(plugin);
  for (const name of ["plugin.json", "mcp_config.json", "skills", "rules", "README.md", "LICENSE", "NOTICE", "VALIDATION.md", "install.mjs"]) {
    await cp(path.join(root, name), path.join(plugin, name), { recursive: true });
  }
  await cp(enginePath, path.join(plugin, "node_modules", "deepbom"), { recursive: true });
  const configPath = path.join(plugin, "mcp_config.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const server = config.mcpServers.deepbom;
  server.command = process.execPath;
  server.cwd = workspace;
  server.env.DEEPBOM_MCP_ALLOWED_ROOTS = workspace;
  await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
  const agy = process.env.DEEPBOM_AGY_BINARY || "agy";
  const child = spawnSync(agy, ["plugin", "install", plugin], { stdio: "inherit", shell: false });
  if (child.error) throw new Error(`Cannot start Antigravity CLI: ${child.error.message}. Put agy on PATH or set DEEPBOM_AGY_BINARY to its executable path.`);
  if (child.status !== 0) throw new Error(`Antigravity plugin installation failed (exit ${child.status}).`);
  console.log(`DEEPBOM installed. Allowed model directory: ${workspace}\nRestart Antigravity and open /mcp. No tool approval settings were changed.`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
