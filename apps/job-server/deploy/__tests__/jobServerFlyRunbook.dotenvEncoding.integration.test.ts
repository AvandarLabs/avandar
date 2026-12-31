/** Tests for literal dotenv secret encoding across Fly and Supabase parsers. */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const LITERAL_SECRET = "prior #keep $WORD literal";
const EXPANSION_SENTINEL = "SHOULD_NOT_EXPAND";
const BASE_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PROJECT_REF: "proj-ref-1",
  WORD: EXPANSION_SENTINEL,
};
const STEP4_IMPORT_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "job-server-secrets",
};
const STEP4_RESTORE_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "job-server-fly-restore",
};
const STEP7_SET_QUERY = {
  heading: "Steps per environment",
  step: "7.",
  contains: "job-server-edge-secrets",
};
const STEP7_RESTORE_QUERY = {
  heading: "Steps per environment",
  step: "7.",
  contains: "job-server-edge-restore",
};
const ROTATE_QUERY = {
  heading: "Rotating the shared secret",
  contains: "New AVA_JOB_SERVER_SECRET:",
};
const ROTATE_RECOVERY_QUERY = {
  heading: "Rotating the shared secret",
  contains: "Prior AVA_JOB_SERVER_SECRET:",
};

type ZeroLeakOptions = {
  secret: string;
  stdout: string;
  stderr: string;
  argvLog: string;
  tmpDir: string;
  expectEmptyTmpDir?: boolean;
};

function _writeSnapshot(
  options: Readonly<{
    tmpDir: string;
    kind: "fly" | "edge";
    secretNames: readonly string[];
  }>,
): void {
  const snapDir = join(options.tmpDir, "job-server-before-staging");
  mkdirSync(snapDir, { recursive: true, mode: 0o700 });
  const fileName =
    options.kind === "fly"
      ? "fly-secrets-before.json"
      : "edge-secrets-before.json";
  const target =
    options.kind === "fly"
      ? { org: BASE_ENV.FLY_ORG, app: BASE_ENV.FLY_APP_NAME }
      : { projectRef: BASE_ENV.SUPABASE_PROJECT_REF };
  writeFileSync(
    join(snapDir, fileName),
    JSON.stringify({
      schemaVersion: 1,
      kind: options.kind,
      environment: BASE_ENV.ENVIRONMENT,
      target,
      secretNames: options.secretNames,
    }),
  );
}

function _expectZeroLeak(options: Readonly<ZeroLeakOptions>): void {
  const argvText = existsSync(options.argvLog)
    ? readFileSync(options.argvLog, "utf8")
    : "";
  [options.stdout, options.stderr, argvText].forEach((output) => {
    expect(output).not.toContain(options.secret);
    expect(output).not.toContain(EXPANSION_SENTINEL);
  });
  if (options.expectEmptyTmpDir === true) {
    expect(readdirSync(options.tmpDir)).toEqual([]);
  }
}

