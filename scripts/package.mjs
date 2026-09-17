import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createHash } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "dist", "deepbom");
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const enginePath = path.join(root, "node_modules", "deepbom");
const engine = JSON.parse(await readFile(path.join(enginePath, "package.json"), "utf8"));
if (engine.version !== manifest.dependencies.deepbom) throw new Error("Installed engine does not match the pinned version. Run npm ci --ignore-scripts.");
await rm(target, { recursive: true, force: true });
await mkdir(path.join(target, "node_modules"), { recursive: true });
for (const name of ["plugin.json", "mcp_config.json", "skills", "rules", "README.md", "LICENSE", "NOTICE", "VALIDATION.md", "install.mjs"]) {
  await cp(path.join(root, name), path.join(target, name), { recursive: true });
}
await cp(enginePath, path.join(target, "node_modules", "deepbom"), { recursive: true });
await mkdir(path.join(target, "test"));
await cp(path.join(root, "test", "host-verification.json"), path.join(target, "test", "host-verification.json"));
await writeFile(path.join(target, "release.json"), JSON.stringify({
  plugin_version: manifest.version,
  engine_version: engine.version,
  engine_entry_sha256: createHash("sha256").update(await readFile(path.join(enginePath, "bin", "deepbom.mjs"))).digest("hex"),
  source: "https://github.com/JunHwan-Kwon/deepbom-antigravity",
}, null, 2) + "\n");
console.log(`Packaged DEEPBOM plugin ${manifest.version} with engine ${engine.version}: ${target}`);
