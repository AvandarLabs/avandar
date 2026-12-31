/**
 * Tests for leading UTF-8 BOM byte preservation, consumed pipe `/dev/fd/3`
 * handling, and subshell variable isolation in Fly runbook recovery blocks.
 */
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookDotenvEncodingTestFixtures } from "./JobServerFlyRunbookDotenvEncodingTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { makeRunbookSnippetFromPriorFile } =
  JobServerFlyRunbookDotenvEncodingTestFixtures;

const BOM_BYTES = Buffer.from([0xef, 0xbb, 0xbf]);
const BOM_SUFFIX = "bomSecret #keep $WORD";
const BOM_SECRET_BYTES = Buffer.concat([BOM_BYTES, Buffer.from(BOM_SUFFIX)]);
const ISOLATION_BLOCKS = [
  JobServerFlyRunbookDotenvEncodingTestFixtures.STEP4_RESTORE_BLOCK,
  JobServerFlyRunbookDotenvEncodingTestFixtures.ROTATE_RECOVERY_BLOCK,
] as const;

function _parseConsumedFdOutcome(stdout: string): {
  rc1: number;
  varsIsolated: string;
  rc2: number;
} {
  const match = /^RC1=(\d+) VARS_ISOLATED=(yes|no) RC2=(\d+)$/m.exec(stdout);
  expect(match).not.toBeNull();
  return {
    rc1: Number(match?.[1] ?? "0"),
    varsIsolated: match?.[2] ?? "no",
    rc2: Number(match?.[3] ?? "0"),
  };
}

describe("job-server-fly-runbook.md UTF-8 BOM preservation and consumed pipe FDs", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "UTF-8 BOM byte preservation via 0600 file and pipe /dev/fd/3 in %s",
    (shell) => {
      const bomCases =
        JobServerFlyRunbookDotenvEncodingTestFixtures.RECOVERY_BLOCKS.flatMap(
          (blockInfo) => {
            return (["file", "pipe-fd"] as const).map((inputMode) => {
              return { ...blockInfo, inputMode };
            });
          },
        );

      it.each(bomCases)(
        "preserves leading UTF-8 BOM bytes via $inputMode in $blockLabel without leaks",
        ({ query, kind, inputMode }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const run =
            JobServerFlyRunbookDotenvEncodingTestFixtures.prepareRecoveryRun({
              tempDirs,
              extraEnv:
                JobServerFlyRunbookDotenvEncodingTestFixtures.BASE_RECOVERY_ENV,
              kind,
              secretNames: ["AVA_JOB_SERVER_SECRET"],
            });
          const bomFile =
            JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
              tempDirs,
              name: "bom-prior.secret",
              value: BOM_SECRET_BYTES,
            });
          const histFile =
            shell === "zsh"
              ? join(
                  DeployScriptsTestFixtures.createTempDir(tempDirs),
                  "zsh_history",
                )
              : undefined;
          const { code, stdinLine } = makeRunbookSnippetFromPriorFile({
            blockCode: block.code,
            filePath: bomFile,
            inputMode,
          });

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: `${stdinLine}\n`,
            traceOuter: true,
            interactiveHistFile: histFile,
          });

          expect(result.status).toBe(0);
          const expectedLine = Buffer.concat([
            Buffer.from("AVA_JOB_SERVER_SECRET="),
            BOM_BYTES,
            Buffer.from(`${BOM_SUFFIX}\n`),
          ]);
          const expectedPayload =
            kind === undefined
              ? Buffer.concat([expectedLine, expectedLine])
              : expectedLine;
          expect(
            Buffer.compare(readFileSync(run.payloadLog), expectedPayload),
          ).toBe(0);
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectZeroSecretLeaks({
            tokens: [
              "bomSecret",
              JobServerFlyRunbookDotenvEncodingTestFixtures.EXPANSION_SENTINEL,
            ],
            stdout: result.stdout,
            stderr: result.stderr,
            argvLog: run.argvLog,
            tmpDir: run.tmpDir,
            histFile,
            keepSnapshotDir: kind !== undefined,
          });
        },
      );
    },
  );

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "consumed pipe /dev/fd/3 and subshell variable isolation in %s",
    (shell) => {
      it.each(ISOLATION_BLOCKS)(
        "fails closed on consumed pipe /dev/fd/3 and keeps prior variables isolated in $blockLabel",
        ({ query, kind }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const run =
            JobServerFlyRunbookDotenvEncodingTestFixtures.prepareRecoveryRun({
              tempDirs,
              extraEnv:
                JobServerFlyRunbookDotenvEncodingTestFixtures.BASE_RECOVERY_ENV,
              kind,
              secretNames: ["AVA_JOB_SERVER_SECRET"],
            });
          const badFile =
            JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
              tempDirs,
              name: "bad-quote.secret",
              value: "bad'quote",
            });
          const code = [
            `exec 3< <(cat "${badFile}")`,
            block.code,
            "rc1=$?",
            'if [ -z "${prior_file+x}" ] && [ -z "${prior_secret_file+x}" ]; then',
            '  vars_isolated="yes"',
            "else",
            '  vars_isolated="no"',
            "fi",
            block.code,
            "rc2=$?",
            'printf "RC1=%s VARS_ISOLATED=%s RC2=%s\\n" "$rc1" "$vars_isolated" "$rc2"',
          ].join("\n");

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: "/dev/fd/3\n/dev/fd/3\n",
            traceOuter: true,
          });

          expect(result.status).toBe(0);
          const outcome = _parseConsumedFdOutcome(result.stdout);
          expect(outcome.rc1).toBeGreaterThan(0);
          expect(outcome.varsIsolated).toBe("yes");
          expect(outcome.rc2).toBeGreaterThan(0);
          expect(result.stderr).toContain("single quotes");
          expect(result.stderr).toContain("non-empty");
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectNoSecretMutations(
            {
              argvLog: run.argvLog,
              expectZeroCalls: kind === undefined,
            },
          );
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectZeroSecretLeaks({
            tokens: ["bad'quote"],
            stdout: result.stdout,
            stderr: result.stderr,
            argvLog: run.argvLog,
            tmpDir: run.tmpDir,
            keepSnapshotDir: kind !== undefined,
          });
        },
      );
    },
  );
});
