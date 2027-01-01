/*
 * Unit tests for architecture-keyed driver caching and staged host patching.
 * Uses synthetic fixtures only and never builds native code or launches the
 * real desktop app.
 */

import { access, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
  patchCapabilityForDriver,
  patchCargoManifestForDriver,
  patchLibRsForDriver,
  patchTauriConfigForDriver,
} from "../driverStageHelpers";
import { makeStandinProcessEnv } from "../makeStandinProcessEnv";
import {
  makeCacheInputs,
  makeHostTauriConfigJson,
  makeTempWorkspace,
  writeHostStageFixture,
} from "./releaseGuard.fixtures";
import {
  AMBIENT_ENV_WITH_DRIVER_KEYS,
  makeMutatedCacheInputVariants,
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

describe("buildDriver cacheKey, architecture guard, and staging", () => {
  it("keeps both staged driver identities separate from the installed config", async () => {
    const hostSrcTauriDir = fileURLToPath(
      new URL("../../../src-tauri/", import.meta.url),
    );
    const hostConfigJson = await readFile(
      join(hostSrcTauriDir, "tauri.conf.json"),
      "utf8",
    );
    const identifiers = [JSON.parse(hostConfigJson).identifier];
    for (const flavor of ["driver", "driver-crash"] as const) {
      const staged = patchTauriConfigForDriver({
        hostConfigJson,
        hostSrcTauriDir,
        stagedSrcTauriDir: join(await _makeWorkspace(), "src-tauri"),
        flavor,
      });
      identifiers.push(JSON.parse(staged.configJson).identifier);
    }
    expect(identifiers).toEqual([
      "com.avandarlabs.desktop",
      "com.avandarlabs.desktop.test",
      "com.avandarlabs.desktop.test.crash",
    ]);
  });

  it("gives every application configuration one link scheme", async () => {
    const hostSrcTauriDir = fileURLToPath(
      new URL("../../../src-tauri/", import.meta.url),
    );
    const [hostConfigJson, devConfigJson] = await Promise.all([
      readFile(join(hostSrcTauriDir, "tauri.conf.json"), "utf8"),
      readFile(join(hostSrcTauriDir, "tauri.dev.conf.json"), "utf8"),
    ]);
    const stagedConfigJsons = (["driver", "driver-crash"] as const).map(
      (flavor) => {
        return patchTauriConfigForDriver({
          hostConfigJson,
          hostSrcTauriDir,
          stagedSrcTauriDir: join(tmpdir(), "avandar-staged/src-tauri"),
          flavor,
        }).configJson;
      },
    );
    const schemes = [hostConfigJson, devConfigJson, ...stagedConfigJsons].map(
      (configJson) => {
        return JSON.parse(configJson).plugins?.["deep-link"]?.desktop?.schemes;
      },
    );
    expect(schemes).toEqual([
      ["avandar"],
      ["avandar-dev"],
      ["avandar-test"],
      ["avandar-test"],
    ]);
  });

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
    const checkArch = ({
      target,
      lipoOutput,
    }: {
      target: string;
      lipoOutput: string;
    }) => {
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
    expect(
      checkArch({ target: "aarch64-apple-darwin", lipoOutput: "arm64\n" }),
    ).not.toThrow();
    expect(
      checkArch({ target: "aarch64-apple-darwin", lipoOutput: "x86_64\n" }),
    ).toThrow(/mismatch/i);
    expect(
      checkArch({
        target: "x86_64-apple-darwin",
        lipoOutput: "x86_64 arm64\n",
      }),
    ).toThrow(/x86_64/i);
  });

  it("accepts valid macOS driver:build CLI flags and rejects missing or unsupported targets", () => {
    expect(
      parseBuildDriverCliArgs(["--target", "x86_64-apple-darwin"]),
    ).toEqual({
      target: "x86_64-apple-darwin",
      flavor: "driver",
      forceRebuild: false,
    });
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
  });

  it("accepts the same service flags in driver:build", () => {
    const target = "--target=aarch64-apple-darwin";
    expect(
      parseBuildDriverCliArgs([
        target,
        "--supabase-api-url",
        "http://127.0.0.1:54321",
        "--supabase-anon-key=public-key",
        "--app-url=http://localhost:5173",
        "--oauth-client-id=22222222-2222-4222-8222-222222222222",
      ]).services,
    ).toEqual({
      supabaseApiUrl: "http://127.0.0.1:54321",
      supabaseAnonKey: "public-key",
      appUrl: "http://localhost:5173",
      oauthClientId: "22222222-2222-4222-8222-222222222222",
    });
    expect(() => {
      parseBuildDriverCliArgs([
        target,
        "--supabase-api-url=https://project.supabase.co",
      ]);
    }).toThrow(/Driver service override supabaseApiUrl/);
    expect(() => {
      parseBuildDriverCliArgs([target, "--app-url"]);
    }).toThrow("Missing value for --app-url");
  });

  it("strips ambient Vite and Tauri env vars from stand-in process env", () => {
    const sanitized = makeStandinProcessEnv(
      { VITE_APP_URL: "http://127.0.0.1:1/" },
      AMBIENT_ENV_WITH_DRIVER_KEYS,
    );
    expect(sanitized).toEqual({
      PATH: "/usr/bin",
      VITE_APP_URL: "http://127.0.0.1:1/",
    });
  });

  it("adds the driver crate to staged Cargo.toml and rejects manifests that already contain it", () => {
    const patchedToml = patchCargoManifestForDriver(
      '[package]\nname = "avandar-desktop"\n\n[dependencies]\ntauri = "=2.11.5"\n',
    );
    expect(patchedToml).toContain(
      `${DRIVER_CRATE_NAME} = "${DRIVER_CRATE_VERSION}"`,
    );
    expect(() => {
      patchCargoManifestForDriver(patchedToml);
    }).toThrow(/must not already contain/i);
  });

  it("gives the normal driver the real session part with its own store", async () => {
    const libRsSource = await readFile(
      fileURLToPath(new URL("../../../src-tauri/src/lib.rs", import.meta.url)),
      "utf8",
    );
    const staged = patchLibRsForDriver({ libRsSource, flavor: "driver" });
    expect(staged).toContain("profile_driver::launcher(app)");
    expect(staged).toContain("profile_driver::observer()");
    expect(staged).not.toContain("Arc::new(session::launcher(");
    expect(staged).toContain("session::launcher_with_store(");
    // The driver opens no browser. A spec reads the address from this file.
    expect(staged).toContain('"opened-address"');
    ["profile_driver", "file_session_store"].forEach((moduleName) => {
      expect(staged).toContain(`mod ${moduleName} {`);
      expect(libRsSource).not.toContain(moduleName);
    });
    // The seed user signs in on the web page, so the app never gets a password.
    expect(staged).not.toMatch(/password/i);
    expect(() => {
      return patchLibRsForDriver({
        libRsSource: libRsSource.replace(
          "session::launcher(app.handle())",
          "unknown",
        ),
        flavor: "driver",
      });
    }).toThrow(/launcher/i);
  });

  it("registers exactly one single-instance plugin before either driver flavor", async () => {
    const sampleLib = await readFile(
      fileURLToPath(new URL("../../../src-tauri/src/lib.rs", import.meta.url)),
      "utf8",
    );
    (["driver", "driver-crash"] as const).forEach((flavor) => {
      const patched = patchLibRsForDriver({ libRsSource: sampleLib, flavor });
      expect(patched.match(/tauri_plugin_single_instance::init/g)).toHaveLength(
        1,
      );
      expect(
        patched.indexOf("tauri_plugin_single_instance::init"),
      ).toBeLessThan(patched.indexOf("tauri_plugin_wdio_webdriver::init"));
      expect(patched.includes("process::exit(42)")).toBe(
        flavor === "driver-crash",
      );
    });
    expect(sampleLib).not.toContain("tauri_plugin_wdio_webdriver");
    expect(() => {
      patchLibRsForDriver({ libRsSource: "pub fn run() {}", flavor: "driver" });
    }).toThrow(/Failed to locate/i);
    expect(() => {
      patchLibRsForDriver({
        libRsSource: `${sampleLib}\n${sampleLib}`,
        flavor: "driver",
      });
    }).toThrow(/found 2/i);
    expect(() => {
      patchLibRsForDriver({
        libRsSource: sampleLib.replace(
          "tauri_plugin_single_instance::init",
          "missing::init",
        ),
        flavor: "driver",
      });
    }).toThrow(/single.instance/i);
  });

  it("appends the driver ACL permission to staged capabilities and rejects duplicates", () => {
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
  });

  it("rewrites staged Tauri config paths and copies host sources without target or gen dirs", async () => {
    const dir = await _makeWorkspace();
    const hostDir = join(dir, "apps/desktop/src-tauri");
    const stageDir = join(dir, "apps/desktop/build/stage/src-tauri");
    const patchCfg = ({
      frontendDist,
      beforeCmd,
    }: {
      frontendDist: string;
      beforeCmd?: unknown;
    }) => {
      return patchTauriConfigForDriver({
        hostConfigJson: makeHostTauriConfigJson(frontendDist, beforeCmd),
        hostSrcTauriDir: hostDir,
        stagedSrcTauriDir: stageDir,
        flavor: "driver",
      });
    };
    const staged = patchCfg({ frontendDist: "../../../dist-desktop" });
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
    expect(parsed.bundle).toMatchObject({
      targets: ["app"],
      icon: ["icons/icon.icns"],
    });
    const obj = patchCfg({
      frontendDist: "../../../dist",
      beforeCmd: {
        script: "pnpm build",
        cwd: "../..",
      },
    });
    expect(obj.beforeBuildCommand).toBe("pnpm build");
    expect(obj.beforeBuildCwd).toBe(resolve(hostDir, "../.."));
    const nil = patchCfg({
      frontendDist: "../../../dist",
      beforeCmd: { script: "pnpm build", cwd: null },
    });
    expect(nil.beforeBuildCwd).toBe(resolve(dir, "apps/desktop"));

    await writeHostStageFixture(hostDir);
    const stageCopy = { hostSrcTauriDir: hostDir, stageSrcTauriDir: stageDir };
    await copyHostTreeForStage(stageCopy);
    await expect(
      access(join(stageDir, "icons/icon.icns")),
    ).resolves.toBeUndefined();
    await expect(access(join(stageDir, "target"))).rejects.toThrow();
    await expect(access(join(stageDir, "gen"))).rejects.toThrow();
  });
});
