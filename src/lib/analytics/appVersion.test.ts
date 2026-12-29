import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readBuildId } from "../../../scripts/build-identity/buildIdentity.mjs";
import viteConfig from "../../../vite.config";

describe("VITE_APP_VERSION and VITE_BUILD_ID", () => {
  it("matches the version in package.json", () => {
    const packageJson = JSON.parse(
      readFileSync(path.resolve(process.cwd(), "package.json"), "utf-8"),
    ) as { version: string };

    expect(import.meta.env.VITE_APP_VERSION).toBe(packageJson.version);
  });

  it("matches the build identity resolved from the repository checkout", () => {
    const expectedBuildId = readBuildId(process.cwd());

    expect(import.meta.env.VITE_BUILD_ID).toBe(expectedBuildId);
    expect(import.meta.env.VITE_BUILD_ID).toMatch(
      /^(?:[0-9a-f]{40}(?:-dirty)?|local-unknown)$/,
    );
  });

  it("propagates both VITE_APP_VERSION and VITE_BUILD_ID in the root Vite define map", async () => {
    const packageJson = JSON.parse(
      readFileSync(path.resolve(process.cwd(), "package.json"), "utf-8"),
    ) as { version: string };
    const resolvedConfig =
      typeof viteConfig === "function"
        ? await viteConfig({
            mode: "test",
            command: "serve",
            isSsrBuild: false,
            isPreview: false,
          })
        : await viteConfig;

    expect(resolvedConfig.define?.["import.meta.env.VITE_APP_VERSION"]).toBe(
      JSON.stringify(packageJson.version),
    );
    expect(resolvedConfig.define?.["import.meta.env.VITE_BUILD_ID"]).toBe(
      JSON.stringify(readBuildId(process.cwd())),
    );
  });
});
