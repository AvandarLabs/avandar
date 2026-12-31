/*
 * Behavioral unit tests for driver cache key completeness, in-process
 * frontend build deduplication.
 */

import { access, chmod, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDriver } from "../buildDriver";
import {
  cacheKey,
  collectDriverCacheInputs,
  makeStagingOverlayHash,
} from "../driverCacheHelpers";
import {
  invalidateFrontendBuildCache,
  resetFrontendBuildCache,
  runDeduplicatedFrontendBuild,
} from "../driverFrontendBuildHelpers";
import { makeDriverServiceEnv } from "../makeDriverServiceEnv";
import { DRIVER_FRONTEND_STANDIN_ENV } from "../makeStandinProcessEnv";
import { createRepoFixture, writeFiles } from "./buildDriver.fixtures";
import {
  makeHostTauriConfigJson,
  makeTempWorkspace,
} from "./releaseGuard.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-driver-cache-test-");
  tempDirs.push(dir);
  return dir;
}

/** Scripts that decide what a driver build is, and whether it is refused. */
const BUILD_SCRIPT_NAMES = [
  "buildDriver.ts",
  "assertNoPasswordSignIn.ts",
  "passwordSignInPatterns.ts",
] as const;

/** The inputs of one staged build, with build scripts that a test can change. */
async function _createOverlay() {
  const repoRoot = await _makeWorkspace();
  const { hostSrcTauriDir, stageSrcTauriDir } =
    await createRepoFixture(repoRoot);
  const buildScriptsDir = join(repoRoot, "build-scripts");
  await writeFiles({
    rootDir: buildScriptsDir,
    files: Object.fromEntries(
      BUILD_SCRIPT_NAMES.map((name) => {
        return [name, "export const step = 1;\n"];
      }),
    ),
  });
  return {
    hostSrcTauriDir,
    stageSrcTauriDir,
    buildScriptsDir,
    flavor: "driver" as const,
  };
}

