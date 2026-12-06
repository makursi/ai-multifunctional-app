# The rich-text editor uploads the pictures it inserts

> **Scope**: this decision binds the rich-text editor and the site's policy
> towards its pictures. It reopens
> [`docs/adr/0005-no-outbound-requests.md`](0005-no-outbound-requests.md) for
> this Tool and for no other: the policy header is unchanged, no third-party
> host is named, and every other Tool keeps that decision whole. A future Tool
> that genuinely needs a server call reopens the same decision in its own
> record; nothing here is inherited. See
> `docs/adr/0014-tool-scoped-rules-live-with-the-tool.md`.

No account, and every Tool still runs in the page. The one thing that now leaves
the visitor's device is a picture inserted into the rich-text editor. A
ten-photograph document used to be about fifty megabytes of base64 text inside
the document JSON: the IndexedDB record was the same fifty megabytes, every
document read walked it, and the Markdown or HTML file the visitor downloaded
carried image syntax that was a four-megabyte string and could be pasted
nowhere. The decision is that **a picture is uploaded once**, from the page, to
a **public Vercel Blob store**, and read back **through this origin**. The
document keeps a short path, the two exports write the store's absolute public
URL, and the browser talks only to this site.

## Decision

1. **A picture is stored once, and the document holds a path.** Choosing,
   dropping or pasting a file uploads it from the browser; the image node's
   `src` becomes `/api/images/<pathname>`, the same-origin path the read route
   serves. Existing `data:` sources keep working and nothing new creates one.
   One module (`core/image.ts`) owns the three spellings — the store's pathname,
   the document's same-origin path, the export's absolute URL — because a second
   spelling in the JSON would need a second mapping in both importers, and the
   copy-and-paste round trip goes through the exported file.

2. **The write route is one same-origin POST.** It accepts a multipart body with
   one part named `file`, and it re-decides everything the editor decided,
   because a script with the endpoint's URL never ran the editor: it refuses a
   foreign `Origin`, sniffs the magic bytes rather than trusting a name or a
   declared type, re-checks the per-format ceiling, and stores the bytes under a
   randomly suffixed pathname with the extension the sniffed type implies. The
   statuses are the route's refusal vocabulary: 403 a foreign origin, 400 no
   file part, 415 not one of the four formats, 413 over a ceiling.

3. **The read route is one same-origin GET.** It streams the stored object
   rather than buffering it, serves image content types only, and carries a year
   of `Cache-Control: public, max-age=31536000, immutable` because a pathname is
   randomly suffixed and never rewritten. It is user-uploaded content served
   from this origin, so it also carries `X-Content-Type-Options: nosniff` and
   `Content-Security-Policy: default-src 'none'`. A missing object and a stored
   type that is not an image are the same 404: the route never says whether an
   object exists.

4. **The policy header does not move.** `img-src 'self' blob: data:` and
   `connect-src 'self'` are what make the site's promise checkable, and naming
   the store's host in `img-src` would make the exception a hole with no edge:
   the header would then say the site loads third-party images. The read route
   confines the exception to one file and one path prefix. The honest cost is a
   function call on every render, and a route that has to reproduce the
   hardening headers the store itself sets.

5. **The store is public, and that choice is irreversible.** Vercel Blob fixes a
   store's access when it is created. Private was rejected because the exports
   have to stay portable: a private object can only be read through a function,
   so every exported picture would work only while this site serves it, which is
   worse than the base64 it replaces (that at least worked everywhere). Public
   means a picture is fetchable by anyone who has its URL, and the URL is
   unguessable only through its random suffix; it also means the URL in an
   exported Markdown or HTML file keeps working when the file is opened
   elsewhere, which is the whole point of the export. The cost is accepted and
   written down rather than discovered later.

6. **The browser normalises before it sends.** The long edge is capped at 1600
   pixels (the reading measure is about 720, and 1600 is its double for a dense
   display), the picture is re-encoded to WebP, the original is kept when the
   re-encode is not smaller, and an animated GIF passes through untouched
   because a still canvas would flatten the one thing it was admitted to keep.
   This is what keeps the request inside the platform's 4.5 MB body limit and
   the store inside its free tier, and it is why the admitted ceiling stays at 5
   MB instead of dropping: what crosses the wire is the normalised bytes.

7. **One seam, for the store, and a fake behind a flag.** `apps/web/src/server/`
   is the App's first server-side code: every file imports `server-only`, it is
   the only thing that talks to the store, and it is the only reader of the
   store's environment. `BLOB_FAKE=1` substitutes a directory-backed fake that
   implements reads as well as writes, so the unit tests and the browser gate
   run with no bucket, credential or network; the real SDK is reached by one
   file on the real branch.

8. **The fake store is not the SDK.** The browser gate proves the path from the
   browser to the seam and back. It does not prove that the real SDK writes,
   reads or serves a picture. That is one manual pass against the real store,
   recorded in the design log, and nothing else. "The gate is green" must not be
   read as "uploading works".

