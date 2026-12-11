# Adding to the instruments

Four procedures, in the order the work happens. Each ends on a checkable
completion criterion: do not start the next step until it is met, and do not
report the procedure done before its final gate. Every step names the file it
touches; the rules the change must satisfy are in
`apps/web/docs/design/instruments.md`, and the reasons beside the existing code
are in `references/touch-targets.md` and its siblings.

The manifest `apps/web/scripts/instruments.manifest.json` never changes for a
Claim, page, section, hook or reading: it lists scripts, not features. It
changes only when a new `.mjs` arrives in the instruments directory.

## A Claim

A Claim is one named unit with its own reading, predicate and route to red. It
is data in `CLAIMS` (`touch-target-claims.mjs`), and it is proved by the sweep
and by `--falsify`.

1. **Settle the sentence and the subject.** Write the Claim's `about` as one
   sentence a reader can judge, name the page or section it applies to, and
   decide whether it is taken once per section or once per page (`per`). Name
   the numbers the predicate will compare. _Done when_ the sentence names one
   measurable thing and every number in it has an owner — the script's constant
   or a declared page value, never the value under test.

2. **Find or build the reading.** Search the existing expressions in
   `touch-targets.mjs` first: several Claims share a measurement through
   `ctx.read`, and a second expression for the same box is the drift the file
   exists to prevent. If the reading is new, add it to the readings group as a
   function returning a template literal. Interpolate inputs with
   `JSON.stringify`; write no backtick anywhere in the expression, including in
   comment-shaped text; call `assertNoDanglingInterpolation` when the emitter
   interpolates. _Done when_ the expression returns exactly the boxes, labels or
   numbers the predicate will read, and `node --check` passes.

3. **Reach the state, if the Claim needs one.** A reading of a surface that only
   exists in some state needs a `prepare` that gets there the way a visitor
   does: a pointer sequence for a handler on `mousedown`, a real key for a
   keyboard handler, `Input.insertText` for typing, a real press for a caret.
   Wait for the state by its own name (`aria-expanded`, `aria-selected`, the
   menu element, the save sentence), never for an absence and never for a sleep.
   Restore the scroll, the draft and any menu the hook opened. _Done when_
   running the `prepare` twice leaves the page in the same state, and a missing
   state is a `missing` answer rather than a silent pass.

4. **Add the record.** Put the Claim in `CLAIMS` in report order — the order is
   the report's order, and a Claim that edits the document goes after the Claims
   whose state it would rewrite. Fill `name`, `about`, `per`, optional `only`,
   `prepare`, `read`, `judge` and `falsification`. `judge` is synchronous and
   reads nothing but its reading and the context; every line it returns is
   either a `PASS`/`FAIL` sentence with the numbers or a `FAIL` naming what did
   not arrive. _Done when_ the module evaluates (no top-level read of an
   instrument binding), the record is complete, and `coverageProblems()` is
   empty.

5. **Declare the route to red.** An injection-proved Claim gets
   `falsification: { injection: true }` and one `FALSIFY` entry naming the
   selector, property, value, `case`, optional `page` and optional `touch`, plus
   a `note` saying why it binds there and which line it reddens. A source-proved
   Claim gets `falsification: { source: "…" }` and no entry. The injection must
   be synchronous in effect, must reach the hit area rather than only the box,
   and must bind at its own case — an entry measured where its property does not
   bind proves nothing. _Done when_ the roster prints the route, the injection
   turns **only** this Claim red, and the page comes back green after removal.

6. **Export what the registry imports.** If the claims module needs a new
   reading, helper or constant, add it to the one export block at the end of
   `touch-targets.mjs`, not to an `export` at the definition. _Done when_
   `touch-target-claims.mjs` imports a name that exists and the deliberate
   cycle's top-level rule still holds.

7. **Write the rule down.** Add the new exit-1 condition to the design module's
   `touch-targets` section, in the same commit, and add the Claim's prose to
   `references/touch-target-claims.md`. A Claim with no rule sentence is a guard
   nobody can audit. _Done when_ the module and the reference name the Claim,
   and no document still points at a comment for it.

8. **Prove it.** Run `pnpm --filter @toolbox/web touch-targets <url>` and then
   `touch-targets --falsify <url>`. _Done when_ the sweep exits 0, the falsify
   run prints every route including the new one, the new Claim is shown red at
   least once, and the run exits 0 after restoring. Then run `pnpm gate`.

## A page

A page is a route the sweep visits and the fingerprint covers. Adding one
touches both instruments, the page's own anchors, and the design module's page
list.

1. **Declare it to the hit-area instrument.** Add a `PAGES` entry in
   `touch-targets.mjs`: `name`, `path`, and `controls` — every control the page
   must carry, **by name**, not by count. Add `carriers` for controls no name
   identifies, `fileInput` when controls exist only after a file, `convert` when
   they exist only after a Batch, `fileCount` when a list must scroll, `layout`,
   `pinned`, `sections` and `outgoing` when the page needs them, and the hook
   declarations (`files`, `table`, `slash`, `upload`, `image`, `selection`,
   `convertMenu`, `reading`, `block`, `row`) for each transient surface the page
   has. _Done when_ every declared name is on the page in the state the sweep
   drives it to, every carrier matches at least one element, and a control that
   is absent at load is a hook's subject rather than a `controls` name.

