/*
 * Behavioral unit tests for tail-preserving log capture, fair per-file WDIO
 * log budgets, boundary-safe truncation drops, and multiline SQL / private
 * path / unclosed secret sanitization.
 */

import { readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  PROCESS_LOG_FILENAME,
  updateEvidenceReport,
} from "../driverEvidenceHelpers";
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
    "avandar-privacy-capture-",
  );
  tempDirs.push(workspace.workspaceDir);
  return workspace;
}

async function _writeNoisyStreamRunnerScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "noisy-stream-runner.mjs");
  const source = [
    'const line = "noise-stdout-line-0123456789012345678901234567890123456789\\n";',
    'const fatal = "FATAL: final-crash-reason\\n";',
    "const tailCount = Math.floor((131072 - fatal.length - 18) / line.length);",
    "const stdoutPayload = [",
    "  line.repeat(3200),",
    "  'password=\"PREFIX_PART_BOUNDARY_SECRET_SUFFIX_999\"\\n',",
    "  line.repeat(tailCount),",
    "  fatal,",
    '].join("");',
    "process.exitCode = 1;",
    'process.stderr.end("stderr-crash-detail\\n");',
    "process.stdout.end(stdoutPayload);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

async function _writeMultiWdioLogRunnerScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "multi-wdio-log-runner.mjs");
  const source = [
    'import { mkdirSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const logDir = process.env.AVANDAR_DRIVER_WDIO_LOG_DIR;",
    "mkdirSync(logDir, { recursive: true });",
    'const line = "wdio-filler-entry-0123456789012345678901234567890123456789\\n";',
    'const tailLine = "WDIO_FILE_FATAL_TAIL\\n";',
    "const tailCount = Math.floor((131072 - tailLine.length - 18) / line.length);",
    "const noisyContent = [",
    "  line.repeat(3200),",
    "  'token=\"WDIO_PREFIX_BOUNDARY_SECRET_TAIL_777\"\\n',",
    "  line.repeat(tailCount),",
    "  tailLine,",
    '].join("");',
    'writeFileSync(join(logDir, "a-noisy.log"), noisyContent, "utf8");',
    'writeFileSync(join(logDir, "z-backend.log"), "avandar-driver: injected startup crash\\n", "utf8");',
    "process.exit(1);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

const PATH_ADJACENT_SECRET_LINES = [
  'read /Users/demo/Reports/private.csv token = "MARKER_ONE"',
  'error opening /Users/test/file.dat (api_key="MARKER_THREE")',
  'read /Volumes/Case Files/private.csv password = "MARKER_FOUR\\',
] as const;

async function _runCliAndReadSurfaces(
  options: Readonly<{
    workspace: SyntheticDesktopWorkspace;
    scriptPath: string;
  }>,
): Promise<{ exitCode: number; surfaces: readonly [string, string, string] }> {
  const { workspace, scriptPath } = options;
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
  const [savedLog, savedEvidence] = await Promise.all([
    readFile(join(workspace.evidenceDir, PROCESS_LOG_FILENAME), "utf8"),
    readEvidenceReport(workspace.evidenceDir),
  ]);
  const evidenceLogs = (savedEvidence?.logs ?? []).join("\n");
  return {
    exitCode: cliRun.exitCode,
    surfaces: [savedLog, evidenceLogs, cliRun.stderr],
  };
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("diagnostic privacy redaction and tail-preserving log capture", () => {
  it("redacts multiline SQL and literal-only SELECT while preserving ordinary UI prose", () => {
    const raw = [
      "SELECT email",
      "FROM clients",
      "WHERE name = 'Jane Secret'",
      "",
      "INSERT INTO notes",
      "VALUES ('private-note');",
      "",
      "UPDATE users",
      "SET note = 'secret-update'",
      "WHERE id = 9",
      "",
      "WITH active_cte AS (",
      "  SELECT secret_col",
      "  FROM private_tbl",
      ")",
      "SELECT * FROM active_cte;",
      "",
      "SELECT 'literal-secret' AS val;",
      "SELECT 1, 'private-lit'",
      "Select an email address to continue.",
      "Error from driver process",
    ].join("\n");

    const clean = sanitizeDriverText(raw);

    expect(clean).not.toMatch(
      /Jane Secret|private-note|secret-update|secret_col|private_tbl|literal-secret|private-lit/,
    );
    expect(clean).toContain("[REDACTED_SQL]");
    expect(clean).toContain("Select an email address to continue.");
    expect(clean).toContain("Error from driver process");
  });

  it("redacts full private home and mounted paths while keeping repo-relative paths", () => {
    const repoRoot = "/Users/alice/src/avandar";
    const raw = [
      "opened /Users/alice/Documents/tax-return-2026.csv",
      'quoted "/Users/alice/Documents/My Secret File.pdf" ok',
      "usb /Volumes/ClientUSB/cases/private.xlsx",
      "mount /mnt/external/reports/audit.csv",
      "win C:\\Users\\alice\\Documents\\secret.csv",
      "drive E:\\ClientArchive\\q4.xlsx",
      `spec ${repoRoot}/apps/desktop/tests/launch.spec.ts:42`,
    ].join("\n");

    const clean = sanitizeDriverText(raw, {
      homeDir: "/Users/alice",
      repoRoot,
    });

    expect(clean).not.toMatch(
      /alice|Documents|tax-return-2026\.csv|My Secret File\.pdf|ClientUSB|private\.xlsx|external|audit\.csv|secret\.csv|ClientArchive|q4\.xlsx/,
    );
    expect(clean).toContain("<home>");
    expect(clean).toContain("<volume>");
    expect(clean).toContain("<mount>");
    expect(clean).toContain("<drive>");
    expect(clean).toContain("<repo>/apps/desktop/tests/launch.spec.ts:42");
  });

  it("redacts unclosed and truncated quoted secret assignments", () => {
    const clean = sanitizeDriverText(
      [
        'password="unclosed_secret_prefix',
        "token='single_unclosed_secret",
        'api_key="closed_secret_value" trailing',
      ].join("\n"),
    );

    expect(clean).not.toMatch(
      /unclosed_secret_prefix|single_unclosed_secret|closed_secret_value/,
    );
    expect(clean).toContain('password="[REDACTED]');
    expect(clean).toContain("token='[REDACTED]");
    expect(clean).toContain('api_key="[REDACTED]" trailing');
  });

  it("redacts quoted apostrophe, spaced volume, and sibling-prefix paths while keeping repo paths", () => {
    const repoRoot = "/Users/alpha/src/avandar";
    const raw = [
      'apostrophe "/Users/demo/O\'Brien/MARKER_PATH.csv" done',
      "single '/Volumes/O\"Brien/MARKER_V.csv' done",
      "opened /Volumes/Case Files/MARKER_VOLUME.csv",
      'sibling "/Users/alphabet/Case Files/Private.csv"',
      `spec ${repoRoot}/apps/desktop/tests/launch.spec.ts:42`,
      "FATAL: path-error",
    ].join("\n");

    const clean = sanitizeDriverText(raw, {
      homeDir: "/Users/alpha",
      repoRoot,
    });

    expect(clean).not.toMatch(
      /O'Brien|MARKER_PATH\.csv|O"Brien|MARKER_V\.csv|Case Files|MARKER_VOLUME\.csv|alphabet|Private\.csv/,
    );
    expect(clean).toContain('apostrophe "<home>/<redacted-path>" done');
    expect(clean).toContain("single '<volume>/<redacted-path>' done");
    expect(clean).toContain("opened <volume>/<redacted-path>");
    expect(clean).toContain('sibling "<home>/<redacted-path>"');
    expect(clean).toContain("<repo>/apps/desktop/tests/launch.spec.ts:42");
    expect(clean).toContain("FATAL: path-error");
  });

  it("redacts trailing-backslash unclosed secrets at EOF, CR, LF, and CRLF without eating next lines", () => {
    const eofClean = sanitizeDriverText('password="MARKER_EOF\\');
    const lfClean = sanitizeDriverText('password="MARKER_LF\\\nFATAL: lf-ok');
    const crlfClean = sanitizeDriverText(
      'password="MARKER_CRLF\\\r\nFATAL: crlf-ok',
    );
    const crClean = sanitizeDriverText("token='MARKER_CR\\\rFATAL: cr-ok");
    const closedClean = sanitizeDriverText('password="a\\"b" trailing-ok');

    expect(eofClean).toBe('password="[REDACTED]');
    expect(lfClean).toBe('password="[REDACTED]\nFATAL: lf-ok');
    expect(crlfClean).toBe('password="[REDACTED]\r\nFATAL: crlf-ok');
    expect(crClean).toBe("token='[REDACTED]\rFATAL: cr-ok");
    expect(closedClean).toBe('password="[REDACTED]" trailing-ok');
  });

  it("defaults repoRoot in updateEvidenceReport so repository paths print as <repo>/...", async () => {
    const workspace = await _makeWorkspace();
    const realRepoFile = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../runApp.ts",
    );

    await updateEvidenceReport({
      evidenceDir: workspace.evidenceDir,
      patch: { error: `Failure at ${realRepoFile}:12` },
    });
    const saved = await readEvidenceReport(workspace.evidenceDir);

    expect(saved?.error).toBe(
      "Failure at <repo>/apps/desktop/scripts/driver/runApp.ts:12",
    );
    expect(saved?.error).not.toContain(homedir());
  });

  it("preserves stdout and stderr crash tails past 256 KB while dropping boundary-split secrets", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await _writeNoisyStreamRunnerScript(
      workspace.workspaceDir,
    );
    const { exitCode, surfaces } = await _runCliAndReadSurfaces({
      workspace,
      scriptPath,
    });

    expect(exitCode).not.toBe(0);
    surfaces.forEach((surface) => {
      expect(surface).toContain("FATAL: final-crash-reason");
      expect(surface).toContain("stderr-crash-detail");
      expect(surface).not.toMatch(/BOUNDARY_SECRET|SECRET_SUFFIX_999/);
    });
  });

  it("redacts secrets and SQL after unquoted private paths and runs extra literal redactions last", () => {
    const clean = sanitizeDriverText(
      [
        ...PATH_ADJACENT_SECRET_LINES,
        "query on /Users/alpha/app.db INSERT INTO notes VALUES ('Jane', 'Secret two')",
        "query on /Users/alpha/app.db SELECT email, name FROM clients WHERE name = 'Jane Secret'",
        "query on /Users/alpha/app.db select email, name from clients where name = 'Jane Secret'",
      ].join("\n"),
    );

    expect(clean).toBe(
      [
        'read <home>/<redacted-path> token = "[REDACTED]"',
        'error opening <home>/<redacted-path> (api_key="[REDACTED]")',
        'read <volume>/<redacted-path> password = "[REDACTED]',
        "query on <home>/<redacted-path> [REDACTED_SQL]",
        "query on <home>/<redacted-path> [REDACTED_SQL]",
        "query on <home>/<redacted-path> [REDACTED_SQL]",
      ].join("\n"),
    );
    expect(
      sanitizeDriverText("opened /Users/alice/Documents/secret.csv", {
        homeDir: "/Users/alice",
        extraRedactions: ["alice"],
      }),
    ).toBe("opened <home>/<redacted-path>");
  });

  it("redacts path-adjacent secrets on exit 42 while preserving fatal lines and repo stack frames", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = join(workspace.workspaceDir, "path-secret-crash.mjs");
    const payload = [
      ...PATH_ADJACENT_SECRET_LINES,
      `    at runSpec (${workspace.launchSpecPath}:42:5)`,
      "FATAL: path-secret-crash",
    ].join("\n");
    const source = `process.exitCode = 42;\nprocess.stderr.end(${JSON.stringify(`${payload}\n`)});\n`;
    await writeFile(scriptPath, source, "utf8");
    const { exitCode, surfaces } = await _runCliAndReadSurfaces({
      workspace,
      scriptPath,
    });
    const leakPattern =
      /MARKER_ONE|MARKER_THREE|MARKER_FOUR|private\.csv|file\.dat/;

    expect(exitCode).toBe(42);
    surfaces.forEach((surface) => {
      expect(surface).not.toMatch(leakPattern);
      expect(surface).toContain("FATAL: path-secret-crash");
      expect(surface).toContain(
        "at runSpec (<repo>/apps/desktop/tests/launch.spec.ts:42:5)",
      );
    });
  });

  it("preserves WDIO file tails across multiple log files with fair budgets and no secret suffix leak", async () => {
    const workspace = await _makeWorkspace();
    const scriptPath = await _writeMultiWdioLogRunnerScript(
      workspace.workspaceDir,
    );
    const exitCode = await runStubDesktopSpec({ workspace, scriptPath });
    const [savedLog, savedEvidence] = await Promise.all([
      readFile(join(workspace.evidenceDir, PROCESS_LOG_FILENAME), "utf8"),
      readEvidenceReport(workspace.evidenceDir),
    ]);
    const evidenceLogs = (savedEvidence?.logs ?? []).join("\n");

    expect(exitCode).not.toBe(0);
    [savedLog, evidenceLogs].forEach((surface) => {
      expect(surface).toContain("WDIO_FILE_FATAL_TAIL");
      expect(surface).toContain("injected startup crash");
      expect(surface).not.toMatch(/WDIO_PREFIX|BOUNDARY_SECRET_TAIL_777/);
    });
  });
});
