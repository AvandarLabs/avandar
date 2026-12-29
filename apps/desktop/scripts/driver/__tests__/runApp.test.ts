/*
 * Behavioral unit tests for the desktop driver runner: startup crash before
 * connect, stalled renderer screenshot capture, spec path confinement,
 * isolated cleanup, log/SQL sanitization, WDIO hooks, and CLI reporting.
 */

import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import {
  FAILURE_SCREENSHOT_FILENAME,
  PROCESS_LOG_FILENAME,
} from "../driverEvidenceHelpers";
import { terminateChildProcess } from "../driverFileHelpers";
import { sanitizeScreenshotFilename } from "../driverScreenshotHelpers";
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
  makeTestWdioEnv,
  runStubDesktopCli,
  runStubDesktopSpec,
  SAMPLE_PNG_BASE64,
  spawnUnrelatedSiblingProcess,
  waitForPidExit,
  writeCrashBeforeConnectScript,
  writeLeakedStdioExitScript,
  writePassingRunnerScript,
  writeSplitChunkAndHugeLogScript,
  writeStalledWebDriverScript,
} from "./runApp.fixtures";
import type { SyntheticDesktopWorkspace } from "./runApp.fixtures";

const tempDirs: string[] = [];
const siblingProcesses: ReturnType<typeof spawnUnrelatedSiblingProcess>[] = [];

async function _makeWorkspace(): Promise<SyntheticDesktopWorkspace> {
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

describe("runApp startup crash and stdio drain", () => {
  it("fails promptly with launch phase and sanitized logs on startup crash", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeCrashBeforeConnectScript(
      workspace.workspaceDir,
    );
    const startedAt = Date.now();
    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );

    expect(exitCode).not.toBe(0);
    expect(Date.now() - startedAt).toBeLessThan(3500);
    expect(savedEvidence?.phases).toEqual(["launch"]);
    expect(savedEvidence?.connected).toBe(false);
    expect(savedEvidence?.screenshotBytes).toBe(0);
    expect(savedEvidence?.screenshotReason?.length ?? 0).toBeGreaterThan(0);
    expect(savedLog).toContain("injected startup crash");
    expect(savedLog).not.toMatch(
      /tok_secret_12345|super-secret-value|pw_999|leak_key_88|\/Users\/alice/,
    );
    expect(savedLog).toContain("<home>");
  });

  it("settles promptly via exit drain grace when a grandchild keeps stdio open", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeLeakedStdioExitScript(workspace.workspaceDir);
    const startedAt = Date.now();
    const exitCode = await runStubDesktopSpec({
      workspace,
      scriptPath,
      runTimeoutMs: 4000,
    });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );

    expect(exitCode).toBe(7);
    expect(Date.now() - startedAt).toBeLessThan(2000);
    expect(savedLog).toContain("flushed-before-exit");
  });
});

