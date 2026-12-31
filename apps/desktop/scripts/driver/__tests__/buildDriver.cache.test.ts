/*
 * Behavioral unit tests for driver cache key completeness, in-process
 * frontend build deduplication, and staged Cargo.lock reuse across rebuilds.
 */

import {
  access,
  chmod,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDriver } from "../buildDriver";
import {
  cacheKey,
  collectDriverCacheInputs,
  makeStagingOverlayHash,
} from "../driverCacheHelpers";
import {
  invalidateFrontendBuildCache,
  makeDriverLockCacheKey,
  resetFrontendBuildCache,
  restoreCachedDriverLock,
  runDeduplicatedFrontendBuild,
  saveCachedDriverLock,
} from "../driverFrontendBuildHelpers";
import { DRIVER_CRATE_NAME, DRIVER_CRATE_VERSION } from "../driverStageHelpers";
import { makeDriverServiceEnv } from "../makeDriverServiceEnv";
import { DRIVER_FRONTEND_STANDIN_ENV } from "../makeStandinProcessEnv";
import {
  makeHostTauriConfigJson,
  makeTempWorkspace,
} from "./releaseGuard.fixtures";

const tempDirs: string[] = [];

const REPO_FIXTURE_FILES: Readonly<Record<string, string>> = {
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  "dist/index.html": "<html><body>ok</body></html>\n",
  "apps/desktop/package.json": JSON.stringify({
    name: "@avandar/desktop",
    version: "0.0.0",
  }),
  "apps/desktop/src-tauri/Cargo.toml": [
    "[package]",
    'name = "avandar-desktop"',
    'version = "0.0.0"',
    "",
    "[dependencies]",
    'tauri = "=2.11.5"',
    "",
  ].join("\n"),
  "apps/desktop/src-tauri/Cargo.lock":
    'version = 4\n\n[[package]]\nname = "avandar-desktop"\nversion = "0.0.0"\n',
  "apps/desktop/src-tauri/tauri.conf.json":
    makeHostTauriConfigJson("../../../dist"),
  "apps/desktop/src-tauri/src/lib.rs":
    "pub fn run() -> tauri::Result<()> {\n    let launcher = Arc::new(session::launcher(app.handle()));\n    tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {})).run(tauri::generate_context!())\n}\n",
  "apps/desktop/src-tauri/capabilities/main.json": JSON.stringify({
    identifier: "main",
    permissions: ["core:default"],
  }),
};

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-driver-cache-test-");
  tempDirs.push(dir);
  return dir;
}

async function _writeFiles({
  rootDir,
  files,
}: Readonly<{
  rootDir: string;
  files: Readonly<Record<string, string>>;
}>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([relPath, content]) => {
      const targetPath = join(rootDir, relPath);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, content, "utf8");
    }),
  );
}

async function _createRepoFixture(repoRoot: string): Promise<{
  hostSrcTauriDir: string;
  stageSrcTauriDir: string;
  frontendDistDir: string;
  packageJsonPath: string;
}> {
  await _writeFiles({ rootDir: repoRoot, files: REPO_FIXTURE_FILES });
  return {
    hostSrcTauriDir: join(repoRoot, "apps/desktop/src-tauri"),
    stageSrcTauriDir: join(
      repoRoot,
      "apps/desktop/build/driver-stage/driver/aarch64-apple-darwin/src-tauri",
    ),
    frontendDistDir: join(repoRoot, "dist"),
    packageJsonPath: join(repoRoot, "apps/desktop/package.json"),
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
    const fixture = await _createRepoFixture(repoRoot);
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

  it("changes stagingOverlayHash when flavor or buildDriver.ts changes", async () => {
    const repoRoot = await _makeWorkspace();
    const fixture = await _createRepoFixture(repoRoot);
    const buildScriptA = join(repoRoot, "buildDriverA.ts");
    const buildScriptB = join(repoRoot, "buildDriverB.ts");
    await Promise.all([
      writeFile(
        buildScriptA,
        "export const buildArgs = ['--debug'];\n",
        "utf8",
      ),
      writeFile(
        buildScriptB,
        "export const buildArgs = ['--debug', '--verbose'];\n",
        "utf8",
      ),
    ]);

    const driverHash = await makeStagingOverlayHash({
      hostSrcTauriDir: fixture.hostSrcTauriDir,
      stageSrcTauriDir: fixture.stageSrcTauriDir,
      flavor: "driver",
      buildDriverFilePath: buildScriptA,
    });
    const crashHash = await makeStagingOverlayHash({
      hostSrcTauriDir: fixture.hostSrcTauriDir,
      stageSrcTauriDir: fixture.stageSrcTauriDir,
      flavor: "driver-crash",
      buildDriverFilePath: buildScriptA,
    });
    const changedScriptHash = await makeStagingOverlayHash({
      hostSrcTauriDir: fixture.hostSrcTauriDir,
      stageSrcTauriDir: fixture.stageSrcTauriDir,
      flavor: "driver",
      buildDriverFilePath: buildScriptB,
    });

    expect(crashHash).not.toBe(driverHash);
    expect(changedScriptHash).not.toBe(driverHash);
  });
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
  await _createRepoFixture(repoRoot);
  const webRecord = join(repoRoot, "web.json");
  const nativeRecord = join(repoRoot, "native.json");
  await _writeFiles({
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
    const fixture = await _createRepoFixture(repoRoot);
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

describe("resolved staged Cargo.lock reuse", () => {
  it("restores byte-identical lockfile for matching inputs and misses when host lock or driver pin changes", async () => {
    const workspace = await _makeWorkspace();
    const stageRootDir = join(workspace, "driver-stage");
    const hostCargoToml = '[dependencies]\ntauri = "=2.11.5"\n';
    const hostCargoLock = 'version = 4\nname = "avandar-desktop"\n';
    const resolvedDriverLock = `${hostCargoLock}\n[[package]]\nname = "tauri-plugin-wdio-webdriver"\nversion = "1.5.1"\n`;

    const lockKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: DRIVER_CRATE_VERSION,
    });
    const stage1LockPath = join(workspace, "stage1/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage1/Cargo.lock": resolvedDriverLock },
    });
    await saveCachedDriverLock({
      stageRootDir,
      lockKey,
      stageLockPath: stage1LockPath,
    });

    const stage2LockPath = join(workspace, "stage2/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage2/Cargo.lock": hostCargoLock },
    });
    const restored = await restoreCachedDriverLock({
      stageRootDir,
      lockKey,
      stageLockPath: stage2LockPath,
    });
    expect(restored).toBe(true);
    expect(await readFile(stage2LockPath, "utf8")).toBe(resolvedDriverLock);

    const changedHostLockKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock: `${hostCargoLock}# updated\n`,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: DRIVER_CRATE_VERSION,
    });
    const changedDriverPinKey = makeDriverLockCacheKey({
      hostCargoToml,
      hostCargoLock,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: "=1.6.0",
    });
    const stage3LockPath = join(workspace, "stage3/Cargo.lock");
    await _writeFiles({
      rootDir: workspace,
      files: { "stage3/Cargo.lock": hostCargoLock },
    });
    expect(
      await restoreCachedDriverLock({
        stageRootDir,
        lockKey: changedHostLockKey,
        stageLockPath: stage3LockPath,
      }),
    ).toBe(false);
    expect(
      await restoreCachedDriverLock({
        stageRootDir,
        lockKey: changedDriverPinKey,
        stageLockPath: stage3LockPath,
      }),
    ).toBe(false);
    expect(await readFile(stage3LockPath, "utf8")).toBe(hostCargoLock);
  });
});
