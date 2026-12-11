#!/usr/bin/env node
/**
 * The CI chain, locally, in CI's order and stopping at the first failure, with
 * the step's own output rather than a summary
 * (`AGENTS.md`, `.github/workflows/ci.yml`).
 *
 *   pnpm gate          the checks that need no build
 *   pnpm gate --full   adds `build` and `e2e`
 *   pnpm gate --list   print the steps and stop
 */
import { spawn } from "node:child_process";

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
const unknown = args.filter((arg) => arg !== "--full" && arg !== "--list");
if (unknown.length > 0) {
  console.error(`gate: unknown argument ${unknown.join(" ")} (expected --full or --list)`);
  process.exit(2);
}

const steps = args.includes("--full") ? [...FAST, ...SLOW] : FAST;

if (args.includes("--list")) {
  for (const [name, command] of steps) console.log(`${name}\t${command}`);
  process.exit(0);
}

/**
 * Runs one step with its output going straight to ours.
 * `inherit` is the point: a piped child is what a sandboxed run denies, and a step's
 * own output — the file, the line, the expectation — is more useful than a summary.
 *
 * @param {string} command
 * @returns {Promise<number>}
 */
function run(command) {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: "inherit" });
    child.on("error", (error) => {
      console.error(`gate: could not start \`${command}\`: ${error.message}`);
      resolve(1);
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

const started = process.hrtime.bigint();
for (const [name, command] of steps) {
  console.log(`\n▶ ${name}`);
  const stepStarted = process.hrtime.bigint();
  const code = await run(command);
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
