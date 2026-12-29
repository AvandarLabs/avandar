/*
 * Behavioral unit tests for the desktop driver runner: startup crash before
 * connect, stalled renderer screenshot capture, spec path confinement,
 * isolated cleanup, log sanitization, WDIO configuration, and CLI parsing.
 */

import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import {
  DRIVER_RUN_ENV,
  PROCESS_LOG_FILENAME,
} from "../driverEvidenceHelpers";
import { terminateChildProcess } from "../driverFileHelpers";
import {
  getHostDriverTarget,
  parseRunAppCliArgs,
  readEvidenceReport,
  runApp,
  sanitizeDriverText,
  validateDriverSpecPath,
} from "../runApp";
import {
  createEscapingSpecSymlink,
  createSyntheticDesktopWorkspace,
  isPidAlive,
  spawnUnrelatedSiblingProcess,
  waitForPidExit,
  writeCrashBeforeConnectScript,
  writePassingRunnerScript,
  writeStalledWebDriverScript,
} from "./runApp.fixtures";

const tempDirs: string[] = [];
const siblingProcesses: ReturnType<typeof spawnUnrelatedSiblingProcess>[] = [];

async function _makeWorkspace(): Promise<
  Awaited<ReturnType<typeof createSyntheticDesktopWorkspace>>
> {
  const workspace = await createSyntheticDesktopWorkspace();
  tempDirs.push(workspace.workspaceDir);
  return workspace;
}

afterEach(async () => {
  const procs = siblingProcesses.splice(0, siblingProcesses.length);
  await Promise.all(
    procs.map(async (proc) => {
      await terminateChildProcess(proc);
    }),
  );
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("runApp startup crash before connect", () => {
  it("fails promptly with launch phase and sanitized logs on startup crash", async () => {
    const workspace = await _makeWorkspace();
    const crashScript = await writeCrashBeforeConnectScript(
      workspace.workspaceDir,
    );
    const startedAt = Date.now();
    const exitCode = await runApp(
      "aarch64-apple-darwin",
      "tests/launch.spec.ts",
      {
        repoRoot: workspace.workspaceDir,
        evidenceDir: workspace.evidenceDir,
        runTimeoutMs: 5000,
        buildDriver: async () => join(workspace.workspaceDir, "Avandar"),
        runnerCommand: process.execPath,
        runnerArgs: [crashScript],
      },
    );
    const elapsedMs = Date.now() - startedAt;
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );

    expect(exitCode).not.toBe(0);
    expect(elapsedMs).toBeLessThan(3500);
    expect(savedEvidence?.phases).toContain("launch");
    expect(savedEvidence?.phases).not.toContain("connect");
    expect(savedEvidence?.connected).toBe(false);
    expect(savedEvidence?.screenshotBytes).toBe(0);
    expect(savedEvidence?.screenshotReason?.length ?? 0).toBeGreaterThan(0);
    expect(savedLog).toContain("injected startup crash");
    expect(savedLog).not.toContain("tok_secret_12345");
    expect(savedLog).not.toContain("super-secret-value");
    expect(savedLog).not.toContain("pw_999");
    expect(savedLog).not.toContain("leak_key_88");
    expect(savedLog).not.toContain("/Users/alice");
    expect(savedLog).toContain("<home>");
  });
});

describe("runApp stalled renderer handling", () => {
  it("times out with phase evidence and captures a PNG screenshot when connected", async () => {
    const workspace = await _makeWorkspace();
    const stalledScript = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "png",
    });
    const exitCode = await runApp(
      "aarch64-apple-darwin",
      "tests/launch.spec.ts",
      {
        repoRoot: workspace.workspaceDir,
        evidenceDir: workspace.evidenceDir,
        runTimeoutMs: 700,
        buildDriver: async () => join(workspace.workspaceDir, "Avandar"),
        runnerCommand: process.execPath,
        runnerArgs: [stalledScript],
      },
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const screenshotBytes =
      savedEvidence?.screenshotFile !== undefined
        ? await readFile(
            join(workspace.evidenceDir, savedEvidence.screenshotFile),
          )
        : Buffer.alloc(0);

    expect(exitCode).not.toBe(0);
    expect(savedEvidence?.phases).toContain("launch");
    expect(savedEvidence?.phases).toContain("connect");
    expect(savedEvidence?.screenshotBytes).toBeGreaterThan(0);
    expect(screenshotBytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  });

  it("records the failure reason when no renderer frame exists on timeout", async () => {
    const workspace = await _makeWorkspace();
    const noFrameScript = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "no-frame",
    });
    const exitCode = await runApp(
      "aarch64-apple-darwin",
      "tests/launch.spec.ts",
      {
        repoRoot: workspace.workspaceDir,
        evidenceDir: workspace.evidenceDir,
        runTimeoutMs: 700,
        buildDriver: async () => join(workspace.workspaceDir, "Avandar"),
        runnerCommand: process.execPath,
        runnerArgs: [noFrameScript],
      },
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).not.toBe(0);
    expect(savedEvidence?.phases).toContain("connect");
    expect(savedEvidence?.screenshotBytes).toBe(0);
    expect(savedEvidence?.screenshotReason).toMatch(/frame|window|screenshot/i);
  });
});

