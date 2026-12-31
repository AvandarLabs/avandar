/*
 * Behavioral unit tests for desktop driver reporting: WDIO hooks, CLI
 * summaries, and log/SQL sanitization.
 */

import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import { formatCliRunSummary } from "../driverCliHelpers";
import {
  FAILURE_SCREENSHOT_FILENAME,
  makeInitialEvidence,
  PROCESS_LOG_FILENAME,
  shouldRunInspectTypeStep,
  writeEvidenceReport,
} from "../driverEvidenceHelpers";
import { sanitizeScreenshotFilename } from "../driverScreenshotHelpers";
import {
  getHostDriverTarget,
  parseRunAppCliArgs,
  readEvidenceReport,
  runAppCli,
  sanitizeDriverText,
} from "../runApp";
import {
  createSyntheticDesktopWorkspace,
  makeTestWdioEnv,
  runStubDesktopCli,
  runStubDesktopSpec,
  SAMPLE_PNG_BASE64,
  writeCrashBeforeConnectScript,
  writePassingRunnerScript,
  writeSplitChunkAndHugeLogScript,
} from "./runApp.fixtures";
import type { SyntheticDesktopWorkspace } from "./runApp.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<SyntheticDesktopWorkspace> {
  const workspace = await createSyntheticDesktopWorkspace();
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
        getWindowHandle: async () => {
          return "win-main";
        },
        switchToWindow: async (handle) => {
          handlesCalled.push(handle);
        },
        takeScreenshot: async () => {
          return shotPayload;
        },
      },
    });

    expect(configured.maxInstances).toBe(1);
    expect(configured.services[0]?.[1]?.driverProvider).toBe("embedded");
    await configured.beforeTest();
    await configured.beforeTest();
    expect(handlesCalled).toEqual(["win-main"]);

    await configured.afterTest({}, {}, { passed: true });
    const afterPass = await readEvidenceReport(workspace.evidenceDir);
    expect(afterPass?.passedTests).toBe(1);
    expect(afterPass?.failedTests).toBe(0);

    await configured.afterTest(
      {},
      {},
      { passed: false, error: new Error("boom") },
    );
    const afterValid = await readEvidenceReport(workspace.evidenceDir);
    expect(afterValid?.screenshotFile).toBe(FAILURE_SCREENSHOT_FILENAME);
    expect(afterValid?.screenshotBytes).toBeGreaterThan(0);
    expect(afterValid?.passedTests).toBe(1);
    expect(afterValid?.failedTests).toBe(1);

    shotPayload = Buffer.from("not-a-png").toString("base64");
    await configured.afterTest(
      {},
      {},
      { passed: false, error: new Error("bad") },
    );
    const afterInvalid = await readEvidenceReport(workspace.evidenceDir);
    expect(afterInvalid?.screenshotBytes).toBe(0);
    expect(afterInvalid?.screenshotReason).toMatch(/non-PNG/i);
    expect(afterInvalid?.failedTests).toBe(2);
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
      argv: [
        "--target",
        "aarch64-apple-darwin",
        "--spec",
        "tests/launch.spec.ts",
        "--evidence-dir",
        workspace.evidenceDir,
      ],
      scriptPath: passScript,
    });
    expect(passRun.exitCode).toBe(0);
    expect(passRun.stderr).toBe("");
    expect(passRun.stdout).toContain("desktop-driver passed");
    expect(passRun.stdout).toContain("Welcome back!");

    const failRun = await runStubDesktopCli({
      workspace,
      argv: [
        "--",
        "--target",
        "aarch64-apple-darwin",
        "--spec",
        "tests/launch.spec.ts",
        "--evidence-dir",
        join(workspace.workspaceDir, "fail-ev"),
      ],
      scriptPath: crashScript,
    });
    expect(failRun.exitCode).not.toBe(0);
    expect(failRun.stderr).toContain("desktop-driver failed");
    expect(failRun.stderr).toContain("injected startup crash");
    expect(failRun.stderr).not.toContain("tok_secret_12345");
    expect(
      parseRunAppCliArgs(["--inspect", "--", "--click", "button"], {
        arch: "x64",
      }).target,
    ).toBe("x86_64-apple-darwin");
    expect(getHostDriverTarget("arm64")).toBe("aarch64-apple-darwin");
  });

  it("hands the service flags of driver:run to the run", async () => {
    const services: Array<unknown> = [];
    const workspace = await _makeWorkspace();
    await runAppCli(
      [
        "--target",
        "aarch64-apple-darwin",
        "--spec=tests/launch.spec.ts",
        "--supabase-api-url",
        "http://127.0.0.1:54321",
        "--supabase-anon-key=public-key",
        "--app-url=http://localhost:5173",
        "--oauth-client-id",
        "22222222-2222-4222-8222-222222222222",
      ],
      {
        repoRoot: workspace.workspaceDir,
        writeStdout: () => {},
        runAppFn: async (_target, _spec, options) => {
          services.push(options?.services);
          return 0;
        },
      },
    );
    expect(services).toEqual([
      {
        supabaseApiUrl: "http://127.0.0.1:54321",
        supabaseAnonKey: "public-key",
        appUrl: "http://localhost:5173",
        oauthClientId: "22222222-2222-4222-8222-222222222222",
      },
    ]);
  });

  it.each([
    ["--supabase-api-url", "https://project.supabase.co"],
    ["--app-url", "https://app.example.com"],
    ["--supabase-anon-key", "two words"],
    ["--oauth-client-id", "not-an-id"],
  ])("refuses a wrong %s in driver:run without repeating it", (flag, value) => {
    const parse = (...extra: readonly string[]) => {
      return () => {
        return parseRunAppCliArgs([
          "--target=aarch64-apple-darwin",
          "--spec=tests/launch.spec.ts",
          ...extra,
        ]);
      };
    };
    expect(parse(flag, value)).toThrow(/Driver service override/);
    expect(parse(flag, value)).not.toThrow(value);
    expect(parse(flag)).toThrow(`Missing value for ${flag}`);
  });

  it("redacts SQL statements, quoted secrets with spaces, Cookie headers, and split-chunk secrets", async () => {
    const clean = sanitizeDriverText(
      [
        "password=\"my secret phrase\" secret='two words'",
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

  it("skips default typing when clickSelector is set without type flags", () => {
    expect(
      shouldRunInspectTypeStep({
        clickSelector: 'a[href="/forgot-password"]',
      }),
    ).toBe(false);
    expect(shouldRunInspectTypeStep({})).toBe(true);
    expect(
      shouldRunInspectTypeStep({
        clickSelector: "button",
        typeSelector: 'input[name="email"]',
      }),
    ).toBe(true);
    expect(
      shouldRunInspectTypeStep({
        clickSelector: "button",
        typeText: "a@example.invalid",
      }),
    ).toBe(true);
  });

  it("prints sanitized text-before, text, and text-changed in formatCliRunSummary", async () => {
    const workspace = await _makeWorkspace();
    const initial = makeInitialEvidence({
      target: "aarch64-apple-darwin",
      flavor: "driver",
      spec: "tests/inspect.spec.ts",
      port: 45123,
    });
    const saved = await writeEvidenceReport({
      evidenceDir: workspace.evidenceDir,
      evidence: {
        ...initial,
        status: "passed",
        exitCode: 0,
        connected: true,
        passedTests: 1,
        activeState: 'clicked:a[href="/forgot-password"]',
        observedTextBefore: "Welcome back! token=secret_before_123",
        observedText: "Forgot your password?",
        didTextChange: true,
      },
    });
    expect(saved.observedTextBefore).not.toContain("secret_before_123");
    const summary = formatCliRunSummary({
      evidence: saved,
      exitCode: 0,
      evidenceDir: workspace.evidenceDir,
      repoRoot: workspace.workspaceDir,
    });
    expect(summary).toContain('state: clicked:a[href="/forgot-password"]');
    expect(summary).toContain("text-before: Welcome back!");
    expect(summary).toContain("text: Forgot your password?");
    expect(summary).toContain("text-changed: true");
    expect(summary).not.toContain("secret_before_123");
  });
});
