import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Unit tests for Tool logic, shared helpers, and the pure parts of the browser
 * instruments — in a Node environment, no Next runtime, no DOM. A Tool that
 * needs browser APIs is tested through its pure parts; see
 * `docs/adr/0003-vitest-for-unit-tests.md`.
 *
 * Tests live in a `__tests__` directory beside what they cover, and keep the
 * `*.test.ts` name, so the globs below find them wherever that directory is.
 * `scripts/` is here for one seam only: the shared connection layer's
 * classification of a single CDP response, which is pure and needs no socket,
 * no browser and no dependency to pin down (see issue #104).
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
