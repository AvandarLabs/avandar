import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getAppVitestAliases } from "../../tests/vitestAliases";

const repoRootDir: string = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../..",
);

/**
 * The integration suite for commands that write to Supabase. It needs the
 * local stack, so the default `vitest.config.ts` excludes it.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.supabase.test.ts"],
    setupFiles: ["./vitest.supabase.setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  resolve: {
    alias: getAppVitestAliases({
      repoRootDir,
      include: ["shared", "node"],
      moreAliases: {
        "@ava-cli": "apps/ava-cli/src",
      },
    }),
  },
});
