# The connection layer and the launcher

`cdp.mjs`, `cdp-response.mjs` and `instrument-browser.mjs` are one subject: how
a script reaches a browser that is already running, and what it may assume about
that browser. The design module's `cdp` section owns the rules; this file
carries the reasons beside the functions.

## `cdp.mjs`

### Timeouts

| Constant             | Value | Why                                                                                                                                                                       |
| -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONNECT_TIMEOUT_MS` | 10 s  | the handshake — the target listing and the socket opening — may take this long; a socket that has not opened by then is a failure, not a slow browser                     |
| `COMMAND_TIMEOUT_MS` | 30 s  | one command may go unanswered this long. The point is not to police a slow page; it is to stop a dead browser from hanging the run until CI's own ceiling, which is hours |
| `PROBE_TIMEOUT_MS`   | 2 s   | the "are you still there" probe runs before every navigation, so it is on the hot path of a forty-second sweep, and a live browser answers in single-digit milliseconds   |

### `startCommand(port)` and `gone(port, what)`

`startCommand` is the one launch text as a person would paste it (#303):
`CDP_PORT=<port> pnpm --filter @toolbox/web instrument-browser`. It points at
the package script; nothing here restates Chromium's own flags.

`gone` builds the one sentence every "the browser is not there" failure uses. It
carries three things: the port, a command that can be pasted into a shell, and
"a browser that dies mid-run is a failure, never a restart". The probe and the
socket-closed path share it because "was never started" and "died halfway" are
the same thing to the person acting on it; the runtime's own `fetch failed` says
nothing they can do.

### `STILL` and the stillness constants

`STILL` is "this page has stopped changing" as one page-side expression: nothing
is animating, the document is loaded, and neither a resource nor a DOM mutation
has arrived since the last sample.

The observer is installed on the **first** sample. A mutation that lands between
the navigation resolving and that first sample is therefore in the past — the
right place for it, because a later reading cannot see it changing.

`STILLNESS_ATTEMPTS` is 40 and `STILLNESS_INTERVAL_MS` is 100: two consecutive
equal samples are what make this a wait rather than a snapshot. One reading of
"nothing in flight" can be satisfied by the instant before a chunk is requested.
Four seconds of a page that never settles is a failure with a sentence; a silent
longer wait would turn a defect into a slow pass.

### `connect(port)`

Attaches to the **first page target** in `/json/list`, not to a tab it opens. It
throws a sentence naming Node 22+ when `WebSocket` is absent, and it
distinguishes three failures: nothing answered the listing, the answer was not a
list (something else is on the port), and there is no page target. Each uses the
launch command from `startCommand`.

`touch-targets` is the only caller; the fingerprint opens its own tabs.

### `closeTab(port, id)`

Closes a tab through `/json/close/<id>`, not only detaching from it: a tab
nobody closes outlives the reading, and the next run's `/json/list` would find
it first. Best effort — a browser that is already gone has no tab left to close,
and that is not what a caller's failure should be about.

### `openTab(port)`

Opens one tab with `PUT /json/new?about:blank` (Chrome 111+ accepts only `PUT`),
then attaches to the answer's own `webSocketDebuggerUrl`. It addresses the tab
it just created, never "the first page in the listing": a concurrent capture
would find another capture's tab there.

The returned client's `close()` closes the tab as well as the socket, through
`closeTab`, best effort. The caller that opened a tab owns it, and a failed
reading must not leave an empty tab for the next run to measure. If attaching
fails, the tab is closed before the cause is rethrown.

### `attach(port, socketUrl)`

The commands, the waits and the client over one target's DevTools socket. It is
the half `connect` and `openTab` share; which target it is attached to is the
caller's decision, and only `openTab` takes on closing it.

- **`settle(key, answer)`** answers one command or throws its error, clearing
  its timer. **`abandon(reason)`** settles every in-flight command with the
  `gone` sentence; deleting keys while walking a Map's keys is safe because the
  iterator steps over what is gone.
- **Messages without an `id` are events**, not answers to anything this module
  sent; they are ignored.
- **`command(method, params)`** rejects after `COMMAND_TIMEOUT_MS` with the
  method name and the quiet time. It is the only thing that sends on the socket.
- **`alive()`** probes `/json/version`, not the socket: the socket belongs to
  one tab, and the question is whether the browser behind it is still there. A
  failure throws the same `gone` sentence with why and how long.
- **`send(method, params)`** is the one door every command leaves through, so
  `Page.navigate` always probes first and the probe cannot be forgotten.
- **A navigation failure is answered, not rejected**: the failure travels in
  `result.errorText`. This function throws it as `the page did not load: …`,
  because a caller that ignored it would measure whatever the browser happened
  to be showing, which is a page no server ever served.
- **`evaluate(expression)`** sends `Runtime.evaluate` with `returnByValue` and
  `awaitPromise`, and throws `exceptionDetails`' description when the expression
  throws.
- **`waitForHydration()`** waits for React's own bookkeeping — a `__reactFiber`
  key on a host element — not for a sleep. The signal is React's, not this
  site's, which is what makes it a wait rather than an assertion. 60 × 100 ms,
  then a sentence: "the page never hydrated".
- **`waitForStillness()`** samples `STILL`; `settle` is this function returned
  under another name, because "ready to measure" has one definition (ADR-0015).
- **`navigate(url, { beforeHydration })`** is the three halves of "the
  navigation succeeded": the arrival check in `send`, `waitForHydration`, then
  `waitForStillness`. `beforeHydration` runs after the navigation is answered
  and before either wait. A caller that owns several tabs uses it to keep a new
  tab in the foreground until its first frame: a tab hidden before that frame
  never starts its entrance animation, and the stillness wait would wait forever
  (#305). The single-tab `connect` caller passes no hook, and its navigation is
  unchanged.
- **`setFile(selector, paths)`** finds the file input by selector and sets the
  files with `DOM.setFileInputFiles`. React receives them: the input keeps its
  own `change` event and CDP only puts the files on it. `paths` may be one path
  or a list: one reading needs a page list long enough to scroll (#200), the
  repository has one fixture, and the same path eight times is eight rows; the
  page receives one change event, exactly as a drop of several files does. A
  string makes the one-path call.

The client returns `close`, `evaluate`, `navigate`, `send`, `setFile` and
`settle`.

## `cdp-response.mjs`

`classify(response)` is a pure function — one answer in, one verdict out — so
the socket is not the place a sentence's meaning is decided, and this is the
layer's only seam that a Node unit test can pin without a browser or a socket
(`apps/web/scripts/__tests__/cdp-response.test.ts`).

- `{ ok: true }` when the answer carries `result`, including an empty one (the
  enabling commands return `{}`).
- A protocol error is
  `{ ok: false, reason: "a protocol error — code …, \"…\"" }`, naming whichever
  of `code` and `message` exist, and a sentence when neither does.
- "Neither result nor error" is its own sentence.
- A non-object is rejected with what it was (`typeof`).

The trap it closes: an answer carrying `error` and no `result` used to settle as
a success whose value was absent. Nothing threw, so one swallowed protocol error
was read twice as a page problem — six seconds of "the page never hydrated", and
a fingerprint dying inside a JSON parse with no mention of the command that
failed.

## `instrument-browser.mjs`

The instruments' browser: the Chromium `@playwright/test` pins, headless with
remote debugging on `CDP_PORT` (default 9333), for both instruments to connect
to.

- `fail(message)` is the launcher's only failure output; it writes to stderr and
  sets exit code 1.
- If `chromium.executablePath()` does not exist, it says so and prints
  `pnpm --filter @toolbox/web exec playwright install chromium`.
- It creates a throwaway profile under the OS temp directory, spawns Chromium
  with `--headless=new`, `--no-first-run`, `--remote-debugging-port`,
  `--user-data-dir`, then `process.argv.slice(2)` (CI's runner flags), then
  `about:blank`.
- `SIGTERM`/`SIGINT` are forwarded to Chromium, so killing the launcher stops
  the browser.
- `discardProfile()` removes the profile best effort; the OS temp cleaner is the
  backstop. A browser helper may still hold a file.
- A spawn failure reports through `error`; the later `exit` must not overwrite
  that code. Otherwise the exit code is Chromium's, or 1 when it died by signal.

It starts the browser and nothing else. The site and its environment stay the
caller's business; CI starts `next start` and the launcher in the same step, and
kills both in its `trap`.