9. **Nothing is ever deleted.** The editor has undo, and a document lives only
   in the visitor's browser, so a delete-on-removal would leave a document
   pointing at bytes that are gone while the server could not know which objects
   are still referenced. Orphans accumulate slowly, the free tier's arithmetic
   is in the consequences below, and a sweep is an open branch.

10. **This is a reopening, not an exception.** ADR-0005 says a Tool that
    genuinely needs a server call reopens the decision; it does not add an
    exception to the header. This record is that reopening, scoped to this Tool.
    The no-outbound gate keeps its absolute claim for every other Tool and
    narrows this one to "same-origin only". A test that stopped asserting
    anything would be the version of this change that ships a lie.

11. **What has to exist before the real path runs.** A store created in the
    dashboard with public access (a human step, and irreversible), its id in the
    runtime environment together with the platform's short-lived OIDC token (no
    read-write token is created or signed), and its public host in the build,
    where the two exports read it and Next inlines it. Until those three exist,
    the fake is the only path that works, which is why the seam came first
    rather than last.

## Consequences

- **The copy changes with the decision.** The footer tells the truth for the
  page it is on: the rich-text editor's page names its exception, every other
  page keeps the site's promise, and the exception is never claimed site-wide.
  The two READMEs say it once for the site, because a reader who learns it from
  a Tool page after believing the opening sentence has been lied to. The Tool's
  `rules.md` owns the upload block's vocabulary and the sentences its refusal
  shows.
- **The App now has a server layer, and its shape is the rule.** It returns
  minimal data (a pathname and a content type, never an SDK object), states its
  authorisation as the origin check and the content checks, and holds the
  environment reads and storage calls that the route handlers do not. It is the
  only code that runs only on the server; `SITE_URL` and the public store host
  keep their existing readers rather than moving here, because one is site
  identity and the other is inlined into the browser.
- **Every render of a stored picture costs a function call**, and the route must
  reproduce the store's hardening headers itself. The alternative — a static
  export of the picture's bytes — is what the store is for, so the cost is the
  price of keeping the policy header exact.
- **The public URL is the export contract.** If the store is ever deleted or its
  access changed, every exported file that points at it breaks. That is why the
  access mode was a decision and not a setting, and why the exports write the
  absolute URL rather than a path that only works while this site is up.
- **The store's free tier is a budget, not a promise.** After normalisation, a
  ten-picture document is about 3 MB, so 1 GB holds roughly three hundred of
  them; nothing recycles, so the store grows with use. Any change that removes
  normalisation changes that arithmetic with it.
- **The real SDK is covered by one manual pass.** Its checklist is in
  `apps/web/src/tools/rich-text-editor/qa-checklist.md`, and a machine without a
  store records the pass as unverified, not as done, in
  `apps/web/docs/design/log.md`.
- **The task graph learns one runtime variable and one inlined one.** The store
  id and the fake's flag are runtime-only, so they are passthrough entries and
  not hash inputs; the public store host is inlined at build time and is already
  hashed by framework inference. `apps/web/next.config.ts` gives the read route
  its own `default-src 'none'`, because two rules setting the same header mean
  the later one wins: the handler's header is what the unit test pins, and the
  config entry is what makes the served response agree with it.

## Considered Options

- **Widening `img-src` to the store's host and pointing `<img>` at the blob
  URL.** The simplest possible design, and the most honest about where the bytes
  come from. Rejected because it makes the policy header name a third-party
  host, which is the one sentence the site's promise is enforced by, and because
  the exception would then be a hole with no edge.
- **A private store with the read route as the only way in.** Cleanest for
  privacy, but every exported picture becomes a URL that works only while this
  site serves it: worse portability than the base64 it replaces.
- **Signed URLs with an expiry** for private objects. A draft saved yesterday
  would show broken pictures today.
- **Client-direct uploads** (`upload()` plus `handleUpload`): it would need
  `connect-src` for the store, a long-lived static read-write token, and a
  publicly reachable callback URL that cannot exist in local development. The
  browser talking only to this origin is the cheaper shape and the narrower one.
- **`putImage()` and the platform's write-time optimisation as the normaliser.**
  It cannot solve the problem it appears to solve: the original still has to
  arrive before the optimisation runs, and the request-body limit is what
  rejects the original. Keeping it would mean a roughly 4 MB admitted ceiling (a
  visible regression) and a transformation spent on every upload against a
  monthly quota.
- **The delivery-time optimiser (`/_next/image`) as the read path.** It is a
  request-driven transform of an already-hosted image; it would duplicate the
  read route, add transformation billing for pictures that are already
  display-sized, and needs a URL the framework generates rather than one the
  document or the export can construct.
- **Delete on removal or on replacement.** Undo restores the node after the
  bytes are gone, and the server cannot know which objects the document still
  references, because the document only ever exists in the visitor's browser.
- **A second normaliser on the server** (the browser for big files, the
  platform's optimiser for the rest). Two answers to "what does the stored
  picture look like".
- **Keeping the exception out of a decision record** — changing the footer, the
  READMEs and the gate in one PR, with the reasoning only in the diff. Rejected:
  a promise enforced by a header that changes quietly is not a decision, and the
  next Tool would find an exception with no record to read.
