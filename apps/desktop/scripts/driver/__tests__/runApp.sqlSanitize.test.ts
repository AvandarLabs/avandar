/*
 * Behavioral unit tests for bounded SQL redaction, diagnostic fidelity,
 * per-stream log isolation, and linear-time sanitization under high line count.
 */

import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PROCESS_LOG_FILENAME } from "../driverEvidenceHelpers";
import { TRUNCATED_LOG_HEADER } from "../driverLogCaptureHelpers";
import { readEvidenceReport, sanitizeDriverText } from "../runApp";
import {
  createSyntheticDesktopWorkspace,
  runStubDesktopCli,
  runStubDesktopSpec,
} from "./runApp.fixtures";
import type { SyntheticDesktopWorkspace } from "./runApp.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<SyntheticDesktopWorkspace> {
  const workspace = await createSyntheticDesktopWorkspace(
    "avandar-sql-sanitize-",
  );
  tempDirs.push(workspace.workspaceDir);
  return workspace;
}

async function _writeThreeStreamSqlCrashScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "three-stream-sql-crash.mjs");
  const source = [
    'import { mkdirSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const logDir = process.env.AVANDAR_DRIVER_WDIO_LOG_DIR;",
    "mkdirSync(logDir, { recursive: true });",
    "const wdioPayload = `${\"W\".repeat(300000)}UPDATE notes\\nSET note = 'CUT_WDIO_SQL'\\nWHERE id = 7;\\nFATAL: wdio-crash\\n`;",
    'writeFileSync(join(logDir, "backend.log"), wdioPayload, "utf8");',
    "const stdoutPayload = `${\"S\".repeat(160000)}SELECT email\\nFROM clients\\nWHERE note = 'CUT_STDOUT_SQL';\\nFATAL: stdout-crash\\n`;",
    "const stderrPayload = [",
    '  "SELECT email,",',
    '  "name",',
    '  "FROM clients",',
    "  \"WHERE note = 'FRESH_STDERR_SQL';\",",
    "  \"INSERT INTO notes VALUES ('text;MORE_STDERR_SQL');\",",
    '  "Select an email address to continue.",',
    '  "FATAL: stderr-crash",',
    '].join("\\n") + "\\n";',
    "process.exitCode = 42;",
    "process.stderr.end(stderrPayload);",
    "process.stdout.end(stdoutPayload);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

async function _writeCrossStreamIsolationScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "cross-stream-sql-isolation.mjs");
  const source = [
    'import { mkdirSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const logDir = process.env.AVANDAR_DRIVER_WDIO_LOG_DIR;",
    "mkdirSync(logDir, { recursive: true });",
    'writeFileSync(join(logDir, "a.log"), "SELECT secret_col\\nFROM secret_tbl", "utf8");',
    'writeFileSync(join(logDir, "b.log"), "  wdio-b-indented-diagnostic\\n", "utf8");',
    "process.exitCode = 42;",
    'process.stdout.end("SELECT a FROM b");',
    'process.stderr.end("  stderr-indented-diagnostic\\n");',
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

async function _writeHighLineCountCrashScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "high-line-count-crash.mjs");
  const source = [
    'const payload = `${"ok\\n".repeat(40000)}FATAL: crash\\n`;',
    "process.exitCode = 42;",
    "process.stdout.end(payload);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

async function _writeMultilineEdgeSqlCrashScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "multiline-edge-sql-crash.mjs");
  const payload = [
    "[Tauri:Backend:0] UPDATE clients SET",
    "[Tauri:Backend:0]   note = 'UPDATE_MARKER'",
    "[Tauri:Backend:0] WHERE id = 5;",
    "[Tauri:Backend:0] FATAL: after-update",
    "[Tauri:Backend:0] SELECT 'message from client' AS label,",
    "[Tauri:Backend:0] name",
    "[Tauri:Backend:0] FROM clients",
    "[Tauri:Backend:0] WHERE note = 'SELECT_MARKER';",
    "[Tauri:Backend:0] FATAL: after-select",
    "[Tauri:Backend:0] Select an email address to continue.",
    "[Tauri:Backend:0] UPDATE clients SET",
    "[Tauri:Backend:0]     at updateClients (<repo>/src/u.ts:1:1)",
  ].join("\n");
  await writeFile(
    scriptPath,
    `process.exitCode = 42;\nprocess.stderr.end(${JSON.stringify(`${payload}\n`)});\n`,
    "utf8",
  );
  return scriptPath;
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("bounded SQL redaction and diagnostic fidelity", () => {
  it("redacts log-prefixed multiline SQL, unindented select lists, and quoted semicolons", () => {
    const raw = [
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] SELECT email",
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FROM clients",
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] WHERE name = 'Jane Secret';",
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FATAL: after-prefixed-sql",
      "",
      "2026-12-29T23:29:11.000Z INFO tauri-service: [Tauri:Backend:0] SELECT phone",
      "2026-12-29T23:29:11.000Z INFO tauri-service: [Tauri:Backend:0] FROM contacts",
      "2026-12-29T23:29:11.000Z INFO tauri-service: [Tauri:Backend:0] WHERE owner = 'Single Segment Secret';",
      "",
      TRUNCATED_LOG_HEADER,
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FROM clients",
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] WHERE name = 'Truncated Service Secret';",
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FATAL: after-truncated-service",
      "",
      "SELECT email,",
      "name",
      "FROM clients",
      "WHERE note = 'FRESH_SQL';",
      "",
      "select",
      "account_id",
      "from accounts",
      "where note = 'LOWER_SQL';",
      "",
      "INSERT INTO notes VALUES ('text;MORE_SQL'); FATAL: after-insert",
    ].join("\n");

    const clean = sanitizeDriverText(raw);

    expect(clean).not.toMatch(
      /Jane Secret|Single Segment Secret|Truncated Service Secret|FROM clients|FROM contacts|FRESH_SQL|LOWER_SQL|account_id|MORE_SQL/,
    );
    expect(clean).toContain(
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] [REDACTED_SQL]",
    );
    expect(clean).toContain(
      "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FATAL: after-prefixed-sql",
    );
    expect(clean).toContain(
      "2026-12-29T23:29:11.000Z INFO tauri-service: [Tauri:Backend:0] [REDACTED_SQL]",
    );
    expect(clean).toContain(
      [
        TRUNCATED_LOG_HEADER,
        "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] [REDACTED_SQL]",
        "2026-12-29T23:32:02.606Z INFO tauri-service:service: [Tauri:Backend:0] FATAL: after-truncated-service",
      ].join("\n"),
    );
    expect(clean).toContain("[REDACTED_SQL] FATAL: after-insert");
  });

  it("preserves crash messages, stack traces, UI prose, and indented non-SQL lines after truncation", () => {
    const stackDiagnostic = [
      "Error: Could not select the workspace",
      "    at openWorkspace (<repo>/src/a.ts:1:1)",
      "    at main (<repo>/src/b.ts:2:2)",
    ].join("\n");
    const uiProse = [
      "Select 2 or more columns to continue",
      "please select 2 options",
    ].join("\n");
    const queryWithStack = [
      "Query failed: SELECT a FROM b",
      "    at runQuery (<repo>/src/q.ts:10:2)",
      "Not authorized to read",
      "In worker 2",
    ].join("\n");
    const truncatedDiagnostic = [
      TRUNCATED_LOG_HEADER,
      "  normal indented detail",
      "FATAL: ok",
    ].join("\n");

    expect(sanitizeDriverText(stackDiagnostic)).toBe(stackDiagnostic);
    expect(sanitizeDriverText(uiProse)).toBe(uiProse);

    const cleanedQueryWithStack = sanitizeDriverText(queryWithStack);
    expect(cleanedQueryWithStack).toBe(
      [
        "Query failed: [REDACTED_SQL]",
        "    at runQuery (<repo>/src/q.ts:10:2)",
        "Not authorized to read",
        "In worker 2",
      ].join("\n"),
    );

    expect(sanitizeDriverText(truncatedDiagnostic)).toBe(truncatedDiagnostic);
  });

  it("redacts truncated and unindented SQL across stdout, stderr, and WDIO logs while keeping all fatal lines", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await _writeThreeStreamSqlCrashScript(
      workspace.workspaceDir,
    );

    const cliRun = await runStubDesktopCli({
      workspace,
      argv: [
        "--target",
        "aarch64-apple-darwin",
        "--spec",
        "tests/launch.spec.ts",
        "--evidence-dir",
        workspace.evidenceDir,
      ],
      scriptPath,
    });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const evidenceLogs = (savedEvidence?.logs ?? []).join("\n");
    const leakPattern =
      /CUT_STDOUT_SQL|CUT_WDIO_SQL|FRESH_STDERR_SQL|MORE_STDERR_SQL|FROM clients|SET note/;

    expect(cliRun.exitCode).toBe(42);
    [savedLog, evidenceLogs, cliRun.stderr].forEach((surface) => {
      expect(surface).not.toMatch(leakPattern);
      expect(surface).toContain("FATAL: stdout-crash");
      expect(surface).toContain("FATAL: stderr-crash");
      expect(surface).toContain("FATAL: wdio-crash");
      expect(surface).toContain("Select an email address to continue.");
    });
  });

  it("redacts multiline UPDATE SET and quoted-from SELECT across CLI surfaces while preserving stack frames", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await _writeMultilineEdgeSqlCrashScript(
      workspace.workspaceDir,
    );
    const cliRun = await runStubDesktopCli({
      workspace,
      argv: [
        "--target",
        "aarch64-apple-darwin",
        "--spec",
        "tests/launch.spec.ts",
        "--evidence-dir",
        workspace.evidenceDir,
      ],
      scriptPath,
    });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );
    const evidenceLogs = (
      (await readEvidenceReport(workspace.evidenceDir))?.logs ?? []
    ).join("\n");
    const leakPattern =
      /UPDATE_MARKER|SELECT_MARKER|note =|WHERE id = 5|message from client|FROM clients|\[Tauri:Backend:0\] name\b/;

    expect(cliRun.exitCode).toBe(42);
    [savedLog, evidenceLogs, cliRun.stderr].forEach((surface) => {
      expect(surface).not.toMatch(leakPattern);
      expect(surface).toContain("FATAL: after-update");
      expect(surface).toContain("FATAL: after-select");
      expect(surface).toContain("Select an email address to continue.");
      expect(surface).toContain("at updateClients (<repo>/src/u.ts:1:1)");
    });
  });

  it("sanitizes stdout, stderr, and each WDIO file independently without cross-stream SQL bleed", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await _writeCrossStreamIsolationScript(
      workspace.workspaceDir,
    );

    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );

    expect(exitCode).toBe(42);
    expect(savedLog).not.toMatch(/secret_col|secret_tbl/);
    expect(savedLog).toContain("  stderr-indented-diagnostic");
    expect(savedLog).toContain("  wdio-b-indented-diagnostic");
  });

  it("sanitizes 40,000 short lines linearly while retaining exit code, fatal line, and exact line count", async () => {
    const largeInput = `${"ok\n".repeat(40000)}FATAL: crash\n`;
    const cleanDirect = sanitizeDriverText(largeInput);
    const directLines = cleanDirect.trimEnd().split("\n");

    expect(directLines).toHaveLength(40001);
    expect(directLines[40000]).toBe("FATAL: crash");

    const workspace = await _makeWorkspace();
    const scriptPath = await _writeHighLineCountCrashScript(
      workspace.workspaceDir,
    );
    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const savedLog = await readFile(
      join(workspace.evidenceDir, PROCESS_LOG_FILENAME),
      "utf8",
    );
    const savedEvidence = await readEvidenceReport(workspace.evidenceDir);
    const savedLogLines = savedLog.trimEnd().split("\n");

    expect(exitCode).toBe(42);
    expect(savedLogLines).toHaveLength(40001);
    expect(savedLogLines[40000]).toBe("FATAL: crash");
    expect(savedEvidence?.logs).toHaveLength(40001);
    expect(savedEvidence?.logs[40000]).toBe("FATAL: crash");
  });
});
