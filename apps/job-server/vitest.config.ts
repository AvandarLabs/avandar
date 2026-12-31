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
    alias: {
      ...getAppVitestAliases({
        repoRootDir,
        include: ["shared", "node"],
        moreAliases: {
          "@job-server": "apps/job-server/src",
        },
      }),
    },
  },
  test: {
    environment: "node",
    testTimeout: 30_000,
  },
});
