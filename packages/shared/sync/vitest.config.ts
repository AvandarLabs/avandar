import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getAppVitestAliases } from "../../../tests/vitestAliases.ts";

const repoRootDir: string = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../..",
);

/** Configures the sync package's Node Vitest environment and shared aliases. */
export default defineConfig({
  test: {
    environment: "node",
  },
  resolve: {
    alias: getAppVitestAliases({
      repoRootDir,
      include: ["shared"],
      moreAliases: {
        "@desktop/scripts/gen-sqlite-migrations/readSchemaFacts/readSchemaFacts.ts":
          "apps/desktop/scripts/gen-sqlite-migrations/readSchemaFacts/readSchemaFacts.ts",
      },
    }),
  },
});