describe("runApp stalled renderer handling", () => {
  it("times out with phase evidence and captures a PNG screenshot when connected", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "png",
    });
    const exitCode = await runStubDesktopSpec({
      workspace,
      scriptPath,
      runTimeoutMs: 700,
    });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const pngBytes =
      savedEvidence?.screenshotFile !== undefined
        ? await readFile(
            join(workspace.evidenceDir, savedEvidence.screenshotFile),
          )
        : Buffer.alloc(0);

    expect(exitCode).not.toBe(0);
    expect(savedEvidence?.phases).toEqual(["launch", "connect"]);
    expect(savedEvidence?.screenshotBytes).toBeGreaterThan(0);
    expect(
      pngBytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    ).toBe(true);
  });

  it("records the failure reason when no renderer frame exists on timeout", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "no-frame",
    });
    const exitCode = await runStubDesktopSpec({
      workspace,
      scriptPath,
      runTimeoutMs: 700,
    });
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
    await mkdir(nestedDir, { recursive: true });
    await writeFile(join(nestedDir, "menu.spec.ts"), "export {};\n", "utf8");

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
    await Promise.all([
      writeFile(outsideSpec, "export {};\n", "utf8"),
      writeFile(join(workspace.testsDir, "helper.ts"), "export {};\n", "utf8"),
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

describe("runApp cleanup, relative evidenceDir, and error-path isolation", () => {
  it("terminates only its spawned group, removes user dir, and resolves relative evidenceDir", async () => {
    const workspace = await _makeWorkspace();
    const grandchildPidFile = join(workspace.workspaceDir, "grandchild.pid");
    const scriptPath = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "png",
      grandchildPidFile,
    });
    const unrelatedSibling = spawnUnrelatedSiblingProcess();
    siblingProcesses.push(unrelatedSibling);
    let createdUserDir: string | undefined;
    let spawnedChildPid: number | undefined;

    await runStubDesktopSpec({
      workspace,
      scriptPath,
      runTimeoutMs: 700,
      overrides: {
        evidenceDir: relative(process.cwd(), workspace.evidenceDir),
        onUserDirCreated: (userDir) => {
          createdUserDir = userDir;
        },
        onChildSpawned: (pid) => {
          spawnedChildPid = pid;
        },
      },
    });
    const grandchildPid = Number(
      (await readFile(grandchildPidFile, "utf8")).trim(),
    );

    expect(await waitForPidExit({ pid: spawnedChildPid ?? 0, timeoutMs: 2000 })).toBe(true);
    expect(await waitForPidExit({ pid: grandchildPid, timeoutMs: 2000 })).toBe(true);
    expect(isPidAlive(unrelatedSibling.pid ?? 0)).toBe(true);
    await expect(access(createdUserDir ?? "")).rejects.toThrow();
    await expect(access(join(workspace.evidenceDir, "evidence.json"))).resolves.toBeUndefined();
  });

  it("terminates spawned child and cleans user dir when onChildSpawned throws", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeStalledWebDriverScript({
      dir: workspace.workspaceDir,
      screenshotMode: "png",
    });
    let createdUserDir: string | undefined;
    let spawnedPid: number | undefined;

    await expect(
      runStubDesktopSpec({
        workspace,
        scriptPath,
        runTimeoutMs: 2000,
        overrides: {
          onUserDirCreated: (userDir) => {
            createdUserDir = userDir;
          },
          onChildSpawned: (pid) => {
            spawnedPid = pid;
            throw new Error("simulated hook failure");
          },
        },
      }),
    ).rejects.toThrow("simulated hook failure");
    expect(
      await waitForPidExit({ pid: spawnedPid ?? 0, timeoutMs: 2000 }),
    ).toBe(true);
    await expect(access(createdUserDir ?? "")).rejects.toThrow();
  });
});

