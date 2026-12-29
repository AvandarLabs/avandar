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
} from "../buildDriver";
import { copyHostTreeForStage } from "../driverFileHelpers";
import {
  DRIVER_ACL_PERMISSION,
  DRIVER_CRATE_NAME,
  DRIVER_CRATE_VERSION,
  patchCapabilityForDriver,
  patchCargoManifestForDriver,
  patchLibRsForDriver,
  patchTauriConfigForDriver,
} from "../driverStageHelpers";
import { probeNoDriverListener, verifyRelease } from "../releaseGuard";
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

    await expect(verifyRelease(renamedApp, instrumentedGraph)).rejects.toThrow(
      /driver/i,
    );
    await expect(verifyRelease(renamedApp, cleanGraph)).rejects.toThrow(
      /driver/i,
    );
    await expect(verifyRelease(cleanApp, instrumentedGraph)).rejects.toThrow(
      /driver/i,
    );
    await expect(verifyRelease(cleanApp, cleanGraph)).resolves.toBeUndefined();

    const symlinkedApp = await createSymlinkedBinaryBundle(
      dir,
      Buffer.from("\xcf\xfa\xed\xfe\0TAURI_WEBDRIVER_PORT\0", "latin1"),
    );
    await expect(verifyRelease(symlinkedApp, cleanGraph)).rejects.toThrow(
      /driver/i,
    );
  });

  it("rejects poisoned copies with test ACL, test IDs, or dev addresses", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const poisonedCases = await createPoisonedBundleCases(dir);

    await Promise.all(
      poisonedCases.map(async (testCase) => {
        await expect(
          verifyRelease(testCase.bundle, cleanGraph),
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
      "utf8",
    );
    await expect(
      verifyRelease(cleanApp, cleanTreePath),
    ).resolves.toBeUndefined();

    const poisonedTree =
      "avandar-desktop v0.0.0\n└── tauri-plugin-wdio-webdriver v1.5.1\n";
    await expect(verifyRelease(cleanApp, poisonedTree)).rejects.toThrow(
      /driver/i,
    );
  });

  it("rejects missing evidence in bundle, executable, plist, resources, or graph", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const cleanApp = await createSyntheticBundle(dir, {
      appName: "ValidForGraphTests.app",
    });

    await expect(
      verifyRelease(join(dir, "Missing.app"), cleanGraph),
    ).rejects.toThrow(/missing/i);
    await Promise.all(
      [
        "",
        "{}",
        join(dir, "missing-graph.json"),
        ...makeUnresolvedCargoGraphs(),
      ].map(async (invalidGraph) => {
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

  it("fails closed when a launched binary binds the driver port or exits early", async () => {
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
    await expect(runProbe(crashingScript, 1200)).rejects.toThrow(/exited before/i);
  });
});

describe("buildDriver cacheKey, architecture guard (F5), and staging", () => {
  it("rebuilds when the requested target slice or any cache input changes", () => {
    const arm = makeCacheInputs({ target: "aarch64-apple-darwin" });
    const intel = makeCacheInputs({ target: "x86_64-apple-darwin" });
    const mutatedInputs = [
      makeCacheInputs({ flavor: "driver-crash" }),
      makeCacheInputs({ toolchainVersion: "rustc 1.96.0" }),
      makeCacheInputs({ cargoLockHash: "changed" }),
      makeCacheInputs({ pnpmLockHash: "changed" }),
      makeCacheInputs({ tauriConfigHash: "changed" }),
      makeCacheInputs({ sourceTreeHash: "changed" }),
      makeCacheInputs({ frontendDistHash: "changed" }),
    ];

    expect(cacheKey(arm)).not.toBe(cacheKey(intel));
    expect(cacheKey(arm)).toBe(cacheKey(makeCacheInputs()));
    mutatedInputs.forEach((candidate) => {
      expect(cacheKey(arm)).not.toBe(cacheKey(candidate));
    });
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
    expect(checkArch("aarch64-apple-darwin", "x86_64\n")).toThrow(
      /arm64.*x86_64|mismatch/i,
    );
    expect(checkArch("x86_64-apple-darwin", "x86_64 arm64\n")).toThrow(
      /x86_64/i,
    );
  });

  it("parses driver:build CLI arguments with and without a pnpm -- separator", () => {
    const intel = parseBuildDriverCliArgs(["--target", "x86_64-apple-darwin"]);
    expect(intel).toEqual({
      target: "x86_64-apple-darwin",
      flavor: "driver",
      forceRebuild: false,
    });
    const crash = parseBuildDriverCliArgs([
      "--",
      "--target=aarch64-apple-darwin",
      "--flavor",
      "driver-crash",
      "--no-cache",
    ]);
    expect(crash).toEqual({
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
    expect(patchLib(sampleLib, "driver-crash")).toContain(
      "std::process::exit(42)",
    );
    expect(() => {
      patchLib("pub fn run() {}", "driver");
    }).toThrow(/Failed to locate/i);
    expect(() => {
      patchLib(
        "fn a() { tauri::Builder::default(); tauri::Builder::default(); }",
        "driver",
      );
    }).toThrow(/found 2/i);

    const scopedPerm = {
      identifier: "fs:allow-read",
      allow: [{ path: "$APPDATA/*" }],
    };
    const patchedCap = patchCapabilityForDriver(
      JSON.stringify({
        identifier: "main",
        permissions: ["core:default", scopedPerm],
      }),
    );
    expect(JSON.parse(patchedCap).permissions).toEqual([
      "core:default",
      scopedPerm,
      DRIVER_ACL_PERMISSION,
    ]);
    expect(() => {
      patchCapabilityForDriver(
        JSON.stringify({
          identifier: "main",
          permissions: [{ identifier: DRIVER_ACL_PERMISSION }],
        }),
      );
    }).toThrow(/must not already grant/i);

    const dir = await _makeWorkspace();
    const hostDir = join(dir, "apps/desktop/src-tauri");
    const stageDir = join(dir, "apps/desktop/build/stage/src-tauri");
    const patchConfig = (frontendDist: string, beforeCmd?: unknown) => {
      return patchTauriConfigForDriver({
        hostConfigJson: makeHostTauriConfigJson(frontendDist, beforeCmd),
        hostSrcTauriDir: hostDir,
        stagedSrcTauriDir: stageDir,
        flavor: "driver",
      });
    };
    const staged = patchConfig("../../../dist-desktop");
    const parsed = JSON.parse(staged.configJson) as {
      identifier: string;
      build: {
        devUrl?: string;
        beforeBuildCommand: string;
        frontendDist: string;
      };
      bundle: { targets: string[]; icon: string[] };
    };
    expect(staged.beforeBuildCwd).toBe(resolve(dir, "apps/desktop"));
    expect(staged.resolvedFrontendDist).toBe(resolve(dir, "dist-desktop"));
    expect(parsed.identifier).toBe("com.avandarlabs.desktop.test");
    expect(parsed.build.devUrl).toBeUndefined();
    expect(parsed.build.beforeBuildCommand).toBe("");
    expect(resolve(stageDir, parsed.build.frontendDist)).toBe(
      resolve(dir, "dist-desktop"),
    );
    expect(parsed.bundle).toMatchObject({
      targets: ["app"],
      icon: ["icons/icon.icns"],
    });
    const objCmd = patchConfig("../../../dist", {
      script: "pnpm build",
      cwd: "../..",
    });
    expect(objCmd.beforeBuildCommand).toBe("pnpm build");
    expect(objCmd.beforeBuildCwd).toBe(resolve(hostDir, "../.."));
    const objDefault = patchConfig("../../../dist", { script: "pnpm build" });
    expect(objDefault.beforeBuildCwd).toBe(resolve(dir, "apps/desktop"));

    await writeHostStageFixture(hostDir);
    await copyHostTreeForStage({
      hostSrcTauriDir: hostDir,
      stageSrcTauriDir: stageDir,
    });
    const iconAccess = access(join(stageDir, "icons/icon.icns"));
    await expect(iconAccess).resolves.toBeUndefined();
    await expect(access(join(stageDir, "target"))).rejects.toThrow();
    await expect(access(join(stageDir, "gen"))).rejects.toThrow();
  });
});
