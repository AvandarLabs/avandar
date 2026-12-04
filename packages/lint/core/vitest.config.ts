import { defineConfig } from "vitest/config";

/**
 * Runs package tests in the Node environment.
 *
 * The integration tests spawn `oxlint` and `tsc` several times per case, and
 * a busy CI runner can push a case past Vitest's 5 second default. The raised
 * timeout is a stopgap: once those tests fit the default again, remove it so
 * the default keeps flagging tests that are too slow.
 */
export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./src/__tests__/publicPackages.setup.ts"],
    setupFiles: ["./src/__tests__/yieldEventLoop.setup.ts"],
    testTimeout: 30_000,
  },
});
