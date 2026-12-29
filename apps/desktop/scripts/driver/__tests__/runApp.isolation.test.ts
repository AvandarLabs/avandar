/*
 * Behavioral tests verifying macOS user-home and WebKit storage isolation
 * across WebdriverIO driver sessions, release listener probes, and staged
 * window configuration.
 */

import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import {
  makeIsolatedUserHomeEnv,
  provisionIsolatedUserHome,
} from "../driverIsolationHelpers";
import { createIsolatedRunDirs } from "../driverLifecycleHelpers";
import { patchTauriConfigForDriver } from "../driverStageHelpers";
import { probeNoDriverListener } from "../releaseGuard";
import { makeTestWdioEnv } from "./runApp.fixtures";

type ProbeEnvSnapshot = {
  home: string;
  cfHome?: string;
  tmp?: string;
  hasWebKitDir: boolean;
  hasCachesDir: boolean;
  hasAppSupportDir: boolean;
  hasPrefsDir: boolean;
  hasTmpDir: boolean;
};

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];

async function _makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("macOS user home and WebKit storage isolation", () => {
  it("sets HOME, CFFIXED_USER_HOME, TAURI_DATA_DIR, and TMPDIR in WDIO service env", () => {
    const testEnv = makeTestWdioEnv("/tmp/run/evidence");
    const configured = makeWdioConfig(testEnv);
    const serviceEnv = configured.services[0]?.[1]?.env;
    const expectedUserDir = "/tmp/run/user";

    expect(serviceEnv?.HOME).toBe(expectedUserDir);
    expect(serviceEnv?.CFFIXED_USER_HOME).toBe(expectedUserDir);
    expect(serviceEnv?.TAURI_DATA_DIR).toBe(expectedUserDir);
    expect(serviceEnv?.TMPDIR).toBe(join(expectedUserDir, "tmp"));
    expect(serviceEnv?.XDG_DATA_HOME).toBe(join(expectedUserDir, "data"));
    expect(serviceEnv?.XDG_CONFIG_HOME).toBe(join(expectedUserDir, "config"));
    expect(serviceEnv?.XDG_CACHE_HOME).toBe(join(expectedUserDir, "cache"));
    expect(makeIsolatedUserHomeEnv({ userDir: "" })).toEqual({});
  });

  it("spawns release listener probes with CFFIXED_USER_HOME and pre-created macOS Library subdirs", async () => {
    const workspaceDir = await _makeTempDir("avandar-probe-isolation-");
    const snapshotPath = join(workspaceDir, "probe-env.json");
    const probeScriptPath = join(workspaceDir, "capture-env-probe.mjs");
    const scriptSource = [
      'import { existsSync, writeFileSync } from "node:fs";',
      'import { join } from "node:path";',
      'const home = process.env.HOME ?? "";',
      `writeFileSync(${JSON.stringify(snapshotPath)}, JSON.stringify({`,
      "  home,",
      "  cfHome: process.env.CFFIXED_USER_HOME,",
      "  tmp: process.env.TMPDIR,",
      '  hasWebKitDir: existsSync(join(home, "Library/WebKit")),',
      '  hasCachesDir: existsSync(join(home, "Library/Caches")),',
      '  hasAppSupportDir: existsSync(join(home, "Library/Application Support")),',
      '  hasPrefsDir: existsSync(join(home, "Library/Preferences")),',
      '  hasTmpDir: existsSync(join(home, "tmp")),',
      '}), "utf8");',
      "setInterval(() => {}, 1000);",
    ].join("\n");
    await writeFile(probeScriptPath, `${scriptSource}\n`, "utf8");

    await probeNoDriverListener({
      executablePath: process.execPath,
      args: [probeScriptPath],
      observationMs: 400,
    });

    const snapshot = JSON.parse(
      await readFile(snapshotPath, "utf8"),
    ) as ProbeEnvSnapshot;

    expect(snapshot.home.length).toBeGreaterThan(0);
    expect(snapshot.cfHome).toBe(snapshot.home);
    expect(snapshot.tmp).toBe(join(snapshot.home, "tmp"));
    expect(snapshot.hasWebKitDir).toBe(true);
    expect(snapshot.hasCachesDir).toBe(true);
    expect(snapshot.hasAppSupportDir).toBe(true);
    expect(snapshot.hasPrefsDir).toBe(true);
    expect(snapshot.hasTmpDir).toBe(true);
  });

  it("redirects macOS Foundation home and Library directories into the isolated user dir", async () => {
    if (process.platform !== "darwin") {
      return;
    }
    const runDirs = await createIsolatedRunDirs();
    tempDirs.push(runDirs.isolatedRootDir);
    const userDir = runDirs.userDataDir;
    await provisionIsolatedUserHome(userDir);
    const realUserDir = await realpath(userDir);
    const jxaScript = [
      'ObjC.import("Foundation");',
      "[$.NSHomeDirectory().js, $.NSSearchPathForDirectoriesInDomains($.NSLibraryDirectory, $.NSUserDomainMask, true).firstObject.js].join('|')",
    ].join(" ");

    const { stdout } = await execFileAsync(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "-e", jxaScript],
      {
        env: {
          ...process.env,
          ...makeIsolatedUserHomeEnv({ userDir }),
        },
      },
    );
    const [nsHome = "", nsLibrary = ""] = stdout.trim().split("|");

    expect(await realpath(nsHome)).toBe(realUserDir);
    expect(await realpath(nsLibrary)).toBe(join(realUserDir, "Library"));
  });

  it("keeps staged driver window configs free of incognito overrides so in-run restarts persist", () => {
    const hostConfigJson = JSON.stringify({
      version: "../package.json",
      identifier: "com.avandarlabs.desktop",
      build: {
        beforeBuildCommand: "pnpm --dir ../.. build",
        devUrl: "http://127.0.0.1:5173",
        frontendDist: "../../../dist",
      },
      app: {
        security: { capabilities: ["main"] },
        windows: [
          { label: "main", title: "Avandar", width: 1280, height: 800 },
        ],
      },
      bundle: { active: true, targets: ["dmg"] },
    });

    const staged = patchTauriConfigForDriver({
      hostConfigJson,
      hostSrcTauriDir: "/repo/apps/desktop/src-tauri",
      stagedSrcTauriDir:
        "/repo/apps/desktop/build/driver-stage/driver/arm64/src-tauri",
      flavor: "driver",
    });
    const parsed = JSON.parse(staged.configJson) as {
      app?: { windows?: Array<Record<string, unknown>> };
    };

    expect(parsed.app?.windows).toHaveLength(1);
    expect(parsed.app?.windows?.[0]?.incognito).toBeUndefined();
  });
});
