/**
 * Tests for exact-byte file/FD recovery inputs, invalid-byte rejection,
 * and stateful invariance in Fly runbook recovery blocks.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookDotenvEncodingTestFixtures } from "./JobServerFlyRunbookDotenvEncodingTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const {
  buildInvalidPriorInput,
  makeRunbookSnippetFromPriorFile,
  prepareStatefulInvarianceRun,
  BASE_RECOVERY_ENV,
} = JobServerFlyRunbookDotenvEncodingTestFixtures;

const LITERAL_SECRET = "prior #keep $WORD literal";
const INVALID_UTF8_BYTES = Buffer.from([0xff, 0xfe]);
const BARE_BOM_BYTES = Buffer.from([0xef, 0xbb, 0xbf]);

type ValueSpec = [string, string | Buffer, string[]];

const SHARED_BAD_SPECS: readonly ValueSpec[] = [
  ["interior LF", "line1\nline2", ["line1", "line2"]],
  ["terminal LF", "termSecret99\n", ["termSecret99"]],
  ["CR", "crLeft\rcrRight", ["crLeft", "crRight"]],
  ["CRLF", "crlfLeft\r\ncrlfRight", ["crlfLeft", "crlfRight"]],
  ["NUL byte", "nulLeft\0nulRight", ["nulLeft", "nulRight"]],
];

const EXTRA_FILE_VALUE_SPECS: readonly ValueSpec[] = [
  ["single quote", "bad'quote", ["bad'quote"]],
  ["trailing backslash", "trailing\\", ["trailing\\"]],
];

const DUAL_MODE_BAD_SPECS: readonly ValueSpec[] = [
  ["invalid UTF-8", INVALID_UTF8_BYTES, ["\ufffd"]],
  ["empty / EOF", "", []],
  ["bare BOM-only", BARE_BOM_BYTES, ["\ufeff"]],
];

const PATH_MODES = ["blank", "missing", "dir"] as const;
const BAD_INPUTS = [
  ...[...SHARED_BAD_SPECS, ...EXTRA_FILE_VALUE_SPECS].map(
    ([caseLabel, value, leakTokens]) => {
      return { caseLabel, value, leakTokens, inputMode: "file" as const };
    },
  ),
  ...PATH_MODES.map((pathMode) => {
    return {
      caseLabel: `${pathMode} path`,
      pathMode,
      leakTokens: [],
      inputMode: "file" as const,
    };
  }),
  ...DUAL_MODE_BAD_SPECS.flatMap(([caseLabel, value, leakTokens]) => {
    return (["file", "pipe-fd"] as const).map((inputMode) => {
      return { caseLabel, value, leakTokens, inputMode };
    });
  }),
];

const INVARIANCE_BAD_SPECS = [...SHARED_BAD_SPECS, ...DUAL_MODE_BAD_SPECS];

describe("job-server-fly-runbook.md recovery file/FD inputs and invariance", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
    // Yield so Vitest flushes worker RPC updates between sync spawns.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "valid 0600 file and /dev/fd/3 inputs in %s",
    (shell) => {
      const validCases =
        JobServerFlyRunbookDotenvEncodingTestFixtures.RECOVERY_BLOCKS.flatMap(
          (blockInfo) => {
            return (["file", "fd"] as const).map((inputMode) => {
              return { ...blockInfo, inputMode };
            });
          },
        );

      it.each(validCases)(
        "preserves literal hash and shell-var tokens via $inputMode in $blockLabel without leaks",
        ({ query, kind, inputMode }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const run =
            JobServerFlyRunbookDotenvEncodingTestFixtures.prepareRecoveryRun({
              tempDirs,
              extraEnv: BASE_RECOVERY_ENV,
              kind,
              secretNames: ["AVA_JOB_SERVER_SECRET"],
            });
          const secretFile =
            JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
              tempDirs,
              name: "prior.secret",
              value: LITERAL_SECRET,
            });
          const histFile =
            shell === "zsh"
              ? join(
                  DeployScriptsTestFixtures.createTempDir(tempDirs),
                  "zsh_history",
                )
              : undefined;
          const code =
            inputMode === "fd"
              ? `exec 3< "${secretFile}"\n${block.code}`
              : block.code;

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: inputMode === "fd" ? "/dev/fd/3\n" : `${secretFile}\n`,
            traceOuter: true,
            interactiveHistFile: histFile,
          });

          expect(result.status).toBe(0);
          const decoded = readFileSync(run.payloadLog, "utf8")
            .trim()
            .split("\n");
          expect(
            decoded.filter((line) => {
              return line === `AVA_JOB_SERVER_SECRET=${LITERAL_SECRET}`;
            }),
          ).toHaveLength(kind === undefined ? 2 : 1);
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectZeroSecretLeaks({
            tokens: [
              LITERAL_SECRET,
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
    "fail-closed rejection of invalid bytes and paths in %s",
    (shell) => {
      const invalidCases =
        JobServerFlyRunbookDotenvEncodingTestFixtures.RECOVERY_BLOCKS.flatMap(
          (blockInfo) => {
            return BAD_INPUTS.map((bad) => {
              return {
                ...blockInfo,
                value: undefined,
                pathMode: undefined,
                ...bad,
              };
            });
          },
        );

      it.each(invalidCases)(
        "rejects $caseLabel via $inputMode in $blockLabel pre-write without mutating CLIs or leaking bytes",
        ({ query, kind, value, pathMode, leakTokens, inputMode }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const run =
            JobServerFlyRunbookDotenvEncodingTestFixtures.prepareRecoveryRun({
              tempDirs,
              extraEnv: BASE_RECOVERY_ENV,
              kind,
              secretNames: ["AVA_JOB_SERVER_SECRET"],
            });
          const rawInputPath = buildInvalidPriorInput({
            tempDirs,
            value,
            pathMode,
          });
          const { code, stdinLine } = makeRunbookSnippetFromPriorFile({
            blockCode: block.code,
            filePath: rawInputPath,
            inputMode,
          });

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: `${stdinLine}\n`,
            traceOuter: true,
          });

          expect(result.status).toBeGreaterThan(0);
          expect(result.stdout).toBe("");
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectNoSecretMutations(
            {
              argvLog: run.argvLog,
              expectZeroCalls: kind === undefined,
            },
          );
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectZeroSecretLeaks({
            tokens: leakTokens,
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

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "stateful invariance in %s",
    (shell) => {
      const invarianceCases = [
        {
          flow: "Rotation recovery",
          query:
            JobServerFlyRunbookDotenvEncodingTestFixtures.ROTATE_RECOVERY_BLOCK
              .query,
          snapshotKeys: [],
          prefixValues: [],
        },
        {
          flow: "2-key Step 7 Edge restore (valid key 1, invalid key 2)",
          query:
            JobServerFlyRunbookDotenvEncodingTestFixtures.STEP7_RESTORE_BLOCK
              .query,
          snapshotKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
          prefixValues: ["https://prior.fly.dev"],
        },
      ].flatMap((entry) => {
        return INVARIANCE_BAD_SPECS.flatMap(
          ([caseLabel, value, leakTokens]) => {
            return (["file", "pipe-fd"] as const).map((inputMode) => {
              return { ...entry, caseLabel, value, leakTokens, inputMode };
            });
          },
        );
      });

      it.each(invarianceCases)(
        "keeps Fly and Supabase states unchanged when $flow rejects $caseLabel via $inputMode",
        ({
          query,
          snapshotKeys,
          prefixValues,
          value,
          leakTokens,
          inputMode,
        }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const run = prepareStatefulInvarianceRun({
            tempDirs,
            extraEnv: BASE_RECOVERY_ENV,
            snapshotKeys,
          });
          const prefixLines = prefixValues.map((item, idx) => {
            return JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile(
              {
                tempDirs,
                name: `inv-prefix-${idx}.secret`,
                value: item,
              },
            );
          });
          const badFile =
            JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
              tempDirs,
              name: "inv-bad.secret",
              value,
            });
          const { code, stdinLine } = makeRunbookSnippetFromPriorFile({
            blockCode: block.code,
            filePath: badFile,
            inputMode,
          });

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: `${[...prefixLines, stdinLine].join("\n")}\n`,
          });

          expect(result.status).toBeGreaterThan(0);
          expect(result.stdout).toBe("");
          expect(existsSync(run.argvLog)).toBe(false);
          expect(JSON.parse(readFileSync(run.flyStatePath, "utf8"))).toEqual(
            run.flyBefore,
          );
          expect(JSON.parse(readFileSync(run.edgeStatePath, "utf8"))).toEqual(
            run.edgeBefore,
          );
          JobServerFlyRunbookDotenvEncodingTestFixtures.expectZeroSecretLeaks({
            tokens: leakTokens,
            stdout: result.stdout,
            stderr: result.stderr,
            argvLog: run.argvLog,
            tmpDir: run.tmpDir,
            keepSnapshotDir: snapshotKeys.length > 0,
          });
        },
      );
    },
  );
});
