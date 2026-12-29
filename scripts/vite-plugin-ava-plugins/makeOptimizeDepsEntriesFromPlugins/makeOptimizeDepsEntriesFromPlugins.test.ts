import { PluginManifestSchema } from "@avandar/plugin-manifest";
import { describe, expect, it } from "vitest";
import { makeOptimizeDepsEntriesFromPlugins } from "./makeOptimizeDepsEntriesFromPlugins";
import type { PluginDirectory } from "@avandar/plugin-manifest/node";

// A minimal valid manifest, parsed so the fixture is a full PluginDirectory.
// The entries only read `entryPath`, so the rest carries no meaning here.
const FIXTURE_MANIFEST = PluginManifestSchema.parse({
  id: "avandar.fixture",
  name: "%name%",
  description: "%description%",
  version: "1.0.0",
  license: "MIT",
  engines: { avandar: "*" },
  icon: "chart-dots",
  contributes: {},
});

function _makePluginWithEntryPath(
  entryPath: string | undefined,
): PluginDirectory {
  return {
    folderName: "fixture",
    directory: "/repo/plugins/fixture",
    entryPath,
    contentPathsById: {},
    compiled: { manifest: FIXTURE_MANIFEST, strings: {} },
    locales: {},
  };
}

describe("makeOptimizeDepsEntriesFromPlugins", () => {
  it("keeps Vite's default HTML entries so the app is still scanned", () => {
    expect(
      makeOptimizeDepsEntriesFromPlugins({ plugins: [], repoRoot: "/repo" }),
    ).toEqual(["**/*.html"]);
  });

  it("adds each plugin's entry file as a root-relative path", () => {
    const entries = makeOptimizeDepsEntriesFromPlugins({
      plugins: [
        _makePluginWithEntryPath("/repo/plugins/epidemiology/src/index.tsx"),
        _makePluginWithEntryPath("/repo/plugins/hello/main.ts"),
      ],
      repoRoot: "/repo",
    });

    expect(entries).toEqual([
      "**/*.html",
      "plugins/epidemiology/src/index.tsx",
      "plugins/hello/main.ts",
    ]);
  });

  it("leaves out a plugin with no entry, which has no code to scan", () => {
    const entries = makeOptimizeDepsEntriesFromPlugins({
      plugins: [
        _makePluginWithEntryPath(undefined),
        _makePluginWithEntryPath("/repo/plugins/hello/main.ts"),
      ],
      repoRoot: "/repo",
    });

    expect(entries).toEqual(["**/*.html", "plugins/hello/main.ts"]);
  });
});
