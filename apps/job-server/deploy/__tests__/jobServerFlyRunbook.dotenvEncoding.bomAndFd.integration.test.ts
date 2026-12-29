/**
 * Tests for leading UTF-8 BOM byte preservation, consumed pipe `/dev/fd/3`
 * handling, and subshell variable isolation in Fly runbook recovery blocks.
 */
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTempDir } from "./deployScripts.fixtures";
import {
  BASE_RECOVERY_ENV,
  EXPANSION_SENTINEL,
  expectNoSecretMutations,
  expectZeroSecretLeaks,
  makeRunbookSnippetFromPriorFile,
  prepareRecoveryRun,
  RECOVERY_BLOCKS,
  ROTATE_RECOVERY_BLOCK,
  STEP4_RESTORE_BLOCK,
} from "./jobServerFlyRunbook.dotenvEncoding.fixtures";
import {
  AVAILABLE_SHELLS,
  findRunbookBashBlock,
  runShellSnippet,
} from "./jobServerFlyRunbook.fixtures";
import { writePriorSecretFile } from "./jobServerFlyRunbook.recovery.fixtures";

const BOM_BYTES = Buffer.from([0xef, 0xbb, 0xbf]);
const BOM_SUFFIX = "bomSecret #keep $WORD";
const BOM_SECRET_BYTES = Buffer.concat([BOM_BYTES, Buffer.from(BOM_SUFFIX)]);
const ISOLATION_BLOCKS = [STEP4_RESTORE_BLOCK, ROTATE_RECOVERY_BLOCK] as const;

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

  describe.each(AVAILABLE_SHELLS)(
    "UTF-8 BOM byte preservation via 0600 file and pipe /dev/fd/3 in %s",
    (shell) => {
      const bomCases = RECOVERY_BLOCKS.flatMap((blockInfo) => {
        return (["file", "pipe-fd"] as const).map((inputMode) => {
          return { ...blockInfo, inputMode };
        });
      });

      it.each(bomCases)(
        "preserves leading UTF-8 BOM bytes via $inputMode in $blockLabel without leaks",
        ({ query, kind, inputMode }) => {
          const block = findRunbookBashBlock(query);
          const run = prepareRecoveryRun({
            tempDirs,
            extraEnv: BASE_RECOVERY_ENV,
            kind,
            secretNames: ["AVA_JOB_SERVER_SECRET"],
          });
          const bomFile = writePriorSecretFile({
            tempDirs,
            name: "bom-prior.secret",
            value: BOM_SECRET_BYTES,
          });
          const histFile =
            shell === "zsh"
              ? join(createTempDir(tempDirs), "zsh_history")
              : undefined;
          const { code, stdinLine } = makeRunbookSnippetFromPriorFile({
            blockCode: block.code,
            filePath: bomFile,
            inputMode,
          });

          const result = runShellSnippet({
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
          expectZeroSecretLeaks({
            tokens: ["bomSecret", EXPANSION_SENTINEL],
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

  describe.each(AVAILABLE_SHELLS)(
    "consumed pipe /dev/fd/3 and subshell variable isolation in %s",
    (shell) => {
      it.each(ISOLATION_BLOCKS)(
        "fails closed on consumed pipe /dev/fd/3 and keeps prior variables isolated in $blockLabel",
        ({ query, kind }) => {
          const block = findRunbookBashBlock(query);
          const run = prepareRecoveryRun({
            tempDirs,
            extraEnv: BASE_RECOVERY_ENV,
            kind,
            secretNames: ["AVA_JOB_SERVER_SECRET"],
          });
          const badFile = writePriorSecretFile({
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

          const result = runShellSnippet({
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
          expectNoSecretMutations({
            argvLog: run.argvLog,
            expectZeroCalls: kind === undefined,
          });
          expectZeroSecretLeaks({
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