describe("validateDriverSpecPath confinement", () => {
  it("accepts any existing .spec.ts file inside apps/desktop/tests", async () => {
    const workspace = await _makeWorkspace();
    const nestedDir = join(workspace.testsDir, "nested");
    const customSpec = join(nestedDir, "menu.spec.ts");
    await mkdir(nestedDir, { recursive: true });
    await writeFile(customSpec, "export {};\n", "utf8");

    const validated = await validateDriverSpecPath({
      spec: "tests/nested/menu.spec.ts",
      desktopDir: workspace.desktopDir,
    });
    expect(validated.relativeSpecPath).toBe("tests/nested/menu.spec.ts");
    expect(validated.absoluteSpecPath).toContain("nested/menu.spec.ts");
  });

  it("rejects traversal, outside paths, non-spec files, missing files, and escaping symlinks", async () => {
    const workspace = await _makeWorkspace();
    const outsideSpec = join(workspace.workspaceDir, "outside.spec.ts");
    const helperFile = join(workspace.testsDir, "helper.ts");
    await Promise.all([
      writeFile(outsideSpec, "export {};\n", "utf8"),
      writeFile(helperFile, "export {};\n", "utf8"),
    ]);
    await createEscapingSpecSymlink({
      workspaceDir: workspace.workspaceDir,
      testsDir: workspace.testsDir,
    });
    let buildInvocations = 0;
    const badSpecs = [
      "../outside.spec.ts",
      "tests/../outside.spec.ts",
      outsideSpec,
      "tests/helper.ts",
      "tests/missing.spec.ts",
      "tests/linked.spec.ts",
    ];
    await Promise.all(
      badSpecs.map(async (badSpec) => {
        await expect(
          runApp("aarch64-apple-darwin", badSpec, {
            repoRoot: workspace.workspaceDir,
            evidenceDir: workspace.evidenceDir,
            buildDriver: async () => {
              buildInvocations += 1;
              return join(workspace.workspaceDir, "Avandar");
            },
          }),
        ).rejects.toThrow();
      }),
    );
    expect(buildInvocations).toBe(0);
  });
});

describe("runApp cleanup and process isolation", () => {
  it("terminates only its spawned process group, removes isolated user dir, and keeps evidence", async () => {
    const workspace = await _makeWorkspace();
    const grandchildPidFile = join(workspace.workspaceDir, "grandchild.pid");
    const stalledScript = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "png",
      grandchildPidFile,
    });
    const unrelatedSibling = spawnUnrelatedSiblingProcess();
    siblingProcesses.push(unrelatedSibling);
    let createdUserDir: string | undefined;
    let spawnedChildPid: number | undefined;

    await runApp("aarch64-apple-darwin", "tests/launch.spec.ts", {
      repoRoot: workspace.workspaceDir,
      evidenceDir: workspace.evidenceDir,
      runTimeoutMs: 700,
      buildDriver: async () => join(workspace.workspaceDir, "Avandar"),
      runnerCommand: process.execPath,
      runnerArgs: [stalledScript],
      onUserDirCreated: (userDir) => {
        createdUserDir = userDir;
      },
      onChildSpawned: (pid) => {
        spawnedChildPid = pid;
      },
    });
    const grandchildPid = Number(
      (await readFile(grandchildPidFile, "utf8")).trim(),
    );

    expect(spawnedChildPid).toBeGreaterThan(0);
    expect(
      await waitForPidExit({ pid: spawnedChildPid ?? 0, timeoutMs: 2000 }),
    ).toBe(true);
    expect(
      await waitForPidExit({ pid: grandchildPid, timeoutMs: 2000 }),
    ).toBe(true);
    expect(isPidAlive(unrelatedSibling.pid ?? 0)).toBe(true);
    expect(createdUserDir).toMatch(/avandar-driver-run-/);
    await expect(access(createdUserDir ?? "")).rejects.toThrow();
    await expect(
      access(join(workspace.evidenceDir, "evidence.json")),
    ).resolves.toBeUndefined();
  });
});

