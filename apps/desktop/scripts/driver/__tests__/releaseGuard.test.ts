/*
 * Unit tests for release-binary driver isolation. Uses synthetic fixtures only
 * and never builds native code or launches the real desktop app.
 */

import { access, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { hashDirectoryTree } from "../driverFileHelpers";
import {
  getHostFrontendDistDir,
  preparePristineReleaseStage,
  probeNoDriverListener,
  RELEASE_FRONTEND_STANDIN_ENV,
  verifyRelease,
} from "../releaseGuard";
import { readConfinedBundleExecutable } from "../releasePlistHelpers";
import {
  createMissingEvidenceCases,
  createPoisonedBundleCases,
  createSymlinkedBinaryBundle,
  createSyntheticBundle,
  makeCargoMetadataJson,
  makeHostTauriConfigJson,
  makeTempWorkspace,
  makeUnresolvedCargoGraphs,
  writeCleanExternalReleaseDirs,
  writeDriverProbeScripts,
  writeHostStageFixture,
} from "./releaseGuard.fixtures";
import {
  createHardeningRejectionCases,
  makeCargoMetadataWithKeyboardTypesJson,
  makeOptionalDriverCargoMetadataJson,
  writeConfigWithoutFrontendDist,
} from "./releaseGuard.hardening.fixtures";
import type { ReleaseRejectionCase } from "./releaseGuard.hardening.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-release-guard-test-");
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  const toRemove = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    toRemove.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("verifyRelease (release isolation guard)", () => {
  it("rejects instrumentation even in a renamed stripped release", async () => {
    const dir = await _makeWorkspace();
    const renamedApp = await createSyntheticBundle(dir, {
      appName: "AvandarReleaseRenamed.app",
      bundleIdentifier: "com.avandarlabs.desktop",
      executableName: "AvandarStripped",
      binaryPayload: Buffer.from(
        "\xcf\xfa\xed\xfestripped-symbols-gone\0TAURI_WEBDRIVER_PORT\0/wdio/eval\0",
        "latin1",
      ),
    });
    const cleanApp = await createSyntheticBundle(dir, {
      appName: "AvandarClean.app",
    });
    const instrumentedGraph = makeCargoMetadataJson([
      "tauri-plugin-wdio-webdriver",
    ]);
    const cleanGraph = makeCargoMetadataJson([]);
    const symlinkedApp = await createSymlinkedBinaryBundle(
      dir,
      Buffer.from("\xcf\xfa\xed\xfe\0TAURI_WEBDRIVER_PORT\0", "latin1"),
    );

    const driverRejections = [
      verifyRelease(renamedApp, instrumentedGraph),
      verifyRelease(renamedApp, cleanGraph),
      verifyRelease(cleanApp, instrumentedGraph),
      verifyRelease(cleanApp, makeOptionalDriverCargoMetadataJson()),
      verifyRelease(symlinkedApp, cleanGraph),
    ];
    await Promise.all(
      driverRejections.map(async (attempt) => {
        await expect(attempt).rejects.toThrow(/driver/i);
      }),
    );
    const realLike = makeCargoMetadataWithKeyboardTypesJson();
    await expect(verifyRelease(cleanApp, cleanGraph)).resolves.toBeUndefined();
    await expect(verifyRelease(cleanApp, realLike)).resolves.toBeUndefined();
  });

  it.each([
    "file_session_store.rs",
    "profile_driver.rs",
    "session_sign_in.rs",
  ])("rejects a release that carries the driver fixture %s", async (file) => {
    const dir = await _makeWorkspace();
    const fixtureSource = await readFile(
      new URL(`../fixtures/${file}`, import.meta.url),
      "utf8",
    );
    expect(fixtureSource).toMatch(/"avandar-driver: /);
    const bundle = await createSyntheticBundle(dir, {
      binaryPayload: Buffer.from(
        `\xcf\xfa\xed\xfe${fixtureSource}`,
        "latin1",
      ),
    });
    await expect(
      verifyRelease(bundle, makeCargoMetadataJson([])),
    ).rejects.toThrow(/driver/i);
  });

  it("builds the release check with stand-ins that reach no real service", () => {
    expect(RELEASE_FRONTEND_STANDIN_ENV).toMatchObject({
      VITE_SUPABASE_API_URL: "https://supabase.standin.invalid",
      VITE_APP_URL: "https://app.standin.invalid/",
      AVANDAR_DESKTOP_OAUTH_CLIENT_ID: "00000000-0000-4000-8000-000000000002",
    });
  });

  it("rejects poisoned copies, spoofed plists, auxiliary binaries, and bad links", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const cleanApp = await createSyntheticBundle(dir, { appName: "Clean.app" });
    const poisonedCases = await createPoisonedBundleCases(dir);
    const { traversalApp, cases: hardeningCases } =
      await createHardeningRejectionCases({ dir, cleanApp });

    await expect(readConfinedBundleExecutable(traversalApp)).rejects.toThrow(
      /traversal|separator/i,
    );
    const rejectionCases: ReleaseRejectionCase[] = [
      ...poisonedCases,
      ...hardeningCases,
    ];
    await Promise.all(
      rejectionCases.map(async (testCase) => {
        await expect(
          verifyRelease(testCase.bundle, cleanGraph, testCase.verifyOptions),
        ).rejects.toThrow(testCase.error);
      }),
    );
  });

  it("accepts Tauri internal runtime hosts and cargo tree file graphs", async () => {
    const dir = await _makeWorkspace();
    const cleanApp = await createSyntheticBundle(dir, {
      appName: "TauriHosts.app",
      extraFiles: {
        "Contents/Resources/app.js":
          'const ipc = "http://ipc.localhost"; const app = "https://tauri.localhost";',
      },
    });
    const cleanTreePath = join(dir, "cargo-tree.txt");
    await writeFile(
      cleanTreePath,
      "avandar-desktop v0.0.0\n└── tauri v2.11.5\n",
    );
    const treeCheck = verifyRelease(cleanApp, cleanTreePath);
    await expect(treeCheck).resolves.toBeUndefined();
    const badTree =
      "avandar-desktop v0.0.0\n└── tauri-plugin-wdio-webdriver v1.5.1\n";
    await expect(verifyRelease(cleanApp, badTree)).rejects.toThrow(/driver/i);
  });
  it("rejects missing evidence in bundle, executable, plist, resources, or graph", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const cleanApp = await createSyntheticBundle(dir, {
      appName: "ValidForGraphTests.app",
    });

    const badGraphs = [
      "",
      "{}",
      join(dir, "missing-graph.json"),
      ...makeUnresolvedCargoGraphs(),
    ];
    await expect(
      verifyRelease(join(dir, "Missing.app"), cleanGraph),
    ).rejects.toThrow(/missing/i);
    await Promise.all(
      badGraphs.map(async (invalidGraph) => {
        await expect(verifyRelease(cleanApp, invalidGraph)).rejects.toThrow(
          /missing/i,
        );
      }),
    );
    const missingCases = await createMissingEvidenceCases(dir);
    await Promise.all(
      missingCases.map(async (testCase) => {
        await expect(
          verifyRelease(testCase.bundle, cleanGraph),
        ).rejects.toThrow(testCase.error);
      }),
    );
    const noFrontendDir = await writeConfigWithoutFrontendDist(dir);
    await expect(getHostFrontendDistDir(noFrontendDir)).rejects.toThrow(
      /frontendDist/i,
    );
  });

  it("rejects external capabilities or frontend dist with dev URLs", async () => {
    const dir = await _makeWorkspace();
    const cleanApp = await createSyntheticBundle(dir);
    const cleanGraph = makeCargoMetadataJson([]);
    const { capsDir, distDir } = await writeCleanExternalReleaseDirs(dir);
    const opts = { capabilitiesDir: capsDir, frontendDistDir: distDir };

    const cleanPass = verifyRelease(cleanApp, cleanGraph, opts);
    await expect(cleanPass).resolves.toBeUndefined();

    const badChunks = [
      'export const a = "http://localhost:9999/auth";',
      'export const b = "http://localhost:5173/api";',
      'export const c = "http://127.0.0.1:54321/rest";',
    ];
    for (const badChunk of badChunks) {
      await writeFile(join(distDir, "app.js"), badChunk);
      await expect(verifyRelease(cleanApp, cleanGraph, opts)).rejects.toThrow(
        /development address/i,
      );
    }
    await rm(join(distDir, "app.js"));
    await writeFile(
      join(capsDir, "acl-dev.json"),
      '{"url":"http://localhost:9999","storageKey":"supabase.auth.token"}',
    );
    await expect(verifyRelease(cleanApp, cleanGraph, opts)).rejects.toThrow(
      /development address/i,
    );
  });

  it.each([
    { before: 52, after: 52, code: 0, forwarded: true },
    { before: 52, after: 52, code: 42, forwarded: false },
    { before: 52, after: undefined, code: 0, forwarded: false },
    { before: undefined, after: undefined, code: 0, forwarded: false },
  ])(
    "attributes only a forwarded release launch to an existing copy ($before, $after, $code)",
    async ({ before, after, code, forwarded }) => {
      const observations = [before, after];
      await expect(
        probeNoDriverListener({
          executablePath: process.execPath,
          args: ["-e", `process.exit(${code})`],
          observationMs: 1200,
          readIncumbent: async () => {
            return observations.shift();
          },
        }),
      ).rejects.toThrow(forwarded ? /already running/i : /exited before/i);
    },
  );

  it("fails closed when a binary binds the driver port, exits early, or fails spawn", async () => {
    const dir = await _makeWorkspace();
    const { silentScript, listeningScript, crashingScript } =
      await writeDriverProbeScripts(dir);
    const runProbe = ({
      script,
      observationMs,
    }: {
      script: string;
      observationMs: number;
    }) => {
      return probeNoDriverListener({
        executablePath: process.execPath,
        args: [script],
        observationMs,
      });
    };

    await expect(
      runProbe({ script: silentScript, observationMs: 250 }),
    ).resolves.toBeUndefined();
    await expect(
      runProbe({ script: listeningScript, observationMs: 1200 }),
    ).rejects.toThrow(/driver/i);
    await expect(
      runProbe({ script: crashingScript, observationMs: 1200 }),
    ).rejects.toThrow(/exited before/i);
    await expect(
      probeNoDriverListener({
        executablePath: join(dir, "nonexistent-release-bin"),
        observationMs: 250,
      }),
    ).rejects.toThrow(/failed to launch/i);
  });

  it("stages an unmodified release copy with devUrl null and rebased paths without mutating src-tauri", async () => {
    const dir = await _makeWorkspace();
    const desktopDir = join(dir, "apps/desktop");
    const hostSrcTauriDir = join(desktopDir, "src-tauri");
    const hostCargoToml = '[package]\nname = "avandar-desktop"\n';
    const hostConfigJson = makeHostTauriConfigJson("../../../dist");
    await writeHostStageFixture(hostSrcTauriDir);
    await Promise.all([
      writeFile(join(hostSrcTauriDir, "Cargo.toml"), hostCargoToml, "utf8"),
      writeFile(join(hostSrcTauriDir, "Cargo.lock"), "# lock\n", "utf8"),
      writeFile(
        join(hostSrcTauriDir, "tauri.conf.json"),
        hostConfigJson,
        "utf8",
      ),
    ]);
    const hostHashBefore = await hashDirectoryTree({
      rootDir: hostSrcTauriDir,
      excludeNames: [],
    });

    const stage = await preparePristineReleaseStage({
      desktopDir,
      target: "aarch64-apple-darwin",
    });
    const override = JSON.parse(stage.configOverrideJson) as {
      version?: unknown;
      build: Record<string, unknown>;
    };

    expect(stage.stageProjectDir).toBe(
      resolve(desktopDir, "build/release-guard-stage/aarch64-apple-darwin"),
    );
    expect(stage.stageSrcTauriDir).toBe(
      resolve(stage.stageProjectDir, "src-tauri"),
    );
    expect(stage.releaseTargetDir).toBe(
      resolve(desktopDir, "build/release-guard-target/aarch64-apple-darwin"),
    );
    expect(stage.beforeBuildCommand).toBe("pnpm --dir ../.. build");
    expect(stage.beforeBuildCwd).toBe(resolve(desktopDir));
    expect(stage.resolvedFrontendDist).toBe(resolve(dir, "dist"));
    expect(Object.keys(override).sort()).toEqual(["build", "version"]);
    expect(Object.keys(override.build).sort()).toEqual([
      "beforeBuildCommand",
      "devUrl",
      "frontendDist",
    ]);
    expect(override.build.devUrl).toBeNull();
    expect(override.build.beforeBuildCommand).toBe("");
    expect(
      resolve(stage.stageSrcTauriDir, String(override.build.frontendDist)),
    ).toBe(resolve(dir, "dist"));
    expect(resolve(stage.stageSrcTauriDir, String(override.version))).toBe(
      resolve(desktopDir, "package.json"),
    );
    await expect(
      readFile(join(stage.stageSrcTauriDir, "Cargo.toml"), "utf8"),
    ).resolves.toBe(hostCargoToml);
    await expect(
      readFile(join(stage.stageSrcTauriDir, "tauri.conf.json"), "utf8"),
    ).resolves.toBe(hostConfigJson);
    await expect(
      access(join(stage.stageSrcTauriDir, "icons/icon.icns")),
    ).resolves.toBeUndefined();
    await expect(
      access(join(stage.stageSrcTauriDir, "target")),
    ).rejects.toThrow();
    await expect(access(join(stage.stageSrcTauriDir, "gen"))).rejects.toThrow();
    await expect(
      hashDirectoryTree({ rootDir: hostSrcTauriDir, excludeNames: [] }),
    ).resolves.toBe(hostHashBefore);
  });

  it("uses object beforeBuildCommand cwd and omits version override for semver strings", async () => {
    const dir = await _makeWorkspace();
    const desktopDir = join(dir, "apps/desktop");
    const hostSrcTauriDir = join(desktopDir, "src-tauri");
    await writeHostStageFixture(hostSrcTauriDir);
    await writeFile(
      join(hostSrcTauriDir, "tauri.conf.json"),
      JSON.stringify({
        version: "1.2.3",
        identifier: "com.avandarlabs.desktop",
        build: {
          beforeBuildCommand: { script: "pnpm build", cwd: "../.." },
          devUrl: "http://127.0.0.1:5173",
          frontendDist: "../../../dist",
        },
      }),
      "utf8",
    );

    const stage = await preparePristineReleaseStage({
      desktopDir,
      target: "x86_64-apple-darwin",
    });
    const override = JSON.parse(stage.configOverrideJson) as {
      version?: unknown;
      build: Record<string, unknown>;
    };

    expect(stage.beforeBuildCommand).toBe("pnpm build");
    expect(stage.beforeBuildCwd).toBe(resolve(hostSrcTauriDir, "../.."));
    expect(Object.keys(override)).toEqual(["build"]);
    expect(override.build.devUrl).toBeNull();
    expect(override.build.beforeBuildCommand).toBe("");
    expect(
      resolve(stage.stageSrcTauriDir, String(override.build.frontendDist)),
    ).toBe(resolve(dir, "dist"));
  });
});