describe("job-server-fly-runbook.md dotenv literal encoding", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("literal secret preservation across all runbook secret blocks", () => {
    it.each([
      {
        label: "Step 4 Fly import",
        query: STEP4_IMPORT_QUERY,
        stdin: `${LITERAL_SECRET}\n${LITERAL_SECRET}\n`,
        expected: [
          `SB_SECRET_KEY=${LITERAL_SECRET}`,
          `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`,
        ],
      },
      {
        label: "Step 7 Edge set",
        query: STEP7_SET_QUERY,
        stdin: `${LITERAL_SECRET}\n`,
        expected: [`AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`],
      },
      {
        label: "Rotating the shared secret",
        query: ROTATE_QUERY,
        stdin: `${LITERAL_SECRET}\n`,
        expected: [
          `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`,
          `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`,
        ],
      },
    ])(
      "preserves comments and unexpanded vars literally in $label",
      ({ query, stdin, expected }) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
        const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
          tempDirs,
        });
        const cli = JobServerFlyRunbookTestFixtures.installRecordingClis({
          tempDirs,
        });
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
          stdin,
          traceOuter: true,
        });

        expect(result.status).toBe(0);
        const decodedLines = readFileSync(cli.payloadLog, "utf8")
          .trim()
          .split("\n");
        expected.forEach((line) => {
          const expectedCount = expected.filter((item) => {
            return item === line;
          }).length;
          expect(
            decodedLines.filter((item) => {
              return item === line;
            }),
          ).toHaveLength(expectedCount);
        });
        expect(decodedLines.join("\n")).not.toContain(EXPANSION_SENTINEL);
        _expectZeroLeak({
          secret: LITERAL_SECRET,
          stdout: result.stdout,
          stderr: result.stderr,
          argvLog: cli.argvLog,
          tmpDir,
          expectEmptyTmpDir: true,
        });
      },
    );

    it.each([
      {
        label: "Step 4 Fly restore",
        query: STEP4_RESTORE_QUERY,
        kind: "fly" as const,
        secretNames: ["AVA_JOB_SERVER_SECRET"],
        priorValues: [LITERAL_SECRET],
      },
      {
        label: "Step 7 Edge restore (secret-only mixed)",
        query: STEP7_RESTORE_QUERY,
        kind: "edge" as const,
        secretNames: ["AVA_JOB_SERVER_SECRET"],
        priorValues: [LITERAL_SECRET],
      },
      {
        label: "Step 7 Edge restore (both keys existed)",
        query: STEP7_RESTORE_QUERY,
        kind: "edge" as const,
        secretNames: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        priorValues: ["https://prior.fly.dev", LITERAL_SECRET],
      },
      {
        label: "Rotation recovery",
        query: ROTATE_RECOVERY_QUERY,
        kind: undefined,
        secretNames: [],
        priorValues: [LITERAL_SECRET],
      },
    ])(
      "preserves literal prior secret without truncation or expansion in $label",
      ({ query, kind, secretNames, priorValues }) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
        const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
          tempDirs,
        });
        const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis(
          {
            tempDirs,
            flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
            flyListOut: JSON.stringify([{ Name: "AVA_JOB_SERVER_SECRET" }]),
          },
        );
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });
        if (kind !== undefined) {
          _writeSnapshot({ tmpDir, kind, secretNames });
        }
        const stdin = `${priorValues
          .map((value, idx) => {
            return JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile(
              {
                tempDirs,
                name: `prior-${idx}.secret`,
                value,
              },
            );
          })
          .join("\n")}\n`;

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
          stdin,
          traceOuter: true,
        });

        expect(result.status).toBe(0);
        const decodedLines = readFileSync(cli.payloadLog, "utf8")
          .trim()
          .split("\n");
        const expectedCount = kind === undefined ? 2 : 1;
        expect(
          decodedLines.filter((line) => {
            return line === `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`;
          }),
        ).toHaveLength(expectedCount);
        expect(decodedLines.join("\n")).not.toContain(EXPANSION_SENTINEL);
        _expectZeroLeak({
          secret: LITERAL_SECRET,
          stdout: result.stdout,
          stderr: result.stderr,
          argvLog: cli.argvLog,
          tmpDir,
          expectEmptyTmpDir: kind === undefined,
        });
      },
    );
  });

  describe("fail-closed rejection of unsupported prior secrets pre-write", () => {
    const cases = [
      {
        label: "Step 4 Fly restore",
        query: STEP4_RESTORE_QUERY,
        kind: "fly" as const,
      },
      {
        label: "Step 7 Edge restore",
        query: STEP7_RESTORE_QUERY,
        kind: "edge" as const,
      },
      {
        label: "Rotation recovery",
        query: ROTATE_RECOVERY_QUERY,
        kind: undefined,
      },
    ].flatMap((entry) => {
      return ["bad'quote", "trailing\\"].map((badSecret) => {
        return {
          ...entry,
          badSecret,
        };
      });
    });

    it.each(cases)(
      "rejects $badSecret in $label before invoking mutating CLIs and without leaking bytes",
      ({ query, kind, badSecret }) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
        const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
          tempDirs,
        });
        const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis(
          {
            tempDirs,
            flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
          },
        );
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });
        if (kind !== undefined) {
          _writeSnapshot({
            tmpDir,
            kind,
            secretNames: ["AVA_JOB_SERVER_SECRET"],
          });
        }

        const badFile =
          JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
            tempDirs,
            name: "bad.secret",
            value: badSecret,
          });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
          stdin: `${badFile}\n`,
          traceOuter: true,
        });

        expect(result.status).toBeGreaterThan(0);
        const argvText = existsSync(cli.argvLog)
          ? readFileSync(cli.argvLog, "utf8")
          : "";
        expect(argvText).not.toContain("secrets import");
        expect(argvText).not.toContain("secrets unset");
        expect(argvText).not.toContain("secrets deploy");
        expect(argvText).not.toContain("secrets set");
        if (kind === undefined) {
          expect(argvText).toBe("");
        }
        expect(result.stdout).not.toContain(badSecret);
        expect(result.stderr).not.toContain(badSecret);
      },
    );
  });
});
