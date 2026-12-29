/*
 * Behavioral unit tests for the driver session pass gate: zero-exit stubs
 * without a connected session or passing test must fail, built-in specs must
 * complete all lifecycle phases with a screenshot, and custom specs pass once
 * connected with at least one passing test.
 */

import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import { readEvidenceReport, runApp } from "../runApp";
import {
  createSyntheticDesktopWorkspace,
  makeTestWdioEnv,
  runStubDesktopSpec,
  SAMPLE_PNG_BASE64,
  writeCrashBeforeConnectScript,
  writeZeroExitEvidenceScript,
} from "./runApp.fixtures";
import type { SyntheticDesktopWorkspace } from "./runApp.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<SyntheticDesktopWorkspace> {
  const workspace = await createSyntheticDesktopWorkspace(
    "avandar-session-gate-",
  );
  tempDirs.push(workspace.workspaceDir);
  return workspace;
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("driver session pass gate", () => {
  it("fails with exit code 1 when a zero-exit runner never opens a WebDriver session", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeZeroExitEvidenceScript({
      dir: workspace.workspaceDir,
      name: "empty-zero-exit",
    });

    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(1);
    expect(savedEvidence?.status).toBe("failed");
    expect(savedEvidence?.exitCode).toBe(1);
    expect(savedEvidence?.finalPhase).toBe("launch");
    expect(savedEvidence?.error).toMatch(/WebDriver session/i);
  });

  it("fails with exit code 1 when a zero-exit runner connects but executes zero passing tests", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeZeroExitEvidenceScript({
      dir: workspace.workspaceDir,
      name: "connect-only-zero-exit",
      patch: {
        connected: true,
        phases: ["launch", "connect"],
        finalPhase: "connect",
        passedTests: 0,
        failedTests: 0,
      },
    });

    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(1);
    expect(savedEvidence?.status).toBe("failed");
    expect(savedEvidence?.exitCode).toBe(1);
    expect(savedEvidence?.finalPhase).toBe("connect");
    expect(savedEvidence?.error).toMatch(/passing test/i);
  });

  it("fails and preserves recorded error when a zero-exit runner records failure status", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeZeroExitEvidenceScript({
      dir: workspace.workspaceDir,
      name: "recorded-fail-zero-exit",
      patch: {
        connected: true,
        phases: ["launch", "connect"],
        finalPhase: "connect",
        status: "failed",
        passedTests: 0,
        failedTests: 1,
        error: "assertion failed in hook",
      },
    });

    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(1);
    expect(savedEvidence?.status).toBe("failed");
    expect(savedEvidence?.exitCode).toBe(1);
    expect(savedEvidence?.error).toContain("assertion failed in hook");
  });

  it("fails built-in launch spec when complete phase or screenshot bytes are missing", async () => {
    const missingPhaseWorkspace = await _makeWorkspace();
    const missingPhaseScript = await writeZeroExitEvidenceScript({
      dir: missingPhaseWorkspace.workspaceDir,
      name: "launch-missing-complete",
      patch: {
        connected: true,
        phases: ["launch", "connect", "ready", "interact"],
        finalPhase: "interact",
        passedTests: 1,
        failedTests: 0,
        screenshotFile: "launch.png",
        screenshotBytes: 68,
      },
    });

    const missingPhaseExit = await runStubDesktopSpec({
      workspace: missingPhaseWorkspace,
      scriptPath: missingPhaseScript,
    });
    const missingPhaseEvidence = await readEvidenceReport(
      missingPhaseWorkspace.evidenceDir,
    );
    expect(missingPhaseExit).toBe(1);
    expect(missingPhaseEvidence?.status).toBe("failed");
    expect(missingPhaseEvidence?.finalPhase).toBe("interact");

    const missingShotWorkspace = await _makeWorkspace();
    const missingShotScript = await writeZeroExitEvidenceScript({
      dir: missingShotWorkspace.workspaceDir,
      name: "launch-missing-screenshot",
      patch: {
        connected: true,
        phases: ["launch", "connect", "ready", "interact", "complete"],
        finalPhase: "complete",
        passedTests: 1,
        failedTests: 0,
        screenshotBytes: 0,
      },
    });

    const missingShotExit = await runStubDesktopSpec({
      workspace: missingShotWorkspace,
      scriptPath: missingShotScript,
    });
    const missingShotEvidence = await readEvidenceReport(
      missingShotWorkspace.evidenceDir,
    );
    expect(missingShotExit).toBe(1);
    expect(missingShotEvidence?.status).toBe("failed");
  });

  it("passes a custom spec when connected with a passing test and no launch-only phases", async () => {
    const workspace = await _makeWorkspace();
    await writeFile(
      join(workspace.testsDir, "custom.spec.ts"),
      "export {};\n",
      "utf8",
    );
    const scriptPath = await writeZeroExitEvidenceScript({
      dir: workspace.workspaceDir,
      name: "custom-pass",
      patch: {
        connected: true,
        phases: ["launch", "connect"],
        finalPhase: "connect",
        passedTests: 1,
        failedTests: 0,
        screenshotBytes: 0,
      },
    });

    const exitCode = await runApp(
      "aarch64-apple-darwin",
      "tests/custom.spec.ts",
      {
        repoRoot: workspace.workspaceDir,
        evidenceDir: workspace.evidenceDir,
        runTimeoutMs: 5000,
        buildDriver: async () => {
          return join(workspace.workspaceDir, "Avandar");
        },
        runnerCommand: process.execPath,
        runnerArgs: [scriptPath],
      },
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(0);
    expect(savedEvidence?.status).toBe("passed");
    expect(savedEvidence?.exitCode).toBe(0);
    expect(savedEvidence?.passedTests).toBe(1);
    expect(savedEvidence?.failedTests).toBe(0);
  });

  it("preserves nonzero crash exit code and launch finalPhase", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await writeCrashBeforeConnectScript(
      workspace.workspaceDir,
    );

    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);

    expect(exitCode).toBe(42);
    expect(savedEvidence?.status).toBe("failed");
    expect(savedEvidence?.exitCode).toBe(42);
    expect(savedEvidence?.finalPhase).toBe("launch");
  });

  it("increments passedTests on pass and failedTests on fail in WDIO afterTest", async () => {
    const workspace = await _makeWorkspace();
    const configured = makeWdioConfig(makeTestWdioEnv(workspace.evidenceDir), {
      sessionBrowser: {
        getWindowHandle: async () => {
          return "win-main";
        },
        switchToWindow: async () => {
          return undefined;
        },
        takeScreenshot: async () => {
          return SAMPLE_PNG_BASE64;
        },
      },
    });

    await configured.afterTest({}, {}, { passed: true });
    const afterPass = await readEvidenceReport(workspace.evidenceDir);
    expect(afterPass?.passedTests).toBe(1);
    expect(afterPass?.failedTests).toBe(0);

    await configured.afterTest(
      {},
      {},
      { passed: false, error: new Error("boom") },
    );
    const afterFail = await readEvidenceReport(workspace.evidenceDir);
    expect(afterFail?.passedTests).toBe(1);
    expect(afterFail?.failedTests).toBe(1);
  });
});