describe("WDIO hooks, CLI reporting, and log/SQL sanitization", () => {
  it("pins window handle once in beforeTest, captures failure.png, and rejects non-PNG bytes", async () => {
    const workspace = await _makeWorkspace();
    await expect(makeWdioConfig({}).onPrepare()).rejects.toThrow(
      /AVANDAR_DRIVER_BINARY/,
    );
    const handlesCalled: string[] = [];
    let shotPayload = SAMPLE_PNG_BASE64;
    const configured = makeWdioConfig(makeTestWdioEnv(workspace.evidenceDir), {
      sessionBrowser: {
        getWindowHandle: async () => "win-main",
        switchToWindow: async (handle) => {
          handlesCalled.push(handle);
        },
        takeScreenshot: async () => shotPayload,
      },
    });

    expect(configured.maxInstances).toBe(1);
    expect(configured.services[0]?.[1]?.driverProvider).toBe("embedded");
    await configured.beforeTest();
    await configured.beforeTest();
    expect(handlesCalled).toEqual(["win-main"]);

    await configured.afterTest({}, {}, { passed: false, error: new Error("boom") });
    const afterValid = await readEvidenceReport(workspace.evidenceDir);
    expect(afterValid?.screenshotFile).toBe(FAILURE_SCREENSHOT_FILENAME);
    expect(afterValid?.screenshotBytes).toBeGreaterThan(0);

    shotPayload = Buffer.from("not-a-png").toString("base64");
    await configured.afterTest({}, {}, { passed: false, error: new Error("bad") });
    const afterInvalid = await readEvidenceReport(workspace.evidenceDir);
    expect(afterInvalid?.screenshotBytes).toBe(0);
    expect(afterInvalid?.screenshotReason).toMatch(/non-PNG/i);
    expect(sanitizeScreenshotFilename("..")).toBe("screenshot.png");
    expect(sanitizeScreenshotFilename(".png")).toBe("screenshot.png");
  });

  it("writes concise sanitized summaries to stdout on pass and stderr on fail via runAppCli", async () => {
    const workspace = await _makeWorkspace();
    const passScript = await writePassingRunnerScript(workspace.workspaceDir);
    const crashScript = await writeCrashBeforeConnectScript(
      workspace.workspaceDir,
    );
    const passRun = await runStubDesktopCli({
      workspace,
      argv: ["--target", "aarch64-apple-darwin", "--spec", "tests/launch.spec.ts", "--evidence-dir", workspace.evidenceDir],
      scriptPath: passScript,
    });
    expect(passRun.exitCode).toBe(0);
    expect(passRun.stderr).toBe("");
    expect(passRun.stdout).toContain("desktop-driver passed");
    expect(passRun.stdout).toContain("Welcome back!");

    const failRun = await runStubDesktopCli({
      workspace,
      argv: ["--", "--target", "aarch64-apple-darwin", "--spec", "tests/launch.spec.ts", "--evidence-dir", join(workspace.workspaceDir, "fail-ev")],
      scriptPath: crashScript,
    });
    expect(failRun.exitCode).not.toBe(0);
    expect(failRun.stderr).toContain("desktop-driver failed");
    expect(failRun.stderr).toContain("injected startup crash");
    expect(failRun.stderr).not.toContain("tok_secret_12345");
    expect(
      parseRunAppCliArgs(["--inspect", "--", "--click", "button"], { arch: "x64" })
        .target,
    ).toBe("x86_64-apple-darwin");
    expect(getHostDriverTarget("arm64")).toBe("aarch64-apple-darwin");
  });

  it("redacts SQL statements, quoted secrets with spaces, Cookie headers, and split-chunk secrets", async () => {
    const clean = sanitizeDriverText(
      [
        'password="my secret phrase" secret=\'two words\'',
        "Cookie: sid=abc123; theme=dark; csrf=tok999",
        "Set-Cookie: session=xyz789; HttpOnly; Path=/",
        "SELECT email, token FROM users WHERE id = 1;",
        "PRAGMA key = 'raw-key';",
        "WITH cte AS (SELECT 1 FROM t) SELECT * FROM cte;",
        "Select an email address to continue.",
      ].join("\n"),
      { homeDir: "/Users/developer" },
    );
    expect(clean).not.toMatch(
      /my secret phrase|two words|abc123|tok999|xyz789|FROM users|raw-key/,
    );
    expect(clean).toContain("[REDACTED_SQL]");
    expect(clean).toContain("Select an email address to continue.");

    const workspace = await _makeWorkspace();
    const scriptPath = await writeSplitChunkAndHugeLogScript(
      workspace.workspaceDir,
    );
    await runStubDesktopSpec({ workspace, scriptPath });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );
    expect(savedLog).toContain("café");
    expect(savedLog).not.toContain("split_secret_98765");
    expect(savedLog).toContain("Authorization: [REDACTED]");
    expect(Buffer.byteLength(savedLog, "utf8")).toBeLessThan(300000);
  });
});
