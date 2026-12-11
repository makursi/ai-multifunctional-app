import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Unit tests in Node, with no Next runtime and no DOM, beside the code they
 * cover; the one `scripts/` test file covers the shared connection layer's pure
 * classification (`docs/adr/0003-vitest-for-unit-tests.md`).
 */
export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the `@/*` mapping in tsconfig.json, which Vite does not read.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      /*
       * `server-only` is a marker, not a runtime: its package exports a
       * throwing module by default and an empty one under the `react-server`
       * condition, which Next sets for its server bundles. Vitest runs the
       * route handlers in plain Node with neither condition, so the import is
       * pointed at the package's own empty module — the same substitution the
       * framework makes, rather than a stub this repository would maintain.
       */
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    // Scoped rather than the default glob so build output in `.next` is
    // never collected.
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // The image routes are tested against the fake store: it keeps its bytes
    // under the OS temporary directory and needs no bucket, credential or
    // network. The layer reads this flag, never the test, so a unit test
    // cannot reach the real store by accident.
    env: { BLOB_FAKE: "1" },
  },
});
