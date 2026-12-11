# `cdp-response.mjs`

Why one CDP answer is classified by a pure function, and what each verdict
means. The design module's `cdp` section owns the rules; this file carries the
reasons beside `classify`.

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
