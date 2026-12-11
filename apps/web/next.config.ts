import type { NextConfig } from "next";

/**
 * The CSP that makes "nothing is loaded from a third party" a fact about the
 * built page, static so every page renders statically
 * (`docs/adr/0005-no-outbound-requests.md`).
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
   * No `experimental.optimizePackageImports`: a hint naming a package that is
   * not installed makes Turbopack print `Can't resolve
   * '@mantine/core/styles.layer.css'` while the build carries on.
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
