// Runs a check from a hook without looping and without leaving processes behind.
//   node .kiro/hooks/scripts/run-on-change.mjs <name> --watch <dir,dir,...> --timeout <seconds> -- <command...>
// - Skips (exit 0) when nothing in the watched folders (plus package.json and requirements files) changed
//   since this hook last ran, so a turn that only talks, or a retry with no edits, does not run it again.
// - After 3 failures in a row it stops handing the failure back (exit 0 with a note), so a check the agent
//   cannot fix does not keep the agent in a loop. A passing run resets the count.
// - Its own time limit (--timeout, default 160 s) sits below the hook timeout. When it runs out, or when the
//   hook itself is stopped, it ends the whole process tree (npm, test runners, preview servers, browsers),
//   so nothing keeps running after the hook. A timeout counts as a failure.
// - One run at a time per name: a second run while one is in progress exits at once.
// State lives in .tmp/hooks/ (local, not committed).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { ROOT } from "./lib.mjs";

const MAX_FAILURES = 3;
const args = process.argv.slice(2);
const name = args[0];
const sep = args.indexOf("--");
const before = sep >= 0 ? args.slice(1, sep) : args.slice(1);
const command = sep >= 0 ? args.slice(sep + 1).join(" ") : "";
const opt = (flag) => { const i = before.indexOf(flag); return i >= 0 ? before[i + 1] : undefined; };
const watched = (opt("--watch") || "src,tests,e2e").split(",").filter(Boolean);
const limitMs = Math.max(5, Number(opt("--timeout")) || 160) * 1000;
if (!name || !command) {
  process.stderr.write("usage: run-on-change.mjs <name> --watch <dirs> --timeout <s> -- <command>\n");
  process.exit(0);
}

// fingerprint: path, size and modification time of every file in the watched places
function fingerprint() {
  const h = crypto.createHash("sha1");
  const walk = (dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name === "node_modules" || e.name === "__pycache__" || e.name.startsWith(".")) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else { try { const st = fs.statSync(p); h.update(`${path.relative(ROOT, p)}|${st.size}|${st.mtimeMs}\n`); } catch {} }
    }
  };
  for (const d of watched) walk(path.join(ROOT, d));
  for (const f of ["package.json", "package-lock.json", "requirements.txt", "pyproject.toml"]) {
    try { const st = fs.statSync(path.join(ROOT, f)); h.update(`${f}|${st.size}|${st.mtimeMs}\n`); } catch {}
  }
  return h.digest("hex");
}

const stateDir = path.join(ROOT, ".tmp", "hooks");
const stateFile = path.join(stateDir, `${name}.json`);
const lockFile = path.join(stateDir, `${name}.lock`);
fs.mkdirSync(stateDir, { recursive: true });
let state = { fingerprint: null, failures: 0 };
try { state = { ...state, ...JSON.parse(fs.readFileSync(stateFile, "utf8")) }; } catch {}

const now = fingerprint();
if (now === state.fingerprint) {
  process.stdout.write(`${name}: no changes in ${watched.join(", ")} since the last run; skipped.\n`);
  process.exit(0);
}

// one run at a time; a lock older than the time limit belongs to a run that died and is taken over
try {
  const st = fs.statSync(lockFile);
  if (Date.now() - st.mtimeMs < limitMs + 30000) {
    process.stdout.write(`${name}: another run is in progress; skipped.\n`);
    process.exit(0);
  }
} catch {}
fs.writeFileSync(lockFile, String(process.pid));
const unlock = () => { try { fs.unlinkSync(lockFile); } catch {} };

// own process group on POSIX so the whole tree can be ended; on Windows taskkill /T does the same
const child = spawn(command, { cwd: ROOT, shell: true, detached: process.platform !== "win32", windowsHide: true });
let out = "";
const keep = (d) => { out += d; if (out.length > 200000) out = out.slice(-100000); };
child.stdout.on("data", keep);
child.stderr.on("data", keep);

function killTree() {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  else { try { process.kill(-child.pid, "SIGKILL"); } catch {} }
}
let timedOut = false;
const timer = setTimeout(() => { timedOut = true; killTree(); }, limitMs);
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  try { process.on(sig, () => { killTree(); unlock(); process.exit(1); }); } catch {}
}
process.on("exit", () => { killTree(); unlock(); });

child.on("close", (code) => {
  clearTimeout(timer);
  const failed = timedOut || code !== 0;
  // the command may write files in the watched folders (for example data/ from the check), so take the fingerprint again
  state = { fingerprint: fingerprint(), failures: failed ? state.failures + 1 : 0 };
  fs.writeFileSync(stateFile, JSON.stringify(state) + "\n");
  unlock();

  const lines = out.split(/\r?\n/);
  const tail = (lines.length > 60 ? ["...", ...lines.slice(-60)] : lines).join("\n");
  const why = timedOut ? `stopped after ${limitMs / 1000} s (time limit)` : "failed";
  if (!failed) {
    process.stdout.write(`${name}: passed.\n`);
    process.exit(0);
  }
  if (state.failures >= MAX_FAILURES) {
    process.stdout.write(`${name}: ${why} ${state.failures} times in a row; no longer handing it back automatically. Fix it by hand or ask the user.\n${tail}\n`);
    process.exit(0);
  }
  process.stderr.write(`${name}: ${why} (${state.failures} of ${MAX_FAILURES} before it stops retrying).\n${tail}\n`);
  process.exit(1);
});
