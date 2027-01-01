import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getAppVitestAliases } from "../../tests/vitestAliases";

const repoRootDir = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../..",
);

/** Configures the package's Vitest environment and test discovery. */
export default defineConfig({
  resolve: {
    alias: getAppVitestAliases({
      repoRootDir,
      include: ["shared"],
    }),
  },
  test: {
    environment: "node",
    include: [
      "main/**/*.test.ts",
      "preload/**/*.test.ts",
      "sync/**/*.test.ts",
      "scripts/**/*.test.ts",
    ],
    // Integration tests use `bun:sqlite`, native subprocess spawns, and
    // other Bun-only primitives, so they run under `bun test` (see
    // `test:integration` script). They live next to the unit tests with
    // an `.integration.test.ts` suffix; vitest must skip them or it
    // errors trying to resolve `bun:*` imports.
    exclude: ["**/*.integration.test.ts", "**/node_modules/**"],
    globals: false,
  },
});
