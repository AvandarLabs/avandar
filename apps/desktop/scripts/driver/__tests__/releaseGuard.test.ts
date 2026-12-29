/*
 * Unit tests for release-binary driver isolation (F3), architecture-keyed
 * driver caching (F5), and staged host patching. Uses synthetic fixtures only;
 * never builds native code or launches the real desktop app.
 */

import { access, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertLipoArchsMatchTarget,
  cacheKey,
  getMacArchFromTarget,
  parseBuildDriverCliArgs,
  readCachedExecutableIfValid,
} from "../buildDriver";
import { copyHostTreeForStage } from "../driverFileHelpers";
import {
  DRIVER_ACL_PERMISSION,
  DRIVER_CRATE_NAME,
  DRIVER_CRATE_VERSION,
  makeStandinProcessEnv,
  patchCapabilityForDriver,
  patchCargoManifestForDriver,
  patchLibRsForDriver,
  patchTauriConfigForDriver,
} from "../driverStageHelpers";
import {
  getHostFrontendDistDir,
  probeNoDriverListener,
  verifyRelease,
} from "../releaseGuard";
import { readConfinedBundleExecutable } from "../releasePlistHelpers";
import {
  createMissingEvidenceCases,
  createPoisonedBundleCases,
  createSymlinkedBinaryBundle,
  createSyntheticBundle,
  makeCacheInputs,
  makeCargoMetadataJson,
  makeHostTauriConfigJson,
  makeTempWorkspace,
  makeUnresolvedCargoGraphs,
  writeCleanExternalReleaseDirs,
  writeDriverProbeScripts,
  writeHostStageFixture,
} from "./releaseGuard.fixtures";
import {
  AMBIENT_ENV_WITH_DRIVER_KEYS,
  createHardeningRejectionCases,
  makeCargoMetadataWithKeyboardTypesJson,
  makeMutatedCacheInputVariants,
  makeOptionalDriverCargoMetadataJson,
  writeConfigWithoutFrontendDist,
  writeEscapedCacheMetadata,
} from "./releaseGuard.hardening.fixtures";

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

