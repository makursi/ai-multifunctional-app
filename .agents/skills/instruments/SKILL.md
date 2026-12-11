---
name: instruments
description:
  Runs and edits the two browser instruments in apps/web/scripts. Use when asked
  to run touch-targets or ui-fingerprint; add a Claim, page, section, hook or
  reading; read a red hit-area run or diff two fingerprint files; change what an
  instrument measures; or explain one of the six scripts now that their
  knowledge lives here.
---

# instruments

`apps/web/scripts/` holds six scripts. Two are instruments — `touch-targets.mjs`
measures every `.touch-target` control's hit area, `ui-fingerprint.mjs`
snapshots the pages' structure and compares two snapshots. The others are the
shared connection layer (`cdp.mjs`, `cdp-response.mjs`), the launcher
(`instrument-browser.mjs`) and the Claim registry (`touch-target-claims.mjs`).
This skill is what the six scripts used to carry; what they may carry now is
`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md`'s rule.

**The rules are not in this skill.** `apps/web/docs/design/instruments.md` owns
what each instrument reads, how a Reading is taken, the shared reading
semantics, what each deliberately refuses to read, and every exit-1 condition.
Read the module before changing a rule; read this skill to run the instruments,
edit them, or explain a reading.

## Where each piece lives

| Question                                                       | Read                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Run either instrument, or read its report                      | this file, below                                                                      |
| Why `touch-targets.mjs` reads, waits, lands or restores        | `references/touch-targets.md`                                                         |
| A Claim's own prose, its route to red, the falsification table | `references/touch-target-claims.md`                                                   |
| Why the fingerprint captures, walks, pools or compares         | `references/ui-fingerprint.md`                                                        |
| Why the connection layer, the launcher or `classify` behaves   | `references/cdp.md`, `references/cdp-response.md`, `references/instrument-browser.md` |
| Add a Claim, page, section, hook or reading                    | `references/adding.md`                                                                |
| What an instrument is allowed to say (the tier boundary)       | `references/tier.md`                                                                  |

## Tier boundary

A **gate** (`apps/web/e2e/`, Playwright) asserts what the site does; an
**instrument** measures what it draws and how big a hit area is. The axe check
is the gate's; hit areas and snapshots are the instruments'. A new assertion
about behaviour belongs in `apps/web/e2e/`; a new measurement belongs here.
`docs/adr/0012-playwright-for-the-browser-gate.md` owns the split, and
`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` records why this
skill exists.

## Run either instrument

One build, one server, one browser, then the command. The browser is never
restarted: a browser that dies mid-run is a failure.

1. **Build and serve the production app.** The store is faked because a stored
   picture is uploaded through the write route and drawn back through the read
   route, and `image-measure` needs that picture (`BLOB_FAKE=1`):

   ```sh
   pnpm build
   BLOB_FAKE=1 pnpm --filter @toolbox/web start -p 3111
   ```

   _Done when_ `curl -sf http://127.0.0.1:3111/` exits 0. On PowerShell, set
   `$env:BLOB_FAKE = 1` before the `start` command; the prefix form above is the
   CI shell's.

2. **Start the shared browser.** One command starts the Chromium
   `@playwright/test` pins, headless, with remote debugging on `CDP_PORT`
   (default 9333). Extra arguments go to Chromium as they are; CI passes its
   runner's flags this way:

   ```sh
   pnpm --filter @toolbox/web instrument-browser
   pnpm --filter @toolbox/web instrument-browser --no-sandbox --disable-dev-shm-usage
   ```

   _Done when_ `curl -sf http://127.0.0.1:9333/json/version` exits 0. If it does
   not, the launcher's own error names the missing Chromium and the install
   command; a browser that has gone away later is the connection layer's
   failure, and its message carries the launch command to paste.

3. **Run the hit-area instrument.** The sweep and its falsification mode are two
   runs of the same guard:

   ```sh
   pnpm --filter @toolbox/web touch-targets http://127.0.0.1:3111
   pnpm --filter @toolbox/web touch-targets --falsify http://127.0.0.1:3111
   ```

   `http://127.0.0.1:3111` is the default; `CDP_PORT` moves the browser port for
   both halves. _Done when_ the sweep exits 0, the falsification run prints
   every Claim's route and exits 0, and no line says a declaration matched
   nothing.

4. **Run the fingerprint.** Capture a "before" file, make the change, rebuild
   and restart the server, then capture an "after" file and compare. Two
   captures of one build are the re-run check that the capture is deterministic;
   a change is judged across two builds:

   ```sh
   pnpm --filter @toolbox/web fingerprint capture http://127.0.0.1:3111 before.json
   # make the change, then: pnpm build, restart the server
   pnpm --filter @toolbox/web fingerprint capture http://127.0.0.1:3111 after.json
   pnpm --filter @toolbox/web fingerprint compare before.json after.json
   ```

   _Done when_ `compare` exits 0 and prints `ALL IDENTICAL`, or every `FAIL`
   line names a view state and a property the change was meant to move.

