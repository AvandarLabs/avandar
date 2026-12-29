/*
 * Unit tests for release-binary driver isolation (F3), architecture-keyed
 * driver caching (F5), and staged host patching. Uses synthetic fixtures only;
 * never builds native code or launches the real desktop app.
 */

import { access, mkdir, rm, writeFile } from "node:fs/promises";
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
  createSyntheticBundle,
  makeCacheInputs,
  makeCargoMetadataJson,
  makeHostTauriConfigJson,
  makeTempWorkspace,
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
    await expect(verifyRelease(cleanApp, "")).rejects.toThrow(/missing/i);
    await expect(verifyRelease(cleanApp, "{}")).rejects.toThrow(/missing/i);
    await expect(
      verifyRelease(cleanApp, join(dir, "missing-graph.json")),
    ).rejects.toThrow(/missing/i);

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
    const capsDir = join(dir, "capabilities");
    const distDir = join(dir, "dist");

    await mkdir(capsDir, { recursive: true });
    await mkdir(distDir, { recursive: true });
    await writeFile(
      join(capsDir, "main.json"),
      JSON.stringify({ identifier: "main", permissions: ["core:default"] }),
    );
    await writeFile(
      join(distDir, "index.html"),
      '<html><script>const api = "https://app.standin.invalid/";</script></html>',
    );
    await expect(
      verifyRelease(cleanApp, cleanGraph, {
        capabilitiesDir: capsDir,
        frontendDistDir: distDir,
      }),
    ).resolves.toBeUndefined();

    await writeFile(
      join(distDir, "app.js"),
      'export const endpoint = "http://localhost:5173/api";',
    );
    await expect(
      verifyRelease(cleanApp, cleanGraph, {
        capabilitiesDir: capsDir,
        frontendDistDir: distDir,
      }),
    ).rejects.toThrow(/development address/i);
  });

  it("fails closed when a launched binary binds the requested driver port", async () => {
    const dir = await _makeWorkspace();
    const { silentScript, listeningScript } =
      await writeDriverProbeScripts(dir);

    await expect(
      probeNoDriverListener({
        executablePath: process.execPath,
        args: [silentScript],
        observationMs: 250,
      }),
    ).resolves.toBeUndefined();

    await expect(
      probeNoDriverListener({
        executablePath: process.execPath,
        args: [listeningScript],
        observationMs: 1200,
      }),
    ).rejects.toThrow(/driver/i);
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
    expect(getMacArchFromTarget("aarch64-apple-darwin")).toBe("arm64");
    expect(getMacArchFromTarget("x86_64-apple-darwin")).toBe("x86_64");

    expect(() => {
      assertLipoArchsMatchTarget({
        target: "aarch64-apple-darwin",
        lipoOutput: "arm64\n",
        executablePath: "/tmp/Avandar.app/Contents/MacOS/avandar-desktop",
      });
    }).not.toThrow();

    expect(() => {
      assertLipoArchsMatchTarget({
        target: "aarch64-apple-darwin",
        lipoOutput: "x86_64\n",
        executablePath: "/tmp/Avandar.app/Contents/MacOS/avandar-desktop",
      });
    }).toThrow(/arm64.*x86_64|mismatch/i);

    expect(() => {
      assertLipoArchsMatchTarget({
        target: "x86_64-apple-darwin",
        lipoOutput: "x86_64 arm64\n",
        executablePath: "/tmp/Avandar.app/Contents/MacOS/avandar-desktop",
      });
    }).toThrow(/x86_64/i);
  });

  it("parses driver:build CLI arguments with and without a pnpm -- separator", () => {
    expect(
      parseBuildDriverCliArgs(["--target", "x86_64-apple-darwin"]),
    ).toEqual({
      target: "x86_64-apple-darwin",
      flavor: "driver",
      forceRebuild: false,
    });
    expect(
      parseBuildDriverCliArgs([
        "--",
        "--target=aarch64-apple-darwin",
        "--flavor",
        "driver-crash",
        "--no-cache",
      ]),
    ).toEqual({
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

    const sampleLib = [
      "// Keep tauri::Builder::default() in comment ignored",
      "pub fn run() -> tauri::Result<()> {",
      "    tauri::Builder::default().run(tauri::generate_context!())",
      "}",
    ].join("\n");
    expect(
      patchLibRsForDriver({ libRsSource: sampleLib, flavor: "driver" }),
    ).toContain("tauri_plugin_wdio_webdriver::init()");
    expect(
      patchLibRsForDriver({ libRsSource: sampleLib, flavor: "driver-crash" }),
    ).toContain("std::process::exit(42)");
    expect(() => {
      patchLibRsForDriver({ libRsSource: "pub fn run() {}", flavor: "driver" });
    }).toThrow(/Failed to locate/i);
    expect(() => {
      patchLibRsForDriver({
        libRsSource:
          "fn a() { tauri::Builder::default(); tauri::Builder::default(); }",
        flavor: "driver",
      });
    }).toThrow(/found 2/i);

    const patchedCap = patchCapabilityForDriver(
      JSON.stringify({ identifier: "main", permissions: ["core:default"] }),
    );
    expect(JSON.parse(patchedCap).permissions).toEqual([
      "core:default",
      DRIVER_ACL_PERMISSION,
    ]);

    const dir = await _makeWorkspace();
    const hostDir = join(dir, "apps/desktop/src-tauri");
    const stageDir = join(dir, "apps/desktop/build/stage/src-tauri");
    const staged = patchTauriConfigForDriver({
      hostConfigJson: makeHostTauriConfigJson("../../../dist-desktop"),
      hostSrcTauriDir: hostDir,
      stagedSrcTauriDir: stageDir,
      flavor: "driver",
    });
    const parsed = JSON.parse(staged.configJson) as {
      identifier: string;
      build: {
        devUrl?: string;
        beforeBuildCommand: string;
        frontendDist: string;
      };
      bundle: { targets: string[]; icon: string[] };
    };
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
