/*
 * Behavioral unit tests for the desktop driver runner: startup crash before
 * connect, stalled renderer screenshot capture, spec path confinement,
 * and isolated cleanup.
 */

import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PROCESS_LOG_FILENAME } from "../driverEvidenceHelpers";
import { terminateChildProcess } from "../driverFileHelpers";
import { readEvidenceReport, runApp, validateDriverSpecPath } from "../runApp";
import {
  createEscapingSpecSymlink,
  createSyntheticDesktopWorkspace,
  isPidAlive,
  runStubDesktopSpec,
  spawnUnrelatedSiblingProcess,
  waitForPidExit,
  writeCrashBeforeConnectScript,
  writeLeakedStdioExitScript,
  writeStalledWebDriverScript,
} from "./runApp.fixtures";
import type { BuildDriverOptions } from "../buildDriver";
import type { SyntheticDesktopWorkspace } from "./runApp.fixtures";

const tempDirs: string[] = [];
const siblingProcesses: Array<ReturnType<typeof spawnUnrelatedSiblingProcess>> =
  [];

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
  it.each([
    { before: 52, after: 52, code: 0, forwarded: true },
    { before: 52, after: 52, code: 42, forwarded: false },
    { before: 52, after: 53, code: 0, forwarded: false },
    { before: undefined, after: undefined, code: 0, forwarded: false },
  ])(
    "attributes a clean early app exit only to the same running copy ($before, $after, $code)",
    async ({ before, after, code, forwarded }) => {
      const workspace = await _makeWorkspace();
      const scriptPath = join(workspace.workspaceDir, "early-exit.mjs");
      await writeFile(
        scriptPath,
        `console.error("Tauri app exited before the embedded WebDriver server became ready (code=${code}, signal=null)."); process.exitCode = 1;`,
      );
      const observations = [before, after];
      const exitCode = await runStubDesktopSpec({
        workspace,
        scriptPath,
        overrides: {
          readIncumbent: async () => {
            return observations.shift();
          },
        },
      });
      const report = await readEvidenceReport(workspace.evidenceDir);
      expect(exitCode).toBe(1);
      expect(report?.error).toMatch(
        forwarded ? /already running/i : /exited before/i,
      );
    },
  );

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

describe("runApp local services", () => {
  const services = {
    supabaseApiUrl: "http://127.0.0.1:54321",
    oauthClientId: "22222222-2222-4222-8222-222222222222",
  };

  it("hands the same local services to the build and the spec", async () => {
    const workspace = await _makeWorkspace();
    const recordPath = join(workspace.workspaceDir, "runner-env.json");
    const scriptPath = join(workspace.workspaceDir, "record-env.cjs");
    await writeFile(
      scriptPath,
      `require("node:fs").writeFileSync(${JSON.stringify(recordPath)}, JSON.stringify(process.env));`,
    );
    const buildOptions: Array<Readonly<BuildDriverOptions> | undefined> = [];
    await runStubDesktopSpec({
      workspace,
      scriptPath,
      overrides: {
        services,
        buildDriver: async (_target, options) => {
          buildOptions.push(options);
          return join(workspace.workspaceDir, "Avandar");
        },
      },
    });
    const runnerEnv = JSON.parse(await readFile(recordPath, "utf8"));
    expect(buildOptions).toEqual([expect.objectContaining({ services })]);
    expect(runnerEnv.VITE_SUPABASE_API_URL).toBe(services.supabaseApiUrl);
    expect(runnerEnv.AVANDAR_DESKTOP_OAUTH_CLIENT_ID).toBe(
      services.oauthClientId,
    );
    expect(runnerEnv.VITE_APP_URL).toBe("http://127.0.0.1:1/");
  });

  it("rejects a service outside this computer before building", async () => {
    const workspace = await _makeWorkspace();
    let builds = 0;
    await expect(
      runStubDesktopSpec({
        workspace,
        scriptPath: join(workspace.workspaceDir, "never-run.cjs"),
        overrides: {
          services: { supabaseApiUrl: "https://project.supabase.co" },
          buildDriver: async () => {
            builds += 1;
            return join(workspace.workspaceDir, "Avandar");
          },
        },
      }),
    ).rejects.toThrow(/Driver service override supabaseApiUrl/);
    expect(builds).toBe(0);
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

    expect(
      await waitForPidExit({ pid: spawnedChildPid ?? 0, timeoutMs: 2000 }),
    ).toBe(true);
    expect(await waitForPidExit({ pid: grandchildPid, timeoutMs: 2000 })).toBe(
      true,
    );
    expect(isPidAlive(unrelatedSibling.pid ?? 0)).toBe(true);
    await expect(access(createdUserDir ?? "")).rejects.toThrow();
    await expect(
      access(join(workspace.evidenceDir, "evidence.json")),
    ).resolves.toBeUndefined();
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
