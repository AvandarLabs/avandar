import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

/**
 * Vitest project for tests that execute real SQL. Separate from the default
 * jsdom project because DuckDB cannot run under jsdom.
 *
 * Environment variables from `.env.development` are loaded once in
 * `./tests/vitest.globalSetup.ts`, and `./tests/vitest.executed.setup.ts`
 * registers the runtime-independent `toHaveSameMembers` matcher.
 */
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    environment: "node",
    globalSetup: "./tests/vitest.globalSetup.ts",
    setupFiles: "./tests/vitest.executed.setup.ts",
    include: ["**/*.executed.test.ts"],
    exclude: ["node_modules/**", "apps/**", "packages/**", "tests/e2e/**"],
  },
});
