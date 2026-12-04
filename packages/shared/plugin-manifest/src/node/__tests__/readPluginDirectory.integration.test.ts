import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPluginFixtureRepoRoot,
  DEFAULT_LOCALE_MESSAGES,
  getManifestError,
  ICONS_DIRECTORY_PATH,
  MANIFEST_YAML,
  removePluginFixtureRepoRoot,
  writeFixtureFile,
  writePluginFixture,
} from "@plugin-manifest/node/__tests__/readPluginFolders.fixtures.ts";
import { readPluginDirectory } from "@plugin-manifest/node/readPluginDirectory.ts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const CONTENT_MANIFEST_YAML = `
id: avandar.boundaries
name: "%plugin.name%"
description: "%plugin.description%"
version: "0.1.0"
license: MIT
engines:
  avandar: "^1"
icon: puzzle
contributes:
  content:
    - id: provinces
      kind: dataset
      title: "%content.provinces.title%"
      description: "%content.provinces.description%"
      file: content/provinces.csv
`;

const CONTENT_LOCALE_MESSAGES = {
  "plugin.name": "Boundaries",
  "plugin.description": "Province boundaries.",
  "content.provinces.title": "Provinces",
  "content.provinces.description": "Province boundaries of a country.",
};

const MAX_CONTENT_FILE_BYTES = 1_048_576;

let repoRoot: string;

function _writePluginWithVizTypeIcon(iconName: string): string {
  const vizTypeYaml = [
    "  vizTypes:",
    "    - id: hello-chart",
    '      title: "%viz.title%"',
    `      icon: ${iconName}`,
    "      render: transform",
    "",
  ].join("\n");
  return writePluginFixture(repoRoot, "hello", {
    yaml: `${MANIFEST_YAML}${vizTypeYaml}`,
    localeFiles: {
      "en.json": JSON.stringify({
        ...DEFAULT_LOCALE_MESSAGES,
        "viz.title": "Hello chart",
      }),
    },
  });
}

/**
 * Writes a plugin with no entry and one content item. `contentFile` is the
 * content file's contents, or undefined to leave the file out.
 */
function _writeContentPlugin(contentFile: string | undefined): string {
  const directory = writePluginFixture(repoRoot, "boundaries", {
    yaml: CONTENT_MANIFEST_YAML,
    localeFiles: { "en.json": JSON.stringify(CONTENT_LOCALE_MESSAGES) },
  });
  if (contentFile !== undefined) {
    writeFixtureFile(join(directory, "content/provinces.csv"), contentFile);
  }
  return directory;
}

beforeEach(() => {
  repoRoot = createPluginFixtureRepoRoot();
});

afterEach(() => {
  removePluginFixtureRepoRoot(repoRoot);
});

describe("readPluginDirectory", () => {
  it("returns the folder name, manifest id, absolute entry path, and locale messages of a valid plugin", () => {
    const directory = writePluginFixture(repoRoot, "hello");
    const plugin = readPluginDirectory({ directory, repoRoot });
    expect(plugin.folderName).toBe("hello");
    expect(plugin.compiled.manifest.id).toBe("avandar.hello");
    expect(plugin.entryPath).toBe(join(directory, "src/index.tsx"));
    expect(plugin.locales.en?.["hello.title"]).toBe("Say hello");
  });

  it("reports an unknown icon, a missing entry, and an unapproved dependency together", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      yaml: MANIFEST_YAML.replace("icon: puzzle", "icon: no-such-icon").replace(
        "entry: src/index.tsx",
        "entry: src/missing.tsx",
      ),
      dependencies: { lodash: "^4.17.21" },
    });
    const issues = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    }).issues.join("\n");
    expect(issues).toContain('unknown Tabler icon "no-such-icon"');
    expect(issues).toContain("entry: src/missing.tsx does not exist");
    expect(issues).toContain('dependency "lodash" is not approved');
  });

  it("matches icon files by exact case, so an icon whose name differs only in case is unknown", () => {
    writeFileSync(
      join(repoRoot, ICONS_DIRECTORY_PATH, "IconTrendingUp.mjs"),
      "",
    );
    const directory = writePluginFixture(repoRoot, "hello", {
      yaml: MANIFEST_YAML.replace("icon: puzzle", "icon: trendingup"),
    });
    const issues = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    }).issues;
    expect(issues).toEqual(['unknown Tabler icon "trendingup"']);
  });

  it("reports every icon as unknown when the Tabler icons directory is missing", () => {
    rmSync(join(repoRoot, "node_modules"), { recursive: true, force: true });
    const directory = writePluginFixture(repoRoot, "hello");
    const issues = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    }).issues;
    expect(issues).toEqual([
      'unknown Tabler icon "puzzle"',
      'unknown Tabler icon "hand-stop"',
    ]);
  });

  it("reports an unknown viz type icon", () => {
    const directory = _writePluginWithVizTypeIcon("no-such-chart");
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual(['unknown Tabler icon "no-such-chart"']);
  });

  it("accepts a viz type icon that exists in the Tabler icons directory", () => {
    writeFileSync(
      join(repoRoot, ICONS_DIRECTORY_PATH, "IconChartHistogram.mjs"),
      "",
    );
    const directory = _writePluginWithVizTypeIcon("chart-histogram");
    const plugin = readPluginDirectory({ directory, repoRoot });
    expect(
      plugin.compiled.manifest.contributes.vizTypes.map((vizType) => {
        return vizType.icon;
      }),
    ).toEqual(["chart-histogram"]);
  });

  it("returns no entry path and each content file's absolute path for a plugin without code", () => {
    const directory = _writeContentPlugin("code,name\nMZ-P,Cabo Delgado\n");
    const plugin = readPluginDirectory({ directory, repoRoot });
    expect(plugin.entryPath).toBeUndefined();
    expect(plugin.contentPathsById).toEqual({
      provinces: join(directory, "content/provinces.csv"),
    });
  });

  it("reports a content file that does not exist", () => {
    const directory = _writeContentPlugin(undefined);
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual([
      "contributes.content.0.file: content/provinces.csv does not exist",
    ]);
  });

  it("reports a content file one byte over the 1 MiB limit", () => {
    const directory = _writeContentPlugin(
      "a".repeat(MAX_CONTENT_FILE_BYTES + 1),
    );
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual([
      "contributes.content.0.file: content/provinces.csv is 1048577 bytes, over the 1048576 byte limit",
    ]);
  });

  it("accepts a content file of exactly 1 MiB", () => {
    const directory = _writeContentPlugin("a".repeat(MAX_CONTENT_FILE_BYTES));
    const plugin = readPluginDirectory({ directory, repoRoot });
    expect(Object.keys(plugin.contentPathsById)).toEqual(["provinces"]);
  });

  it("reports ava.yaml not found for a plugin folder without one", () => {
    const directory = join(repoRoot, "plugins/hello");
    mkdirSync(directory, { recursive: true });
    const error = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    });
    expect(error.sourcePath).toBe("plugins/hello/ava.yaml");
    expect(error.issues).toEqual(["ava.yaml not found"]);
  });

  it("prefixes the parse error of a locale file that is not valid JSON with its path", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      localeFiles: { "en.json": '{ "plugin.name": ' },
    });
    const error = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    });
    expect(error.sourcePath).toBe("plugins/hello/ava.yaml");
    expect(error.issues).toHaveLength(1);
    expect(error.issues[0]).toMatch(/^locales\/en\.json: \S/);
  });

  it("names the key of a locale value that is not a string, even one no manifest field references", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      localeFiles: {
        "es.json": JSON.stringify({ "plugin.name": "Hola", unused: 5 }),
      },
    });
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual(['locales/es.json: "unused" must be a string']);
  });

  it("rejects a locale file whose top level is not an object", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      localeFiles: { "en.json": JSON.stringify(["Hello"]) },
    });
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual([
      "locales/en.json: must be a JSON object of message keys to strings",
    ]);
  });

  it("prefixes the parse error of a package.json that is not valid JSON with its path", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      packageJson: "{ nope",
    });
    const issues = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    }).issues;
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^package\.json: \S/);
  });

  it("rejects a package.json whose top level is null", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      packageJson: "null",
    });
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual(["package.json: must be a JSON object"]);
  });

  it("reports package.json dependencies given as an array as one problem with dependencies", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      packageJson: JSON.stringify({ dependencies: ["lodash"] }),
    });
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual([
      'package.json: "dependencies" must be an object of package names to version strings',
    ]);
  });

  it("reports the dependency whose version is not a string", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      packageJson: JSON.stringify({ dependencies: { lodash: 4 } }),
    });
    expect(
      getManifestError(() => {
        return readPluginDirectory({ directory, repoRoot });
      }).issues,
    ).toEqual(['package.json: "dependencies.lodash" must be a string']);
  });

  it("reports a malformed locale file and a malformed package.json together", () => {
    const directory = writePluginFixture(repoRoot, "hello", {
      localeFiles: { "en.json": "{ nope" },
      packageJson: "[]",
    });
    const issues = getManifestError(() => {
      return readPluginDirectory({ directory, repoRoot });
    }).issues;
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(/^locales\/en\.json: /);
    expect(issues[1]).toBe("package.json: must be a JSON object");
  });
});