afterEach(async () => {
  resetFrontendBuildCache();
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("driver cache key completeness", () => {
  it("invalidates cacheKey when external package.json version changes", async () => {
    const repoRoot = await _makeWorkspace();
    const fixture = await createRepoFixture(repoRoot);
    const baseOpts = {
      repoRoot,
      target: "aarch64-apple-darwin" as const,
      flavor: "driver" as const,
      frontendDistDir: fixture.frontendDistDir,
      toolchainVersion: "rustc 1.95.0 (test)",
    };

    const before = await collectDriverCacheInputs(baseOpts);
    await writeFile(
      fixture.packageJsonPath,
      JSON.stringify({ name: "@avandar/desktop", version: "0.0.1" }),
      "utf8",
    );
    const after = await collectDriverCacheInputs(baseOpts);

    expect(after.versionInputHash).not.toBe(before.versionInputHash);
    expect(cacheKey(after)).not.toBe(cacheKey(before));
  });

  it("changes stagingOverlayHash when the flavor changes", async () => {
    const overlay = await _createOverlay();
    const driverHash = await makeStagingOverlayHash(overlay);
    const crashHash = await makeStagingOverlayHash({
      ...overlay,
      flavor: "driver-crash",
    });
    expect(crashHash).not.toBe(driverHash);
  });

  it.each(BUILD_SCRIPT_NAMES)(
    "changes stagingOverlayHash when %s changes",
    async (name) => {
      const overlay = await _createOverlay();
      const before = await makeStagingOverlayHash(overlay);
      await writeFile(
        join(overlay.buildScriptsDir, name),
        "export const step = 2;\n",
        "utf8",
      );
      expect(await makeStagingOverlayHash(overlay)).not.toBe(before);
    },
  );
});

const SERVICE_ENV_KEYS = [
  "VITE_SUPABASE_API_URL",
  "VITE_SUPABASE_ANON_KEY",
  "VITE_APP_URL",
  "AVANDAR_DESKTOP_OAUTH_CLIENT_ID",
] as const;

const LOCAL_SERVICES = {
  supabaseApiUrl: "http://127.0.0.1:54321",
  supabaseAnonKey: "local-public-key",
  appUrl: "http://localhost:5199",
  oauthClientId: "22222222-2222-4222-8222-222222222222",
} as const;

/** A script that saves the service values its own process received. */
function _makeRecorderSource(
  options: Readonly<{ outputPath: string; exitCode: number }>,
): string {
  return [
    "#!/usr/bin/env node",
    'const { writeFileSync } = require("node:fs");',
    `const keys = ${JSON.stringify(SERVICE_ENV_KEYS)};`,
    "const values = keys.map((key) => process.env[key]);",
    `writeFileSync(${JSON.stringify(options.outputPath)}, JSON.stringify(values));`,
    `process.exitCode = ${options.exitCode};`,
    "",
  ].join("\n");
}

/** A repository whose web and native builds only record their environment. */
async function _createRecordingRepo(): Promise<{
  repoRoot: string;
  webRecord: string;
  nativeRecord: string;
}> {
  const repoRoot = await _makeWorkspace();
  await createRepoFixture(repoRoot);
  const webRecord = join(repoRoot, "web.json");
  const nativeRecord = join(repoRoot, "native.json");
  await writeFiles({
    rootDir: repoRoot,
    files: {
      "record-web.cjs": _makeRecorderSource({
        outputPath: webRecord,
        exitCode: 0,
      }),
      "apps/desktop/node_modules/.bin/tauri": _makeRecorderSource({
        outputPath: nativeRecord,
        exitCode: 1,
      }),
      "apps/desktop/src-tauri/tauri.conf.json": makeHostTauriConfigJson(
        "../../../dist",
        "node ../../record-web.cjs",
      ),
    },
  });
  await chmod(join(repoRoot, "apps/desktop/node_modules/.bin/tauri"), 0o755);
  return { repoRoot, webRecord, nativeRecord };
}

describe("driver service addresses", () => {
  it("keys the cache by local port and OAuth client", async () => {
    const repoRoot = await _makeWorkspace();
    const fixture = await createRepoFixture(repoRoot);
    const keys = await Promise.all(
      [
        undefined,
        LOCAL_SERVICES,
        { ...LOCAL_SERVICES, supabaseApiUrl: "http://127.0.0.1:54322" },
        {
          ...LOCAL_SERVICES,
          oauthClientId: "33333333-3333-4333-8333-333333333333",
        },
      ].map(async (services) => {
        return cacheKey(
          await collectDriverCacheInputs({
            repoRoot,
            target: "aarch64-apple-darwin",
            flavor: "driver",
            frontendDistDir: fixture.frontendDistDir,
            toolchainVersion: "rustc 1.95.0 (test)",
            serviceEnv: makeDriverServiceEnv(services),
          }),
        );
      }),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives the web bundle and the native build the same values", async () => {
    const { repoRoot, webRecord, nativeRecord } = await _createRecordingRepo();
    await expect(
      buildDriver("aarch64-apple-darwin", {
        repoRoot,
        flavor: "driver-crash",
        services: LOCAL_SERVICES,
      }),
    ).rejects.toThrow();
    const [web, native] = await Promise.all(
      [webRecord, nativeRecord].map(async (path) => {
        return JSON.parse(await readFile(path, "utf8"));
      }),
    );
    expect(web).toEqual([
      "http://127.0.0.1:54321",
      "local-public-key",
      "http://localhost:5199",
      "22222222-2222-4222-8222-222222222222",
    ]);
    expect(native).toEqual(web);
  });

  it("keeps the unreachable stand-ins when nothing is overridden", () => {
    expect(makeDriverServiceEnv()).toEqual(DRIVER_FRONTEND_STANDIN_ENV);
    expect(
      makeDriverServiceEnv({ supabaseApiUrl: "http://127.0.0.1:54321" }),
    ).toEqual({
      ...DRIVER_FRONTEND_STANDIN_ENV,
      VITE_SUPABASE_API_URL: "http://127.0.0.1:54321",
    });
  });

  it("rejects a service outside this computer before any build starts", async () => {
    const { repoRoot, webRecord } = await _createRecordingRepo();
    const rejected = [
      { supabaseApiUrl: "https://project.supabase.co" },
      { appUrl: "https://app.example.com" },
      { supabaseApiUrl: "http://127.0.0.1.example.com:54321" },
      { supabaseApiUrl: "http://user:secret-word@127.0.0.1:54321" },
      { supabaseApiUrl: "http://127.0.0.1:54321/path" },
      { supabaseApiUrl: "http://127.0.0.1:54321/?query" },
      { supabaseApiUrl: "file:///tmp/service" },
      { supabaseApiUrl: "secret-word" },
      { oauthClientId: "secret-word" },
      { supabaseAnonKey: "secret-word\n" },
    ];
    await Promise.all(
      rejected.map(async (services) => {
        const failure = await buildDriver("aarch64-apple-darwin", {
          repoRoot,
          services,
        }).then(
          () => {
            return undefined;
          },
          (error: unknown) => {
            return error;
          },
        );
        expect(failure).toBeInstanceOf(Error);
        expect(String(failure)).toMatch(/Driver service override/);
        expect(String(failure)).not.toContain("secret-word");
      }),
    );
    await expect(access(webRecord)).rejects.toThrow();
  });
});

describe("in-process frontend build deduplication", () => {
  it("deduplicates identical builds and invalidates on cache clear, forceRebuild, env change, or failure", async () => {
    const workspace = await _makeWorkspace();
    const distDir = join(workspace, "dist");
    let runs = 0;
    const runCommand = async () => {
      runs += 1;
    };
    const baseOpts = {
      command: "pnpm --dir ../.. build",
      cwd: workspace,
      env: { VITE_APP_URL: "http://127.0.0.1:1/" },
      frontendDistDir: distDir,
      runCommand,
    };

    await runDeduplicatedFrontendBuild(baseOpts);
    await runDeduplicatedFrontendBuild(baseOpts);
    expect(runs).toBe(1);

    invalidateFrontendBuildCache(distDir);
    await runDeduplicatedFrontendBuild(baseOpts);
    expect(runs).toBe(2);

    await runDeduplicatedFrontendBuild({ ...baseOpts, forceRebuild: true });
    expect(runs).toBe(3);

    await runDeduplicatedFrontendBuild({
      ...baseOpts,
      env: { VITE_APP_URL: "https://app.standin.invalid/" },
    });
    expect(runs).toBe(4);

    let failOnce = true;
    const flakyCommand = async () => {
      runs += 1;
      if (failOnce) {
        failOnce = false;
        throw new Error("transient vite failure");
      }
    };
    invalidateFrontendBuildCache(distDir);
    await expect(
      runDeduplicatedFrontendBuild({ ...baseOpts, runCommand: flakyCommand }),
    ).rejects.toThrow("transient vite failure");
    await runDeduplicatedFrontendBuild({
      ...baseOpts,
      runCommand: flakyCommand,
    });
    expect(runs).toBe(6);
  });
});