describe("WDIO config, CLI parsing, and log sanitization", () => {
  it("configures embedded tauri-service with per-run env and fails closed when env is missing", async () => {
    const emptyConfig = makeWdioConfig({});
    await expect(emptyConfig.onPrepare()).rejects.toThrow(
      /AVANDAR_DRIVER_BINARY/,
    );

    const configured = makeWdioConfig({
      [DRIVER_RUN_ENV.binaryPath]: "/tmp/app/Avandar",
      [DRIVER_RUN_ENV.port]: "45123",
      [DRIVER_RUN_ENV.specPath]: "/tmp/tests/launch.spec.ts",
      [DRIVER_RUN_ENV.userDir]: "/tmp/run/user",
      [DRIVER_RUN_ENV.wdioLogDir]: "/tmp/run/wdio-logs",
      [DRIVER_RUN_ENV.evidenceDir]: "/tmp/run/evidence",
      [DRIVER_RUN_ENV.startTimeoutMs]: "12000",
      [DRIVER_RUN_ENV.waitforTimeoutMs]: "8000",
    });

    expect(configured.maxInstances).toBe(1);
    expect(configured.maxInstancesPerCapability).toBe(1);
    expect(configured.framework).toBe("mocha");
    expect(configured.reporters).toEqual(["spec"]);
    expect(configured.specs).toEqual(["/tmp/tests/launch.spec.ts"]);
    expect(configured.outputDir).toBe("/tmp/run/wdio-logs");
    expect(configured.capabilities[0]?.browserName).toBe("tauri");
    expect(configured.capabilities[0]?.["tauri:options"]?.application).toBe(
      "/tmp/app/Avandar",
    );
    expect(configured.services[0]?.[0]).toBe("@wdio/tauri-service");
    expect(configured.services[0]?.[1]?.driverProvider).toBe("embedded");
    expect(configured.services[0]?.[1]?.embeddedPort).toBe(45123);
  });

  it("parses driver:run and driver:inspect CLI args with or without pnpm separator", () => {
    const runArgs = parseRunAppCliArgs([
      "--",
      "--target",
      "x86_64-apple-darwin",
      "--spec",
      "tests/launch.spec.ts",
      "--flavor",
      "driver-crash",
      "--evidence-dir",
      "/tmp/ev",
    ]);
    expect(runArgs.target).toBe("x86_64-apple-darwin");
    expect(runArgs.spec).toBe("tests/launch.spec.ts");
    expect(runArgs.flavor).toBe("driver-crash");
    expect(runArgs.evidenceDir).toBe("/tmp/ev");

    const inspectArm = parseRunAppCliArgs(["--inspect"], { arch: "arm64" });
    expect(inspectArm.mode).toBe("inspect");
    expect(inspectArm.target).toBe("aarch64-apple-darwin");
    expect(inspectArm.spec).toBe("tests/inspect.spec.ts");

    const inspectIntel = parseRunAppCliArgs(
      ["--inspect", "--", "--click", "button", "--type-text", "hello"],
      { arch: "x64" },
    );
    expect(inspectIntel.target).toBe("x86_64-apple-darwin");
    expect(inspectIntel.inspect.clickSelector).toBe("button");
    expect(inspectIntel.inspect.typeText).toBe("hello");
    expect(getHostDriverTarget("x64")).toBe("x86_64-apple-darwin");
  });

  it("redacts Bearer headers, JWTs, URL credentials, query secrets, and home paths", () => {
    const raw = [
      "Authorization: Bearer abc.def.ghi",
      "jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.signature_part",
      "https://admin:s3cr3t@example.invalid/cb?access_token=tok99&ok=1",
      "path=/Users/developer/work/app",
    ].join(" ");
    const clean = sanitizeDriverText(raw, { homeDir: "/Users/developer" });

    expect(clean).not.toContain("abc.def.ghi");
    expect(clean).not.toContain("signature_part");
    expect(clean).not.toContain("s3cr3t");
    expect(clean).not.toContain("tok99");
    expect(clean).not.toContain("/Users/developer");
    expect(clean).toContain("<home>/work/app");
    expect(clean).toContain("ok=1");
  });

  it("returns zero and preserves passed phase evidence and screenshot on a clean run", async () => {
    const workspace = await _makeWorkspace();
    const passScript = await writePassingRunnerScript(workspace.workspaceDir);
    let createdUserDir: string | undefined;

    const exitCode = await runApp(
      "aarch64-apple-darwin",
      "tests/launch.spec.ts",
      {
        repoRoot: workspace.workspaceDir,
        evidenceDir: workspace.evidenceDir,
        runTimeoutMs: 5000,
        buildDriver: async () => join(workspace.workspaceDir, "Avandar"),
        runnerCommand: process.execPath,
        runnerArgs: [passScript],
        onUserDirCreated: (userDir) => {
          createdUserDir = userDir;
        },
      },
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(0);
    expect(savedEvidence?.status).toBe("passed");
    expect(savedEvidence?.phases).toEqual([
      "launch",
      "connect",
      "ready",
      "interact",
      "complete",
    ]);
    expect(savedEvidence?.screenshotBytes).toBeGreaterThan(0);
    expect(savedEvidence?.error).toBeUndefined();
    await expect(access(createdUserDir ?? "")).rejects.toThrow();
  });
});
