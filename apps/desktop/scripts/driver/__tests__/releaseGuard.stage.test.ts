/*
 * Unit tests for the staged release copy that the release guard builds from.
 * Uses synthetic fixtures only.
 */

import { access, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { hashDirectoryTree } from "../driverFileHelpers";
import { preparePristineReleaseStage } from "../releaseGuard";
import {
  makeHostTauriConfigJson,
  makeTempWorkspace,
  writeHostStageFixture,
} from "./releaseGuard.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-release-stage-test-");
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

describe("preparePristineReleaseStage", () => {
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
