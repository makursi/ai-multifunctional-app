/**
 * The environment the gate's build and server are given (#276).
 *
 * Two values, and they are two different kinds of value:
 *
 * - `BLOB_FAKE=1` selects the directory-backed fake store at **runtime**. Its
 *   bytes live under the OS temporary directory, so the gate drives the write
 *   route *and* the read route without a bucket, a credential or a network, and a
 *   reload still shows the picture the first request stored.
 * - `NEXT_PUBLIC_BLOB_HOST` is the store's public host, which the two exporters
 *   write into an exported document. It cannot be a runtime value: Next inlines a
 *   `NEXT_PUBLIC_*` reference into the browser bundle when the App is **built**,
 *   and the exporters run in the browser. A build that did not see it falls back
 *   to the same-origin path (`core/blob-host.ts`), which is the supported state for
 *   an App without a store — but it is not the state this gate asserts.
 *
 * That is why `playwright.config.ts` builds the App it drives instead of serving
 * whatever build happened to be on the machine: a gate may not depend on a value
 * a developer's shell set, and CI has no store host at all. Turborepo does pass a
 * `NEXT_PUBLIC_*` value through to `next build` when the caller has one, but the
 * gate has to supply its own environment rather than inherit it. The value below
 * is a placeholder shaped like a real public store host; the fake does not resolve
 * it, because the read route is same-origin.
 *
 * The spec spells the host from here rather than from the code under test: this
 * file is the environment the gate hands the build, and the App's job is to use
 * it. A second spelling in the spec would let a renamed variable pass.
 */

/** The public store host the gate's build carries; the exports must write it. */
export const BLOB_HOST = "gate-store.public.blob.vercel-storage.com";

/** What the gate's server (and the build it runs) is given. */
export const SERVER_ENV: Record<string, string> = {
  BLOB_FAKE: "1",
  NEXT_PUBLIC_BLOB_HOST: BLOB_HOST,
};
