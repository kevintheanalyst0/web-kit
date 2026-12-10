// Copies the kit (src + vendor) into a service repo as <target>/kit/, keeping the layout the worker relies on.
// Usage: node tools/sync-kit.mjs ../weekly-report
import { cpSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = process.argv[2];
if (!target) { console.error("Usage: node tools/sync-kit.mjs <service-repo-folder>"); process.exit(1); }
const dest = join(resolve(target), "kit");
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(join(root, "src"), join(dest, "src"), { recursive: true });
cpSync(join(root, "vendor"), join(dest, "vendor"), { recursive: true });
// dev tools (static server, browser runner) so a service can test itself without copying scripts around
mkdirSync(join(dest, "tools"), { recursive: true });
for (const f of ["serve.mjs", "browse.mjs", "browser-test.mjs", "device.html"]) cpSync(join(root, "tools", f), join(dest, "tools", f));
let commit = "unknown";
try { commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).toString().trim(); } catch { /* not a git checkout */ }
writeFileSync(join(dest, "VERSION"), `web-kit ${commit} synced ${new Date().toISOString().slice(0, 10)}\n`);
console.log(`kit copied to ${dest} (${commit})`);