5. **Stop cleanly.** Kill the launcher, then the server. The launcher forwards
   `SIGTERM`/`SIGINT` to Chromium and removes its throwaway profile. _Done when_
   ports 9333 and 3111 no longer answer, so the next run cannot reuse a server
   or a browser from this one.

CI runs the hit-area half in the `Hit areas` step of `.github/workflows/ci.yml`,
on the build the gate just drove; the fingerprint never runs in CI because its
"before" is a file a person saved on one machine.

## Read a run

The hit-area sweep prints one group per page and section, one line per Claim,
and the controls' lines under `hit-areas`. A `PASS` line is a reading the guard
accepts; a `FAIL` line names the thing that moved. Exit 1 is reserved for the
conditions the design module's `touch-targets` section enumerates; that list is
the one statement, and this skill does not copy it.

Distinguish a page defect from a harness failure before editing anything:

| The report says                                            | It means                                                                |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `the browser on port … is gone`                            | the launcher is dead; start it again — the run does not restart it      |
| `the page never hydrated` / `never stopped changing`       | the page, not the Claim; the module's `cdp` section owns the waits      |
| `no file input matching …` / `… did not arrive`            | the state hook could not reach the state the Claim is measured in       |
| `nothing matches …` / `never names …` / `do not carry`     | a declaration is wrong or the page lost a class or an anchor            |
| a `FAIL` naming a box, a top, a width or a scroll position | a page defect in the measured geometry; fix the page, not the threshold |

`--falsify` is the proof that the guards can fail. It measures each Claim on a
green page, injects one unlayered rule, re-runs **that same Claim**, requires it
to go red, removes the rule, and requires green again. A green injection, a
Claim that was already red, or a page that does not come back green is a
falsification failure — a guard that cannot fail is not a guard.

The fingerprint's comparison prints `PASS`/`FAIL` per page and per view state
(`page @width-scheme`), then `ALL IDENTICAL` or `N difference(s)`. A `FAIL` line
is a structural difference; the first differing line and both JSON readings are
printed with it. One known exception:
`cover @…-dark: computed styles are identical` can fail on a colour read
mid-transition (#189); it is not a code regression and it is not fixed by
widening a threshold.

## Code map

The map below is the way in;
`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` owns why there is
nothing else to read first. Each group below is a region of the file, in order;
the reference file explains every symbol in it.

| Script                    | Groups                                                                                        | Reference                           |
| ------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------- |
| `touch-targets.mjs`       | cases and thresholds · page hooks · readings · claims registry · falsification table · runner | `references/touch-targets.md`       |
| `touch-target-claims.mjs` | claims registry · falsification table                                                         | `references/touch-target-claims.md` |
| `ui-fingerprint.mjs`      | pages and anchors · readings · capture pool · compare                                         | `references/ui-fingerprint.md`      |
| `cdp.mjs`                 | timeouts · `connect`/`openTab` · `attach` · waits · `navigate`/`setFile`                      | `references/cdp.md`                 |
| `cdp-response.mjs`        | `classify`                                                                                    | `references/cdp-response.md`        |
| `instrument-browser.mjs`  | the launch command                                                                            | `references/instrument-browser.md`  |

The manifest `apps/web/scripts/instruments.manifest.json` is the single list of
these scripts and the design-module section that owns each one. Both the doc
check and the no-comments check read it; a new script is added there, never in a
second list.

## Add or change something

Do not edit a script before reading its reference file and the design module
section the manifest names. The workflows are:

- **A Claim** — `references/adding.md#a-claim`. Add the reading if it is new,
  then the registry record, then the falsification route and entry, then the
  export, then the design module's exit-1 sentence. _Done when_ the sweep is
  green, `--falsify` turns the new Claim red and back green, and the roster
  prints its route.
- **A page** — `references/adding.md#a-page`. Declare the controls by name, the
  carriers, the file input or convert state, the sections, the outgoing scope,
  and the hooks the page needs, then the fingerprint's anchors. _Done when_ both
  instruments are green on the new page and every declaration matched.
- **A section** — `references/adding.md#a-section`. Add the tab, its controls,
  its carriers and its presence pair. _Done when_ the section sweep and the
  fingerprint both read it, and the unopened panels are absent in both
  directions.
- **A hook or reading** — `references/adding.md#a-hook-and-a-reading`. Add the
  state declaration, the expression (no backticks), the visitor gesture, the
  wait, the restore, and the export. _Done when_ the state is reached and left
  the way it was found, the sweep is green, and `--falsify` still passes.
- **What an instrument measures** — change the design module's rule in the same
  commit as the script, then run both instruments and `pnpm gate --full`. A
  deliberate output change needs a fresh fingerprint baseline; a move must print
  the same bytes.

No new dependency and no new CI step: `pnpm check:instrument-comments` (with
`--falsify`) holds the rule
`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` makes for the six
scripts.
