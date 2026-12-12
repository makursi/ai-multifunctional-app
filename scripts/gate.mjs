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
import { homedir } from "node:os";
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
 * The environment every step runs with: the pinned package manager's own binary
 * directory first on `PATH` and a temp inside the ignored `.turbo/`
 * (`AGENTS.md` Gotchas).
 *
 * @returns {NodeJS.ProcessEnv}
 */
function stepEnv() {
  const version = pinnedPnpm();
  if (version === null) return process.env;
  const bin = pnpmBin(version);
  if (bin === null) return process.env;

  const env = { ...process.env };
  const path = process.env.PATH ?? "";
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === "PATH") delete env[key];
  }
  env.PATH = [bin, path].filter(Boolean).join(delimiter);

  const temp = join(root, ".turbo", "gate-temp");
  if (creates(temp)) {
    env.TEMP = temp;
    env.TMP = temp;
    env.TMPDIR = temp;
  }
  return env;
}

/**
 * The version the root manifest pins, when it pins pnpm.
 *
 * @returns {string | null}
 */
function pinnedPnpm() {
  try {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    return /^pnpm@(\d[^+\s]*)/.exec(manifest.packageManager ?? "")?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * The pinned version's self-managed binary directory on this machine.
 *
 * @param {string} version
 * @returns {string | null}
 */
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

/**
 * Whether `dir` can be created.
 *
 * @param {string} dir
 * @returns {boolean}
 */
function creates(dir) {
  try {
    mkdirSync(dir, { recursive: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * The two limits a confined session imposes — a write outside the workspace and
 * a child whose output is captured — so the chain stops before its first step
 * (`AGENTS.md` Gotchas).
 *
 * @returns {Promise<boolean>}
 */
async function preflight() {
  return writesOutside() && (await capturesOutput());
}

/**
 * Whether the session can write beside the workspace, which is outside it.
 *
 * @returns {boolean}
 */
function writesOutside() {
  const outside = dirname(root) === root ? homedir() : dirname(root);
  const probe = join(outside, `.toolbox-gate-probe-${process.pid}`);
  try {
    writeFileSync(probe, "");
  } catch {
    return false;
  }
  try {
    rmSync(probe, { force: true });
  } catch {
    // The probe is empty and outside the repository; a failed cleanup is not a
    // reason to stop a run.
  }
  return true;
}

/**
 * Whether a child's output can be read through a pipe.
 *
 * @returns {Promise<boolean>}
 */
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
 * Runs one step with its output going straight to ours.
 * `inherit` is the point: a piped child is what a sandboxed run denies, and a step's
 * own output — the file, the line, the expectation — is more useful than a summary.
 *
 * @param {string} command
 * @param {NodeJS.ProcessEnv} env
 * @returns {Promise<number>}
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

if (!(await preflight())) {
  console.error(CONFINED);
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
