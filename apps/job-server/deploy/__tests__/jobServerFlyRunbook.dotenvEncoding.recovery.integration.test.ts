/**
 * Tests for exact-byte file/FD recovery inputs, invalid-byte rejection,
 * stateful invariance, and fail-closed fallback runbook documentation.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTempDir } from "./deployScripts.fixtures";
import {
  BASE_RECOVERY_ENV,
  buildInvalidPriorInput,
  EXPANSION_SENTINEL,
  expectNoSecretMutations,
  expectZeroSecretLeaks,
  makeRunbookSnippetFromPriorFile,
  prepareRecoveryRun,
  prepareStatefulInvarianceRun,
  RECOVERY_BLOCKS,
  ROTATE_RECOVERY_BLOCK,
  STEP7_RESTORE_BLOCK,
} from "./jobServerFlyRunbook.dotenvEncoding.fixtures";
import {
  AVAILABLE_SHELLS,
  findRunbookBashBlock,
  readRunbookMarkdown,
  runShellSnippet,
} from "./jobServerFlyRunbook.fixtures";
import { writePriorSecretFile } from "./jobServerFlyRunbook.recovery.fixtures";

const LITERAL_SECRET = "prior #keep $WORD literal";
const INVALID_UTF8_BYTES = Buffer.from([0xff, 0xfe]);
const BARE_BOM_BYTES = Buffer.from([0xef, 0xbb, 0xbf]);

type ValueSpec = [string, string | Buffer, string[]];

const SHARED_BAD_SPECS: readonly ValueSpec[] = [
  ["interior LF", "line1\nline2", ["line1", "line2"]],
  ["terminal LF", "termSecret99\n", ["termSecret99"]],
  ["NUL byte", "nulLeft\0nulRight", ["nulLeft", "nulRight"]],
];

const EXTRA_FILE_VALUE_SPECS: readonly ValueSpec[] = [
  ["CR", "crLeft\rcrRight", ["crLeft", "crRight"]],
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
      leakTokens: [] as string[],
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

const RECOVERY_PROSE_SECTIONS = [
  {
    label: "Step 4 Fly restore",
    startMarker: "**Undo / restore Fly secrets:**",
    dashboardPatterns: [/Fly Dashboard/i],
  },
  {
    label: "Step 7 Edge restore",
    startMarker: "**Undo / restore edge secrets",
    dashboardPatterns: [/Supabase Dashboard/i, /Edge Functions.*Secrets/i],
  },
  {
    label: "Rotation recovery",
    startMarker:
      "If either `fly secrets import` or `supabase secrets set` fails",
    dashboardPatterns: [
      /Fly Dashboard/i,
      /Supabase Dashboard/i,
      /Edge Functions.*Secrets/i,
    ],
  },
];

const REQUIRED_PROSE_PATTERNS: readonly RegExp[] = [
  /umask 077/i,
  /trailing newline/i,
  /UTF-8 BOM/i,
  /rm -f/,
  /(?:never|do not) reuse[^\n.]*\/dev\/fd\//i,
  /empty\/EOF/i,
  /consumed descriptor/i,
  /before any Fly or Supabase write/i,
  /`'`|single quote/i,
  /trailing `\\`|trailing backslash/i,
  /line breaks/i,
  /fresh source/i,
  /coordinated secret replacement/i,
  /do not assume any UI or API preserves arbitrary binary bytes/i,
  /NUL bytes/i,
  /invalid UTF-8/i,
  /UTF-8 process environment strings/i,
  /Deno\.env\.get/,
  /neither Dashboard nor API can be relied on to restore raw NUL bytes or invalid UTF-8 bytes verbatim/i,
  /reacquire a verified valid UTF-8 original/i,
];

function _extractSectionBeforeFence(
  options: Readonly<{ markdown: string; startMarker: string }>,
): string {
  const startIdx = options.markdown.indexOf(options.startMarker);
  expect(startIdx).toBeGreaterThanOrEqual(0);
  const tail = options.markdown.slice(startIdx);
  const fenceIdx = tail.indexOf("```bash");
  expect(fenceIdx).toBeGreaterThan(0);
  return tail.slice(0, fenceIdx).replace(/\s+/g, " ");
}

describe("job-server-fly-runbook.md recovery file/FD inputs and fallback docs", () => {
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

  describe.each(AVAILABLE_SHELLS)(
    "valid 0600 file and /dev/fd/3 inputs in %s",
    (shell) => {
      const validCases = RECOVERY_BLOCKS.flatMap((blockInfo) => {
        return (["file", "fd"] as const).map((inputMode) => {
          return { ...blockInfo, inputMode };
        });
      });

      it.each(validCases)(
        "preserves literal hash and shell-var tokens via $inputMode in $blockLabel without leaks",
        ({ query, kind, inputMode }) => {
          const block = findRunbookBashBlock(query);
          const run = prepareRecoveryRun({
            tempDirs,
            extraEnv: BASE_RECOVERY_ENV,
            kind,
            secretNames: ["AVA_JOB_SERVER_SECRET"],
          });
          const secretFile = writePriorSecretFile({
            tempDirs,
            name: "prior.secret",
            value: LITERAL_SECRET,
          });
          const histFile =
            shell === "zsh"
              ? join(createTempDir(tempDirs), "zsh_history")
              : undefined;
          const code =
            inputMode === "fd"
              ? `exec 3< "${secretFile}"\n${block.code}`
              : block.code;

          const result = runShellSnippet({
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
          expectZeroSecretLeaks({
            tokens: [LITERAL_SECRET, EXPANSION_SENTINEL],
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
    "fail-closed rejection of invalid bytes and paths in %s",
    (shell) => {
      const invalidCases = RECOVERY_BLOCKS.flatMap((blockInfo) => {
        return BAD_INPUTS.map((bad) => {
          return {
            ...blockInfo,
            value: undefined,
            pathMode: undefined,
            ...bad,
          };
        });
      });

      it.each(invalidCases)(
        "rejects $caseLabel via $inputMode in $blockLabel pre-write without mutating CLIs or leaking bytes",
        ({ query, kind, value, pathMode, leakTokens, inputMode }) => {
          const block = findRunbookBashBlock(query);
          const run = prepareRecoveryRun({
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

          const result = runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin: `${stdinLine}\n`,
            traceOuter: true,
          });

          expect(result.status).toBeGreaterThan(0);
          expect(result.stdout).toBe("");
          expectNoSecretMutations({
            argvLog: run.argvLog,
            expectZeroCalls: kind === undefined,
          });
          expectZeroSecretLeaks({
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

  describe.each(AVAILABLE_SHELLS)("stateful invariance in %s", (shell) => {
    const invarianceCases = [
      {
        flow: "Rotation recovery",
        query: ROTATE_RECOVERY_BLOCK.query,
        snapshotKeys: [] as string[],
        prefixValues: [] as string[],
      },
      {
        flow: "2-key Step 7 Edge restore (valid key 1, invalid key 2)",
        query: STEP7_RESTORE_BLOCK.query,
        snapshotKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        prefixValues: ["https://prior.fly.dev"],
      },
    ].flatMap((entry) => {
      return INVARIANCE_BAD_SPECS.flatMap(([caseLabel, value, leakTokens]) => {
        return (["file", "pipe-fd"] as const).map((inputMode) => {
          return { ...entry, caseLabel, value, leakTokens, inputMode };
        });
      });
    });

    it.each(invarianceCases)(
      "keeps Fly and Supabase states unchanged when $flow rejects $caseLabel via $inputMode",
      ({ query, snapshotKeys, prefixValues, value, leakTokens, inputMode }) => {
        const block = findRunbookBashBlock(query);
        const run = prepareStatefulInvarianceRun({
          tempDirs,
          extraEnv: BASE_RECOVERY_ENV,
          snapshotKeys,
        });
        const prefixLines = prefixValues.map((item, idx) => {
          return writePriorSecretFile({
            tempDirs,
            name: `inv-prefix-${idx}.secret`,
            value: item,
          });
        });
        const badFile = writePriorSecretFile({
          tempDirs,
          name: "inv-bad.secret",
          value,
        });
        const { code, stdinLine } = makeRunbookSnippetFromPriorFile({
          blockCode: block.code,
          filePath: badFile,
          inputMode,
        });

        const result = runShellSnippet({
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
        expectZeroSecretLeaks({
          tokens: leakTokens,
          stdout: result.stdout,
          stderr: result.stderr,
          argvLog: run.argvLog,
          tmpDir: run.tmpDir,
          keepSnapshotDir: snapshotKeys.length > 0,
        });
      },
    );
  });

  describe("fail-closed recovery fallback documentation", () => {
    it("omits inline fly secrets set =- fallbacks, raw-stdin claims, and subshell variables in prose", () => {
      const markdown = readRunbookMarkdown();
      const proseOnly = markdown.replace(/```[\s\S]*?```/g, "");

      expect(markdown).not.toMatch(/fly secrets set\b[^\n]*=-/);
      expect(markdown).not.toMatch(/raw stdin|raw bytes on stdin/i);
      expect(proseOnly).not.toMatch(/\$prior_file\b|\$prior_secret_file\b/);
    });

    it.each(RECOVERY_PROSE_SECTIONS)(
      "documents BOM/FD hygiene and separates valid UTF-8 vs malformed fallback guidance in $label",
      ({ startMarker, dashboardPatterns }) => {
        const chunk = _extractSectionBeforeFence({
          markdown: readRunbookMarkdown(),
          startMarker,
        });

        [...REQUIRED_PROSE_PATTERNS, ...dashboardPatterns].forEach(
          (pattern) => {
            expect(chunk).toMatch(pattern);
          },
        );
      },
    );
  });
});
