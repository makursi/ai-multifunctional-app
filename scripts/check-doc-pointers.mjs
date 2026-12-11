#!/usr/bin/env node
/**
 * The instruments under `apps/web/scripts/` are not a list anyone maintains by
 * hand: `apps/web/scripts/instruments.manifest.json` maps each script to the
 * section of the Design doc module that owns its rules. This check keeps that
 * manifest and the directory true to each other, in both directions:
 *
 *   - every `.mjs` in the directory is in the manifest, so a new instrument
 *     cannot arrive uncovered;
 *   - every manifest entry names a script that exists, so a rename or a delete
 *     is a failure rather than a dangling row;
 *   - every entry names a section that exists as a heading in the module, so a
 *     heading rename breaks the mapping where a reader would see it;
 *   - the module names every script's file name back, the direction the old
 *     first-line pointer owned.
 *
 * The pointer comment lines the scripts used to carry are gone (#311); the
 * manifest is what replaced them, and it is also the single list the
 * no-comments check reads. Nothing here resolves the anchor any further than
 * the heading it names.
 *
 * `--falsify` proves the check can go red. It is in memory and writes no file:
 * the audit takes the directory's files, the manifest and a document reader as
 * arguments, so an injection is one array or one map different from the one on
 * disk. It injects (a) a script the manifest does not carry, (b) an entry
 * naming a script that does not exist, (c) an entry naming a section the module
 * does not have and (d) a document that has stopped naming one script,
 * requires each injection to produce the failure it stands for, and then
 * requires the untouched tree to come back green. An injection that leaves its
 * claim green exits 1, the way the hit-area instrument's own `--falsify` does.
 *
 * Run with `pnpm check:docs`; CI runs it and its falsification mode.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const instrumentsDirectory = "apps/web/scripts";
const manifestFile = `${instrumentsDirectory}/instruments.manifest.json`;

/** One pass over the manifest and the directory. `read` returns `undefined` for a missing document. */
function audit(tree, read) {
  const problems = [];
  const document = read(tree.manifest.module);
  if (document === undefined) {
    problems.push(
      `${tree.manifest.module} does not exist — the manifest names the module that owns the rules`,
    );
    return problems;
  }

  const headings = new Set(
    [...document.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => `#${slug(match[1])}`),
  );

  for (const script of tree.files) {
    if (!Object.hasOwn(tree.manifest.scripts, script)) {
      problems.push(
        `${instrumentsDirectory}/${script} is in the instruments directory but not in ${manifestFile} — the manifest is the list`,
      );
    }
  }

  for (const [script, section] of Object.entries(tree.manifest.scripts)) {
    if (!tree.files.includes(script)) {
      problems.push(
        `${manifestFile} maps ${script}, which does not exist in ${instrumentsDirectory}/`,
      );
      continue;
    }
    if (!headings.has(section)) {
      problems.push(
        `${manifestFile} maps ${script} to ${section}, but ${tree.manifest.module} has no heading with that anchor`,
      );
    }
    if (!document.includes(script)) {
      problems.push(
        `${tree.manifest.module} never names ${instrumentsDirectory}/${script} — the document that owns a script's rules names the script back`,
      );
    }
  }

  return problems;
}

/** A heading as GitHub anchors it: lower case, code ticks dropped, spaces to hyphens. */
function slug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

const files = readdirSync(resolve(root, instrumentsDirectory), { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".mjs"))
  .map((entry) => entry.name)
  .toSorted();

const manifest = JSON.parse(readFileSync(resolve(root, manifestFile), "utf8"));

const documents = new Map();

function readDocument(document) {
  if (!documents.has(document)) {
    try {
      documents.set(document, readFileSync(resolve(root, document), "utf8"));
    } catch {
      // A path the manifest names is allowed to be absent: that is the failure
      // the audit reports, not a crash.
      documents.set(document, undefined);
    }
  }
  return documents.get(document);
}

/** A check's whole output is its result. */
// oxlint-disable-next-line no-console -- a check's whole output is its result.
const say = (message) => console.log(message);

function report(problems) {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.error(
    `the instruments' manifest is not true — each script under ${instrumentsDirectory}/ is in ${manifestFile}, every entry names a real script and a real section, and the module names every script back:\n\n` +
      problems.map((problem) => `  ${problem}`).join("\n"),
  );
}

const injections = [
  {
    claim: "a script in the directory the manifest does not carry",
    tree: (tree) => ({ ...tree, files: [...tree.files, "not-yet-an-instrument.mjs"] }),
    expect: (problems) =>
      problems.some(
        (problem) => problem.includes("not-yet-an-instrument.mjs") && problem.includes("not in"),
      ),
  },
  {
    claim: "an entry naming a script that does not exist",
    tree: (tree) => ({
      ...tree,
      manifest: {
        ...tree.manifest,
        scripts: { ...tree.manifest.scripts, "ghost-instrument.mjs": "#cdp" },
      },
    }),
    expect: (problems) =>
      problems.some(
        (problem) => problem.includes("ghost-instrument.mjs") && problem.includes("does not exist"),
      ),
  },
  {
    claim: "an entry naming a section the module does not have",
    tree: (tree) => ({
      ...tree,
      manifest: {
        ...tree.manifest,
        scripts: { ...tree.manifest.scripts, "cdp.mjs": "#a-section-that-does-not-exist" },
      },
    }),
    expect: (problems) =>
      problems.some(
        (problem) =>
          problem.includes("cdp.mjs") && problem.includes("#a-section-that-does-not-exist"),
      ),
  },
  {
    claim: "a document that has stopped naming one script",
    read: (document) => {
      const text = readDocument(document);
      return text === undefined ? undefined : text.replaceAll("cdp.mjs", "an-unnamed-script");
    },
    expect: (problems) => problems.some((problem) => problem.includes("never names")),
  },
];

function falsify() {
  say("Falsification run — the check's own claims, injected one at a time");

  const tree = { files, manifest };
  const baseline = audit(tree, readDocument);
  if (baseline.length > 0) {
    report(baseline);
    say("");
    say("FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing");
    process.exitCode = 1;
    return;
  }
  say(
    `  green — the tree as it is, ${files.length} scripts mapped to ${manifest.module} and named back`,
  );

  let failures = 0;
  for (const injection of injections) {
    const problems = audit(
      injection.tree === undefined ? tree : injection.tree(tree),
      injection.read ?? readDocument,
    );
    const red = injection.expect(problems);
    if (!red) failures++;
    say(`  ${red ? "red" : "STILL GREEN"} — ${injection.claim} (${problems.length} problem(s))`);
  }

  const after = audit(tree, readDocument);
  if (after.length > 0) {
    failures++;
    report(after);
    say("STILL RED — the tree did not come back green after the injections");
  } else {
    say("  green — the tree as it is, after every injection");
  }

  say(
    failures === 0
      ? "\nALL FALSIFIED — every injection turned its claim red, and the tree came back green"
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

if (process.argv.slice(2).includes("--falsify")) {
  falsify();
} else {
  const problems = audit({ files, manifest }, readDocument);
  if (problems.length > 0) {
    report(problems);
    process.exit(1);
  }
  say(
    `${files.length} instruments are mapped to a section that names them back: ` +
      `${files.join(", ")}.`,
  );
}
