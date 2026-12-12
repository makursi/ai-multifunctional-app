#!/usr/bin/env node
/**
 * The CI chain, locally, in CI's order and stopping at the first failure, with
 * the step's own output rather than a summary
 * (`AGENTS.md`, `.github/workflows/ci.yml`).
 *
 *   pnpm gate          the checks that need no build
 *   pnpm gate --full   adds `build` and `e2e`
 *   pnpm gate --probe  the pre-flight alone: can this session run the chain?
 *   pnpm gate --list   print the steps and stop
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

/** @type {[name: string, command: string][]} */
const FAST = [
  ["fmt:check", "pnpm fmt:check"],
  ["check:readme", "pnpm check:readme"],
  ["check:docs", "pnpm check:docs"],
  ["check:docs --falsify", "pnpm check:docs --falsify"],
  ["check:comment-pointers", "pnpm check:comment-pointers"],
  ["check:comment-pointers --falsify", "pnpm check:comment-pointers --falsify"],
  ["check:instrument-comments", "pnpm check:instrument-comments"],
  ["check:instrument-comments --falsify", "pnpm check:instrument-comments --falsify"],
  ["check:primitive-comments", "pnpm check:primitive-comments"],
  ["check:primitive-comments --falsify", "pnpm check:primitive-comments --falsify"],
  ["check:banned-calls", "pnpm check:banned-calls"],
  ["check:banned-calls --falsify", "pnpm check:banned-calls --falsify"],
  ["lint", "pnpm lint"],
  ["typecheck", "pnpm typecheck"],
  ["test", "pnpm test"],
];

/** @type {[name: string, command: string][]} */
const SLOW = [
  ["build", "pnpm build"],
  ["e2e", "pnpm e2e"],
];

const args = process.argv.slice(2);
const unknown = args.filter((arg) => !["--full", "--probe", "--list"].includes(arg));
if (unknown.length > 0) {
  console.error(`gate: unknown argument ${unknown.join(" ")} (expected --full, --probe or --list)`);
  process.exit(2);
}

const steps = args.includes("--full") ? [...FAST, ...SLOW] : FAST;

if (args.includes("--list")) {
  for (const [name, command] of steps) console.log(`${name}\t${command}`);
  process.exit(0);
}

const CONFINED =
  "gate: this session cannot write outside the workspace or read a child's output through a pipe — ask a person to set the session preset to danger-full-access.";

/**
 * The steps get the pinned pnpm first on `PATH` and a temp inside the ignored
 * `.turbo/` (`AGENTS.md` Gotchas).
 */
function stepEnv() {
  const env = { ...process.env };

  const version = pinnedPnpm();
  const bin = version === null ? null : pnpmBin(version);
  if (bin !== null) {
    for (const key of Object.keys(env)) {
      if (key.toUpperCase() === "PATH") delete env[key];
    }
    env.PATH = [bin, process.env.PATH ?? ""].filter(Boolean).join(delimiter);
  }

  const temp = join(root, ".turbo", "gate-temp");
  if (createDir(temp)) {
    env.TEMP = temp;
    env.TMP = temp;
    env.TMPDIR = temp;
  }
  return env;
}

function pinnedPnpm() {
  try {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    return /^pnpm@(\d[^+\s]*)/.exec(manifest.packageManager ?? "")?.[1] ?? null;
  } catch {
    return null;
  }
}

function pnpmBin(version) {
  const homes = new Set();
  if (process.env.PNPM_HOME) homes.add(process.env.PNPM_HOME);
  for (const entry of (process.env.PATH ?? "").split(delimiter)) {
    if (entry === "") continue;
    homes.add(entry);
    if (basename(entry) === "bin") homes.add(dirname(entry));
  }
  for (const home of homes) {
    const bin = join(home, ".tools", "pnpm", version, "bin");
    if (existsSync(bin)) return bin;
  }
  return null;
}

function createDir(dir) {
  try {
    mkdirSync(dir, { recursive: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the sentence naming what stops the chain, or `null` when this session
 * can run it (`AGENTS.md` Gotchas).
 */
async function preflight() {
  const outside = probeOutsideWrite();
  if (outside !== null) return outside;
  return (await capturesOutput()) ? null : CONFINED;
}

function probeOutsideWrite() {
  const probe = join(tmpdir(), `.toolbox-gate-probe-${process.pid}`);
  try {
    writeFileSync(probe, "");
  } catch {
    return CONFINED;
  }
  try {
    rmSync(probe, { force: true });
  } catch {
    return `gate: the pre-flight could not remove its probe from ${tmpdir()} — remove it and run again.`;
  }
  return null;
}

function capturesOutput() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["-e", "process.stdout.write('ok')"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    let settled = false;
    let timer = 0;
    const settle = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    timer = setTimeout(() => {
      child.kill();
      settle(false);
    }, 10_000);
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", () => settle(false));
    child.on("close", (code) => settle(code === 0 && output === "ok"));
  });
}

/**
 * `inherit` keeps a step's output off the pipe a confined session denies
 * (`AGENTS.md` Gotchas).
 */
function run(command, env) {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: "inherit", env });
    child.on("error", (error) => {
      console.error(`gate: could not start \`${command}\`: ${error.message}`);
      resolve(1);
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

const started = process.hrtime.bigint();

const refusal = await preflight();
if (refusal !== null) {
  console.error(refusal);
  process.exit(2);
}

if (args.includes("--probe")) process.exit(0);

const env = stepEnv();
for (const [name, command] of steps) {
  console.log(`\n▶ ${name}`);
  const stepStarted = process.hrtime.bigint();
  const code = await run(command, env);
  const seconds = Number(process.hrtime.bigint() - stepStarted) / 1e9;
  if (code !== 0) {
    console.error(`\n✗ ${name} — exit ${code} after ${seconds.toFixed(1)}s`);
    console.error(`gate failed at ${name}; the steps after it did not run.`);
    process.exit(code);
  }
  console.log(`✓ ${name} (${seconds.toFixed(1)}s)`);
}

const seconds = Number(process.hrtime.bigint() - started) / 1e9;
console.log(`\n✓ gate passed — ${steps.length} steps in ${seconds.toFixed(1)}s`);
if (!args.includes("--full"))
  console.log("  (the build, the browser gate and the hit areas are CI's: `pnpm gate --full`)");
