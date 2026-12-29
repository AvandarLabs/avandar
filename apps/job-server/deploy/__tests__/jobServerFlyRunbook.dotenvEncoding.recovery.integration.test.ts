/**
 * Tests for exact-byte file/FD recovery inputs, invalid-byte rejection,
 * stateful invariance, and `KEY=-` fallback runbook documentation.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createTempDir,
} from "./deployScripts.fixtures";
import {
  buildInvalidPriorInput,
  expectZeroSecretLeaks,
  installStatefulSecretClis,
  prepareRecoveryRun,
  writeRecoverySnapshot,
} from "./jobServerFlyRunbook.dotenvEncoding.fixtures";
import {
  AVAILABLE_SHELLS,
  createRunbookTestEnv,
  findRunbookBashBlock,
  readRunbookMarkdown,
  runShellSnippet,
} from "./jobServerFlyRunbook.fixtures";
import { writePriorSecretFile } from "./jobServerFlyRunbook.recovery.fixtures";

const LITERAL_SECRET = "prior #keep $WORD literal";
const EXPANSION_SENTINEL = "SHOULD_NOT_EXPAND";
const BASE_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
  SUPABASE_PROJECT_REF: "proj-ref-1",
  WORD: EXPANSION_SENTINEL,
};
const STEP4_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "job-server-fly-restore",
};
const STEP7_QUERY = {
  heading: "Steps per environment",
  step: "7.",
  contains: "job-server-edge-restore",
};
const ROTATE_QUERY = {
  heading: "Rotating the shared secret",
  contains: "Prior AVA_JOB_SERVER_SECRET:",
};
const RECOVERY_BLOCKS = [
  {
    blockLabel: "Step 4 Fly restore",
    query: STEP4_QUERY,
    kind: "fly" as const,
  },
  {
    blockLabel: "Step 7 Edge restore",
    query: STEP7_QUERY,
    kind: "edge" as const,
  },
  { blockLabel: "Rotation recovery", query: ROTATE_QUERY, kind: undefined },
];

describe("job-server-fly-runbook.md recovery file/FD inputs and KEY=- docs", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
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
            extraEnv: BASE_ENV,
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
          const stdin = inputMode === "fd" ? "/dev/fd/3\n" : `${secretFile}\n`;

          const result = runShellSnippet({
            shell,
            cwd: run.cwd,
            code,
            env: run.env,
            stdin,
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
      const badInputs = [
        {
          caseLabel: "interior LF",
          value: "line1\nline2",
          leakTokens: ["line1", "line2"],
        },
        {
          caseLabel: "terminal LF",
          value: "termSecret99\n",
          leakTokens: ["termSecret99"],
        },
        {
          caseLabel: "CR",
          value: "crLeft\rcrRight",
          leakTokens: ["crLeft", "crRight"],
        },
        {
          caseLabel: "single quote",
          value: "bad'quote",
          leakTokens: ["bad'quote"],
        },
        {
          caseLabel: "trailing backslash",
          value: "trailing\\",
          leakTokens: ["trailing\\"],
        },
        {
          caseLabel: "NUL byte",
          value: "nulLeft\0nulRight",
          leakTokens: ["nulLeft", "nulRight"],
        },
        {
          caseLabel: "blank path",
          pathMode: "blank" as const,
          leakTokens: [] as string[],
        },
        {
          caseLabel: "missing path",
          pathMode: "missing" as const,
          leakTokens: [] as string[],
        },
        {
          caseLabel: "directory path",
          pathMode: "dir" as const,
          leakTokens: [] as string[],
        },
      ];
      const invalidCases = RECOVERY_BLOCKS.flatMap((blockInfo) => {
        return badInputs.map((bad) => {
          return { ...blockInfo, ...bad };
        });
      });

      it.each(invalidCases)(
        "rejects $caseLabel in $blockLabel pre-write without mutating CLIs or leaking bytes",
        ({ query, kind, value, pathMode, leakTokens }) => {
          const block = findRunbookBashBlock(query);
          const run = prepareRecoveryRun({
            tempDirs,
            extraEnv: BASE_ENV,
            kind,
            secretNames: ["AVA_JOB_SERVER_SECRET"],
          });
          const stdinLine = buildInvalidPriorInput({
            tempDirs,
            value,
            pathMode,
          });

          const result = runShellSnippet({
            shell,
            cwd: run.cwd,
            code: block.code,
            env: run.env,
            stdin: `${stdinLine}\n`,
            traceOuter: true,
          });

          expect(result.status).toBeGreaterThan(0);
          const argvText = existsSync(run.argvLog)
            ? readFileSync(run.argvLog, "utf8")
            : "";
          expect(argvText).not.toContain("secrets import");
          expect(argvText).not.toContain("secrets unset");
          expect(argvText).not.toContain("secrets deploy");
          expect(argvText).not.toContain("secrets set");
          if (kind === undefined) {
            expect(argvText).toBe("");
          }
          leakTokens.forEach((token) => {
            expect(result.stdout).not.toContain(token);
            expect(result.stderr).not.toContain(token);
          });
        },
      );
    },
  );

  describe("stateful invariance and KEY=- fallback documentation", () => {
    const invarianceCases = [
      {
        flow: "Rotation recovery",
        query: ROTATE_QUERY,
        snapshotKeys: [] as string[],
        prefixValues: [] as string[],
      },
      {
        flow: "2-key Step 7 Edge restore (valid key 1, invalid key 2)",
        query: STEP7_QUERY,
        snapshotKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        prefixValues: ["https://prior.fly.dev"],
      },
    ].flatMap((entry) => {
      return [
        { badLabel: "interior LF", value: "line1\nline2" },
        { badLabel: "terminal LF", value: "secret\n" },
        { badLabel: "NUL byte", value: "bad\0byte" },
      ].map((bad) => {
        return { ...entry, ...bad };
      });
    });

    it.each(invarianceCases)(
      "keeps Fly and Supabase states unchanged when $flow rejects $badLabel",
      ({ query, snapshotKeys, prefixValues, value }) => {
        const block = findRunbookBashBlock(query);
        const fixture = createDeployCheckoutFixture({ tempDirs });
        const flyBefore = { AVA_JOB_SERVER_SECRET: "CURRENT_FLY_SECRET" };
        const edgeBefore = {
          AVA_JOB_SERVER_URL: "https://current.fly.dev",
          AVA_JOB_SERVER_SECRET: "CURRENT_EDGE_SECRET",
        };
        const cli = installStatefulSecretClis({
          tempDirs,
          flyState: flyBefore,
          edgeState: edgeBefore,
        });
        const { tmpDir, env } = createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: BASE_ENV,
        });
        if (snapshotKeys.length > 0) {
          writeRecoverySnapshot({
            tmpDir,
            kind: "edge",
            secretNames: snapshotKeys,
          });
        }
        const stdin = [...prefixValues, value]
          .map((item, idx) => {
            return `${writePriorSecretFile({ tempDirs, name: `inv-${idx}.secret`, value: item })}\n`;
          })
          .join("");

        const result = runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
          stdin,
        });

        expect(result.status).toBeGreaterThan(0);
        expect(existsSync(cli.argvLog)).toBe(false);
        expect(JSON.parse(readFileSync(cli.flyStatePath, "utf8"))).toEqual(
          flyBefore,
        );
        expect(JSON.parse(readFileSync(cli.edgeStatePath, "utf8"))).toEqual(
          edgeBefore,
        );
      },
    );

    it("documents piped/redirected stdin, 64 KiB cap, strings.TrimSpace, and Fly Dashboard/API fallback", () => {
      const markdown = readRunbookMarkdown();

      expect(markdown).not.toMatch(/raw stdin|raw bytes on stdin/i);
      const fallbackSections = markdown.split("fly secrets set ").slice(1);
      expect(fallbackSections.length).toBeGreaterThanOrEqual(2);
      fallbackSections.forEach((section) => {
        const chunk = section.slice(0, 700).replace(/\s+/g, " ");
        expect(chunk).toMatch(/piped or redirected stdin/i);
        expect(chunk).toMatch(/64 KiB/i);
        expect(chunk).toMatch(/strings\.TrimSpace/);
        expect(chunk).toMatch(/Fly Dashboard|Fly Machines Secrets API/i);
      });
    });
  });
});