2. **Declare it to the fingerprint.** Add a `PAGES` entry in
   `ui-fingerprint.mjs` with its `anchors` — the `data-slot` values the page
   must carry — plus `fileInput` and `convert` when a region only exists after
   them. A region the page carries but the list does not name still shows up in
   the outline as a difference; an anchor declared for a state the capture is
   never in fails every run. _Done when_ every declared anchor matches in the
   page's resting state and in every captured view state that can carry it.

3. **Add the anchors the page is missing.** A `data-slot` is a name for a
   region, not a style and not behaviour; it changes no pixel. Add it in the
   page's own component under `apps/web/src`. _Done when_ `anchorSelector` finds
   it and the region's nesting is in the outline.

4. **Prove both tiers.** Run the hit-area sweep, then a fingerprint capture.
   _Done when_ the sweep is green with no declaration matching nothing, the
   fingerprint capture prints no anchor failure, and `--falsify` still passes (a
   new page does not change the Claims; it changes the sweep's data).

5. **Write the rule down.** Add the page to the module's page list and to the
   reference's page map, and update the Claim prose if the new page has a Claim
   the others did not. _Done when_ the module and this skill both name the page,
   and the fingerprint baseline is intentionally refreshed or the change is
   shown to be a move.

## A section

A section is one panel of an editor that shows one at a time. It adds a tab, its
controls, its carriers and a presence pair.

1. **Declare the section** in the page's `PAGES` entry: `tab`, `controls` (the
   names in that panel), `carriers` for the controls no name identifies, and
   `presence` with `present` (the panel that must be showing) and `absent` (the
   other panels that must not). The page-level names still have to be there for
   every section: the shell and the tab row. _Done when_ `present` names this
   panel, `absent` names every other one, and every control is unique to its
   section or present in all of them.

2. **Add the panel's anchor if the fingerprint covers it.** Only the default
   panel's anchor belongs in the page's `PAGES` entry when the unpicked panels
   are unmounted; the other panels are covered by `section-presence`, not by the
   fingerprint. _Done when_ the fingerprint's declared anchors all match in the
   captured state, and the unopened panels are absent in both directions.

3. **Prove it.** The sweep opens each section in turn and scans the shell each
   time; the fingerprint reads only the resting state. _Done when_ the section
   is visited, every named control is found while it is open, no other section's
   control is on the page, and `--falsify` still passes.

4. **Write the rule down.** Add the section to the page's map in the design
   module if the module enumerates its sections, and to the reference's page
   entry. _Done when_ both name the section and the presence pair.

## A hook and a reading

A hook reaches a state the page does not load in; a reading is the synchronous
expression taken in that state. They are added together when the state is new.

1. **Declare the state** on the page in `PAGES`, under the hook's key, with the
   selectors the state needs (trigger, menu, rows, panel, input, undo). _Done
   when_ every selector is a page declaration or a site
   `data-slot`/`aria-label`, not a library class, and every one matches in the
   reached state.

2. **Write the expression.** Add it to the readings group as a function
   returning a template literal. Use `JSON.stringify` for every interpolated
   string; interpolate `LABEL` and `WALK` rather than copying them; write no
   backtick inside the literal, including in comment-shaped lines; call
   `assertNoDanglingInterpolation` if the emitter interpolates. Land whole
   pixels before walking a control, and read a fixed box before a walk that
   scrolls. _Done when_ `node --check` passes, the expression reads only the
   rendered page, and every number it returns has a name in the Claim's prose.

3. **Write the hook.** Reach the state with the gesture the page expects: a
   pointer sequence when the handler acts on `mousedown`, a real Enter when the
   menu is a registry menu, `Input.insertText` when typing, a real press when a
   caret must land. Wait for the state by its own name, never for an absence.
   Put the scroll, the draft and every menu back the way they were found. A
   state that cannot be reached is a `missing` answer, not silence. _Done when_
   the hook can run twice in a row from a clean page and leave it identical, and
   its failure path returns `missing` with what was not found.

4. **Wire it into the reading.** Add the extra reading to `hit-areas` when it is
   a control floor; add a Claim when it judges geometry; add the expression to
   the one export block when the claims module imports it. _Done when_ the
   report prints the new lines and the injection (or the state) proves the
   Claim.

5. **Prove it.** Run the sweep, then `--falsify`. _Done when_ both exit 0, the
   state is reached and restored, and no Claim that ran before the hook now
   reads a page the hook changed.

6. **Write the rule down.** The design module's `touch-targets` section owns
   what the reading means and what makes the run exit 1; update it in the same
   commit. Add the hook and the arithmetic to `references/touch-targets.md`.
   _Done when_ the module names the reading, the reference carries the
   arithmetic, and nothing beyond what
   `docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` allows was
   added to the script.
