import type { NextConfig } from "next";

/**
 * Every Tool runs in the browser and the site makes no outbound requests, so
 * this policy is what enforces that rather than a promise in the README — see
 * `docs/adr/0005-no-outbound-requests.md`.
 *
 * It is deliberately static rather than nonce-based: a nonce would force every
 * page to render dynamically, and the thing a nonce buys (XSS hardening) is not
 * what this policy is here for. `'unsafe-inline'` in `script-src` is what keeps
 * the RSC payload Next inlines working; `'wasm-unsafe-eval'` is what lets the
 * image Tool instantiate its codecs.
 */
const isDevelopment = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  `connect-src 'self'${isDevelopment ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /*
   * Dev-only: page origins other than `localhost` that may talk to the dev
   * server. Next rejects every other hostname and answers with a bare
   * `Unauthorized`, and — the expensive part — it holds back hydration until its
   * HMR socket connects. So the page still renders from the server and then
   * ignores every click, with one websocket error as the only clue.
   *
   * That is what `http://127.0.0.1:3000` and a phone on the LAN hit. Entries are
   * hostnames only: no scheme, no port, and `*` stands for one label. Add this
   * machine's LAN address here when testing on a real device; `10.*.*.*` covers
   * a 10/8 network like the one this was written on.
   */
  allowedDevOrigins: ["127.0.0.1", "10.*.*.*"],
  /*
   * `experimental.optimizePackageImports` used to list the outgoing library's two
   * packages — the tree-shaking hint its own Next.js guide asks for, because it ships
   * a module per component. The library left in #168, and a hint naming a package that
   * is not installed is not a no-op: Turbopack tries to resolve it and prints
   * `Can't resolve '@mantine/core/styles.layer.css'` while the build carries on, which
   * is a warning nobody can act on and a lie about what the App depends on.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }],
      },
      /*
       * The read route serves user-uploaded bytes from this origin, and it sets
       * `default-src 'none'` itself. That header alone would not reach the wire:
       * when two rules set the same key the later one wins, so without this entry
       * the global policy above would be the one the browser reads — a policy
       * written for pages, on a response that is a picture. The handler still sets
       * the header (the unit test pins it); this entry is what makes the served
       * response agree with the test.
       */
      {
        source: "/api/images/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'" }],
      },
    ];
  },
};

export default nextConfig;
