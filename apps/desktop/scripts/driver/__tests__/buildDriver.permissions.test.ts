/*
 * Tests that a driver build checks the permissions that the native build
 * compiled. A stand-in for the native build writes them, so nothing compiles.
 */

import { chmod, rm } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDriver } from "../buildDriver";
import { resetFrontendBuildCache } from "../driverFrontendBuildHelpers";
import { createRepoFixture, writeFiles } from "./buildDriver.fixtures";
import {
  createSyntheticBundle,
  makeHostTauriConfigJson,
  makeTempWorkspace,
} from "./releaseGuard.fixtures";

const TARGET = "aarch64-apple-darwin";

/** A whole driver build, which a busy computer can stretch past the default. */
const BUILD_TIMEOUT_MS = 30_000;

const tempDirs: string[] = [];

/**
 * A native build that leaves a finished bundle, and the permission files that
 * it is given, where the real one leaves them.
 */
function _makeNativeBuildSource(
  options: Readonly<{
    bundlePath: string;
    compiledPermissions: Readonly<Record<string, unknown>>;
  }>,
): string {
  return [
    "#!/usr/bin/env node",
    'const { cpSync, mkdirSync, writeFileSync } = require("node:fs");',
    `const macOs = process.env.CARGO_TARGET_DIR + "/${TARGET}/debug/bundle/macos";`,
    `cpSync(${JSON.stringify(options.bundlePath)}, macOs + "/Avandar.app", { recursive: true });`,
    `const files = Object.entries(${JSON.stringify(options.compiledPermissions)});`,
    "files.forEach(([name, content]) => {",
    '  mkdirSync("src-tauri/gen/schemas", { recursive: true });',
    '  writeFileSync("src-tauri/gen/schemas/" + name, JSON.stringify(content));',
    "});",
    "",
  ].join("\n");
}

/** Builds a driver in a new repository with a stand-in native build. */
async function _buildWithCompiledPermissions(
  compiledPermissions: Readonly<Record<string, unknown>>,
): Promise<string> {
  const repoRoot = await makeTempWorkspace("avandar-driver-permissions-test-");
  tempDirs.push(repoRoot);
  await createRepoFixture(repoRoot);
  const bundlePath = await createSyntheticBundle(repoRoot);
  const nativeBuild = "apps/desktop/node_modules/.bin/tauri";
  await writeFiles({
    rootDir: repoRoot,
    files: {
      [nativeBuild]: _makeNativeBuildSource({
        bundlePath,
        compiledPermissions,
      }),
      "bin/lipo": "#!/bin/sh\necho arm64\n",
      "apps/desktop/src-tauri/tauri.conf.json": makeHostTauriConfigJson(
        "../../../dist",
        "",
      ),
    },
  });
  await Promise.all(
    [nativeBuild, "bin/lipo"].map((path) => {
      return chmod(join(repoRoot, path), 0o755);
    }),
  );
  vi.stubEnv("PATH", [join(repoRoot, "bin"), process.env.PATH].join(delimiter));
  return buildDriver(TARGET, { repoRoot });
}

afterEach(async () => {
  vi.unstubAllEnvs();
  resetFrontendBuildCache();
  await Promise.all(
    tempDirs.splice(0, tempDirs.length).map((dir) => {
      return rm(dir, { recursive: true, force: true });
    }),
  );
});

describe(
  "compiled permissions of a driver build",
  {
    timeout: BUILD_TIMEOUT_MS,
  },
  () => {
    it("accepts a build whose permissions name no password sign-in", async () => {
      await expect(
        _buildWithCompiledPermissions({
          "capabilities.json": { main: { permissions: ["session-sign-out"] } },
          "acl-manifests.json": {
            __app__: { permissions: { "session-sign-out": {} } },
          },
        }),
      ).resolves.toMatch(/avandar-desktop$/);
    });

    it("refuses a command with credentials that only the native build declares", async () => {
      await expect(
        _buildWithCompiledPermissions({
          "acl-manifests.json": {
            __app__: {
              permissions: { "allow-session-sign-in-with-credentials": {} },
            },
          },
        }),
      ).rejects.toThrow(/password sign-in.*acl-manifests\.json/s);
    });

    it("refuses a build without compiled permissions", async () => {
      await expect(_buildWithCompiledPermissions({})).rejects.toThrow(
        /failed to read .*gen\/schemas/,
      );
    });
  },
);
