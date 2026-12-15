import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PluginManifestError } from "@plugin-manifest/compileManifest/PluginManifestError/PluginManifestError.ts";
import { expect } from "vitest";

/** Base valid manifest YAML shared by plugin folder integration tests. */
export const MANIFEST_YAML = `
id: avandar.hello
name: "%plugin.name%"
description: "%plugin.description%"
version: "0.1.0"
license: MIT
engines:
  avandar: "^1"
entry: src/index.tsx
icon: puzzle
contributes:
  commands:
    - id: hello
      title: "%hello.title%"
      icon: hand-stop
`;

/** Default en.json locale messages for fixture plugins. */
export const DEFAULT_LOCALE_MESSAGES = {
  /** Plugin name used by the node test assertions. */
  "plugin.name": "Hello",
  /** Plugin description used by the node test assertions. */
  "plugin.description": "Says hello.",
  /** Hello title used by the node test assertions. */
  "hello.title": "Say hello",
};

/** Relative path to stub Tabler icons inside a temp repo root. */
export const ICONS_DIRECTORY_PATH =
  "node_modules/@tabler/icons-react/dist/esm/icons";

/** Writes a file, creating parent directories as needed. */
export function writeFixtureFile(path: string, contents: string): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, contents);
}

/** Creates a temp repo root populated with stub Tabler icons. */
export function createPluginFixtureRepoRoot(): string {
  const repoRoot = mkdtempSync(join(tmpdir(), "ava-plugins-"));
  const iconsDirectory = join(repoRoot, ICONS_DIRECTORY_PATH);
  mkdirSync(iconsDirectory, { recursive: true });
  writeFileSync(join(iconsDirectory, "IconPuzzle.mjs"), "");
  writeFileSync(join(iconsDirectory, "IconHandStop.mjs"), "");
  return repoRoot;
}

/** Removes a temporary repo root created by `createPluginFixtureRepoRoot`. */
export function removePluginFixtureRepoRoot(repoRoot: string): void {
  rmSync(repoRoot, { recursive: true, force: true });
}

type WritePluginFixtureOverrides = {
  yaml?: string;
  dependencies?: Record<string, string>;
  localeFiles?: Record<string, string>;
  packageJson?: string;
};

/** Writes a plugin directory under `<repoRoot>/plugins/<folderName>`. */
export function writePluginFixture(
  repoRoot: string,
  folderName: string,
  overrides: WritePluginFixtureOverrides = {},
): string {
  const directory = join(repoRoot, "plugins", folderName);
  writeFixtureFile(
    join(directory, "ava.yaml"),
    overrides.yaml ?? MANIFEST_YAML,
  );
  const localeFiles = {
    "en.json": JSON.stringify(DEFAULT_LOCALE_MESSAGES),
    ...overrides.localeFiles,
  };
  Object.entries(localeFiles).forEach(([fileName, contents]) => {
    writeFixtureFile(join(directory, "locales", fileName), contents);
  });
  writeFixtureFile(join(directory, "src/index.tsx"), "export default {};\n");
  writeFixtureFile(
    join(directory, "package.json"),
    overrides.packageJson ??
      JSON.stringify({ dependencies: overrides.dependencies ?? {} }),
  );
  return directory;
}

/** Asserts `run` throws `PluginManifestError` and returns it. */
export function getManifestError(run: () => unknown): PluginManifestError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(PluginManifestError);
    return error as PluginManifestError;
  }
  return expect.unreachable();
}
