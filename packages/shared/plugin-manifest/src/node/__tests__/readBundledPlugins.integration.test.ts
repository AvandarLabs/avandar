import { join } from "node:path";
import {
  createPluginFixtureRepoRoot,
  getManifestError,
  removePluginFixtureRepoRoot,
  writeFixtureFile,
  writePluginFixture,
} from "@plugin-manifest/node/__tests__/readPluginFolders.fixtures.ts";
import { readBundledPlugins } from "@plugin-manifest/node/readBundledPlugins.ts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

let repoRoot: string;

beforeEach(() => {
  repoRoot = createPluginFixtureRepoRoot();
});

afterEach(() => {
  removePluginFixtureRepoRoot(repoRoot);
});

describe("readBundledPlugins", () => {
  it("returns no plugins when plugins/bundled.yaml is missing", () => {
    expect(readBundledPlugins(repoRoot)).toEqual([]);
  });

  it("returns the manifest of every folder listed in plugins/bundled.yaml", () => {
    writePluginFixture(repoRoot, "hello");
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "plugins:\n  - hello\n",
    );
    expect(
      readBundledPlugins(repoRoot).map((plugin) => {
        return plugin.compiled.manifest.id;
      }),
    ).toEqual(["avandar.hello"]);
  });

  it("rejects two bundled folders with the same plugin id", () => {
    writePluginFixture(repoRoot, "hello");
    writePluginFixture(repoRoot, "hello-copy");
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "plugins:\n  - hello\n  - hello-copy\n",
    );
    expect(() => {
      return readBundledPlugins(repoRoot);
    }).toThrow(/avandar.hello is bundled twice/);
  });

  it("rejects a folder name that could escape plugins/", () => {
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "plugins:\n  - ../evil\n",
    );
    const error = getManifestError(() => {
      return readBundledPlugins(repoRoot);
    });
    expect(error.sourcePath).toBe("plugins/bundled.yaml");
    expect(error.message).toContain("plugins/bundled.yaml");
    expect(error.issues).toEqual([
      'plugins.0: "../evil" must be a lowercase kebab-case folder name',
    ]);
  });

  it.each([
    ["an empty file", ""],
    ["only comments", "# no plugins yet\n"],
    ["a plugins key with every entry commented out", "plugins:\n  # - hello\n"],
    ["an empty plugins list", "plugins: []\n"],
  ])("returns no plugins for %s", (_label, yamlText) => {
    writeFixtureFile(join(repoRoot, "plugins/bundled.yaml"), yamlText);
    expect(readBundledPlugins(repoRoot)).toEqual([]);
  });

  it("rejects a duplicate key in plugins/bundled.yaml", () => {
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "plugins: []\nplugins: []\n",
    );
    const error = getManifestError(() => {
      return readBundledPlugins(repoRoot);
    });
    expect(error.sourcePath).toBe("plugins/bundled.yaml");
    expect(error.issues.join("\n")).toMatch(/unique/i);
  });

  it("rejects a key other than plugins in plugins/bundled.yaml", () => {
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "pluginz:\n  - hello\n",
    );
    const error = getManifestError(() => {
      return readBundledPlugins(repoRoot);
    });
    expect(error.sourcePath).toBe("plugins/bundled.yaml");
    expect(error.issues.join("\n")).toContain("pluginz");
  });

  it("rejects a plugins value that is not a list", () => {
    writeFixtureFile(
      join(repoRoot, "plugins/bundled.yaml"),
      "plugins: hello\n",
    );
    expect(
      getManifestError(() => {
        return readBundledPlugins(repoRoot);
      }).issues.join("\n"),
    ).toMatch(/^plugins: /);
  });
});