describe("verifyRelease (F3 release isolation guard)", () => {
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
    await Promise.all(
      [...poisonedCases, ...hardeningCases].map(async (testCase) => {
        const opts =
          "verifyOptions" in testCase ? testCase.verifyOptions : undefined;
        await expect(
          verifyRelease(testCase.bundle, cleanGraph, opts),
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
    await writeFile(cleanTreePath, "avandar-desktop v0.0.0\n└── tauri v2.11.5\n");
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

  it("fails closed when a binary binds the driver port, exits early, or fails spawn", async () => {
    const dir = await _makeWorkspace();
    const { silentScript, listeningScript, crashingScript } =
      await writeDriverProbeScripts(dir);
    const runProbe = (script: string, observationMs: number) => {
      return probeNoDriverListener({
        executablePath: process.execPath,
        args: [script],
        observationMs,
      });
    };

    await expect(runProbe(silentScript, 250)).resolves.toBeUndefined();
    await expect(runProbe(listeningScript, 1200)).rejects.toThrow(/driver/i);
    await expect(runProbe(crashingScript, 1200)).rejects.toThrow(
      /exited before/i,
    );
    await expect(
      probeNoDriverListener({
        executablePath: join(dir, "nonexistent-release-bin"),
        observationMs: 250,
      }),
    ).rejects.toThrow(/failed to launch/i);
  });
});

describe("buildDriver cacheKey, architecture guard (F5), and staging", () => {
  it("rebuilds when the requested slice, cache input, or cache path escapes", async () => {
    const arm = makeCacheInputs({ target: "aarch64-apple-darwin" });
    const intel = makeCacheInputs({ target: "x86_64-apple-darwin" });
    expect(cacheKey(arm)).not.toBe(cacheKey(intel));
    expect(cacheKey(arm)).toBe(cacheKey(makeCacheInputs()));
    makeMutatedCacheInputVariants().forEach((candidate) => {
      expect(cacheKey(arm)).not.toBe(cacheKey(candidate));
    });
    const escaped = await writeEscapedCacheMetadata(await _makeWorkspace());
    await expect(
      readCachedExecutableIfValid({
        ...escaped,
        target: "aarch64-apple-darwin",
        flavor: "driver",
      }),
    ).resolves.toBeUndefined();
  });

  it("rejects lipo architecture mismatches before returning a cached binary", () => {
    const checkArch = (target: string, lipoOutput: string) => {
      return () => {
        assertLipoArchsMatchTarget({
          target,
          lipoOutput,
          executablePath: "/tmp/Avandar.app/Contents/MacOS/avandar-desktop",
        });
      };
    };
    expect(getMacArchFromTarget("aarch64-apple-darwin")).toBe("arm64");
    expect(getMacArchFromTarget("x86_64-apple-darwin")).toBe("x86_64");
    expect(checkArch("aarch64-apple-darwin", "arm64\n")).not.toThrow();
    expect(checkArch("aarch64-apple-darwin", "x86_64\n")).toThrow(/mismatch/i);
    expect(checkArch("x86_64-apple-darwin", "x86_64 arm64\n")).toThrow(/x86_64/i);
  });

  it("parses driver:build CLI args and strips ambient Vite/Tauri env vars", () => {
    expect(parseBuildDriverCliArgs(["--target", "x86_64-apple-darwin"])).toEqual(
      { target: "x86_64-apple-darwin", flavor: "driver", forceRebuild: false },
    );
    const crashArgs = [
      "--",
      "--target=aarch64-apple-darwin",
      "--flavor",
      "driver-crash",
      "--no-cache",
    ];
    expect(parseBuildDriverCliArgs(crashArgs)).toEqual({
      target: "aarch64-apple-darwin",
      flavor: "driver-crash",
      forceRebuild: true,
    });
    expect(() => {
      parseBuildDriverCliArgs([]);
    }).toThrow(/--target/i);
    expect(() => {
      parseBuildDriverCliArgs(["--target", "x86_64-pc-windows-msvc"]);
    }).toThrow(/unsupported/i);

    const sanitized = makeStandinProcessEnv(
      { VITE_APP_URL: "http://127.0.0.1:1/" },
      AMBIENT_ENV_WITH_DRIVER_KEYS,
    );
    expect(sanitized).toEqual({
      PATH: "/usr/bin",
      VITE_APP_URL: "http://127.0.0.1:1/",
    });
  });

  it("patches staged Cargo.toml, lib.rs anchor, ACL, and config failing closed", async () => {
    const patchedToml = patchCargoManifestForDriver(
      '[package]\nname = "avandar-desktop"\n\n[dependencies]\ntauri = "=2.11.5"\n',
    );
    expect(patchedToml).toContain(
      `${DRIVER_CRATE_NAME} = "${DRIVER_CRATE_VERSION}"`,
    );
    expect(() => {
      patchCargoManifestForDriver(patchedToml);
    }).toThrow(/must not already contain/i);

    const sampleLib =
      "// Keep tauri::Builder::default() ignored\npub fn run() -> tauri::Result<()> {\n    tauri::Builder::default().run(tauri::generate_context!())\n}";
    const patchLib = (libRsSource: string, flavor: "driver" | "driver-crash") => {
      return patchLibRsForDriver({ libRsSource, flavor });
    };
    expect(patchLib(sampleLib, "driver")).toContain(
      "tauri_plugin_wdio_webdriver::init()",
    );
    expect(patchLib(sampleLib, "driver-crash")).toContain("process::exit(42)");
    expect(() => {
      patchLib("pub fn run() {}", "driver");
    }).toThrow(/Failed to locate/i);
    expect(() => {
      patchLib("fn a() { tauri::Builder::default(); tauri::Builder::default(); }", "driver");
    }).toThrow(/found 2/i);

    const scopedPerm = { identifier: "fs:allow-read", allow: [{ path: "$APPDATA/*" }] };
    const patchedCap = patchCapabilityForDriver(
      JSON.stringify({ identifier: "main", permissions: ["core:default", scopedPerm] }),
    );
    expect(JSON.parse(patchedCap).permissions).toEqual([
      "core:default",
      scopedPerm,
      DRIVER_ACL_PERMISSION,
    ]);
    expect(() => {
      patchCapabilityForDriver(
        JSON.stringify({ identifier: "main", permissions: [{ identifier: DRIVER_ACL_PERMISSION }] }),
      );
    }).toThrow(/must not already grant/i);

    const dir = await _makeWorkspace();
    const hostDir = join(dir, "apps/desktop/src-tauri");
    const stageDir = join(dir, "apps/desktop/build/stage/src-tauri");
    const patchCfg = (frontendDist: string, beforeCmd?: unknown) => {
      return patchTauriConfigForDriver({
        hostConfigJson: makeHostTauriConfigJson(frontendDist, beforeCmd),
        hostSrcTauriDir: hostDir,
        stagedSrcTauriDir: stageDir,
        flavor: "driver",
      });
    };
    const staged = patchCfg("../../../dist-desktop");
    const parsed = JSON.parse(staged.configJson) as {
      identifier: string;
      build: Record<string, unknown>;
      bundle: Record<string, unknown>;
    };
    expect(staged.beforeBuildCwd).toBe(resolve(dir, "apps/desktop"));
    expect(staged.resolvedFrontendDist).toBe(resolve(dir, "dist-desktop"));
    expect(parsed.identifier).toBe("com.avandarlabs.desktop.test");
    expect(parsed.build.devUrl).toBeUndefined();
    expect(parsed.build.beforeBuildCommand).toBe("");
    expect(resolve(stageDir, String(parsed.build.frontendDist))).toBe(
      resolve(dir, "dist-desktop"),
    );
    expect(parsed.bundle).toMatchObject({ targets: ["app"], icon: ["icons/icon.icns"] });
    const obj = patchCfg("../../../dist", { script: "pnpm build", cwd: "../.." });
    expect(obj.beforeBuildCommand).toBe("pnpm build");
    expect(obj.beforeBuildCwd).toBe(resolve(hostDir, "../.."));
    const nil = patchCfg("../../../dist", { script: "pnpm build", cwd: null });
    expect(nil.beforeBuildCwd).toBe(resolve(dir, "apps/desktop"));

    await writeHostStageFixture(hostDir);
    const stageCopy = { hostSrcTauriDir: hostDir, stageSrcTauriDir: stageDir };
    await copyHostTreeForStage(stageCopy);
    await expect(access(join(stageDir, "icons/icon.icns"))).resolves.toBeUndefined();
    await expect(access(join(stageDir, "target"))).rejects.toThrow();
    await expect(access(join(stageDir, "gen"))).rejects.toThrow();
  });
});
