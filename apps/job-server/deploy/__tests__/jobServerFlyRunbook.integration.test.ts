/** Behavioral tests for Fly runbook setup, secret entry, and CI blocks. */
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createFakeFly,
  createTempDir,
  FLY_ENV,
  writeEnvFile,
} from "./deployScripts.fixtures";
import {
  AVAILABLE_SHELLS,
  createRunbookTestEnv,
  findRunbookBashBlock,
  installRecordingClis,
  resolveShellBinary,
  runShellSnippet,
  writeMockCli,
} from "./jobServerFlyRunbook.fixtures";

const SB_SECRET_SENTINEL = "SYNTHETIC_SB_SECRET_9001";
const JOB_SECRET_SENTINEL = "SYNTHETIC_JOB_SECRET_9002";
const USER_JWT_SENTINEL = "SYNTHETIC_USER_JWT_9003";
const ALL_SENTINELS = [
  SB_SECRET_SENTINEL,
  JOB_SECRET_SENTINEL,
  USER_JWT_SENTINEL,
];

type SentinelLeakCheckOptions = {
  stdout: string;
  stderr: string;
  argvLog: string;
  tmpDir: string;
  histFile?: string;
};

function _expectNoSentinelsLeaked(
  options: Readonly<SentinelLeakCheckOptions>,
): void {
  const argvText = existsSync(options.argvLog)
    ? readFileSync(options.argvLog, "utf8")
    : "";
  const histText =
    options.histFile !== undefined && existsSync(options.histFile)
      ? readFileSync(options.histFile, "utf8")
      : "";
  ALL_SENTINELS.forEach((sentinel) => {
    expect(options.stdout).not.toContain(sentinel);
    expect(options.stderr).not.toContain(sentinel);
    expect(argvText).not.toContain(sentinel);
    expect(histText).not.toContain(sentinel);
  });
  expect(readdirSync(options.tmpDir)).toEqual([]);
}

const STEPS_HEADING = "Steps per environment";
const CURL_WAKE_ARGV = ["-H @", "-H Content-Type: application/json", "-d {}"];
const STEP3_ENV = {
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
};
const SECRET_ENTRY_ENV = {
  FLY_APP_NAME: "example-job-server",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_PROJECT_REF: "proj-ref-1",
};

function _stepQuery(
  options: Readonly<{ step: string; contains: string }>,
): { heading: string; step: string; contains: string } {
  return { heading: STEPS_HEADING, ...options };
}

describe("job-server-fly-runbook.md setup, secrets, and CI", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("Step 3 org-scoped Fly app check", () => {
    const runStep3 = (
      cliOptions: Readonly<{
        flyAppsListOutput?: string;
        flyAppsListExitCode?: number;
      }>,
    ) => {
      const block = findRunbookBashBlock(
        _stepQuery({ step: "3.", contains: "fly apps list --org" }),
      );
      const cli = installRecordingClis({ tempDirs, ...cliOptions });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: STEP3_ENV,
      });
      return {
        cli,
        result: runShellSnippet({ shell: "bash", code: block.code, env }),
      };
    };

    it("halts without creating an app when fly apps list --org fails", () => {
      const { cli, result } = runStep3({ flyAppsListExitCode: 1 });

      expect(result.status).toBeGreaterThan(0);
      const calls = readFileSync(cli.argvLog, "utf8");
      expect(calls).toContain("fly apps list --org example-org --quiet");
      expect(calls).not.toContain("fly apps create");
    });

    it("halts without creating an app when FLY_APP_NAME already exists in the org", () => {
      const { cli, result } = runStep3({
        flyAppsListOutput: "other-app\\nexample-job-server\\n",
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain("fly status --app example-job-server");
      expect(readFileSync(cli.argvLog, "utf8")).not.toContain(
        "fly apps create",
      );
    });

    it("creates the app and checks fly status when the org listing omits FLY_APP_NAME", () => {
      const { cli, result } = runStep3({
        flyAppsListOutput: "example-job-server-other\\n",
      });

      expect(result.status).toBe(0);
      const calls = readFileSync(cli.argvLog, "utf8").trim().split("\n");
      expect(calls).toEqual([
        "fly apps list --org example-org --quiet",
        "fly apps create example-job-server --org example-org",
        "fly status --app example-job-server",
      ]);
    });
  });

  describe.each(AVAILABLE_SHELLS)(
    "Step 2 env loading in %s",
    (shell) => {
      it("clears inherited Fly auth overrides when the env file omits FLY_API_TOKEN", () => {
        const block = findRunbookBashBlock(
          _stepQuery({
            step: "2.",
            contains: "FLYCTL_INTERNAL_ACCESS_TOKEN_FILE",
          }),
        );
        const workDir = createTempDir(tempDirs);
        writeEnvFile({
          dir: workDir,
          fileName: ".env.job-server.staging",
          values: FLY_ENV,
        });
        const probeCode = [
          block.code,
          'printf "api=%s access=%s file=%s app=%s\\n" "${FLY_API_TOKEN-unset}" "${FLY_ACCESS_TOKEN-unset}" "${FLYCTL_INTERNAL_ACCESS_TOKEN_FILE-unset}" "$FLY_APP_NAME"',
        ].join("\n");

        const result = runShellSnippet({
          shell,
          cwd: workDir,
          code: probeCode,
          env: {
            ENVIRONMENT: "staging",
            FLY_ACCESS_TOKEN: "leaked",
            FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/leaked",
            FLY_API_TOKEN: "leaked",
          },
        });

        expect(result.status).toBe(0);
        expect(result.stdout.trim()).toBe(
          "api=unset access=unset file=unset app=example-job-server",
        );
      });
    },
  );

  describe.each([
    {
      name: "Step 4 Fly secrets import",
      query: _stepQuery({ step: "4.", contains: "SB_SECRET_KEY=" }),
      stdin: `${SB_SECRET_SENTINEL}\n${JOB_SECRET_SENTINEL}\n`,
      blankStdin: "   \n   \n",
      expectedPayload: [SB_SECRET_SENTINEL, JOB_SECRET_SENTINEL],
      expectedArgvSnippets: [
        "fly secrets import --app example-job-server --stage",
      ],
    },
    {
      name: "Step 7 pre-config 503 wake curl",
      query: _stepQuery({ step: "7.", contains: "functions/v1/jobs/wake" }),
      stdin: `${USER_JWT_SENTINEL}\n`,
      blankStdin: "  \t \n",
      expectedPayload: [`Authorization: Bearer ${USER_JWT_SENTINEL}`],
      expectedArgvSnippets: CURL_WAKE_ARGV,
    },
    {
      name: "Step 7 edge secrets set",
      query: _stepQuery({ step: "7.", contains: "AVA_JOB_SERVER_URL=https://" }),
      stdin: `${JOB_SECRET_SENTINEL}\n`,
      blankStdin: "\n",
      expectedPayload: [`AVA_JOB_SERVER_SECRET=${JOB_SECRET_SENTINEL}`],
      expectedArgvSnippets: [
        "supabase secrets set --project-ref proj-ref-1 --env-file",
      ],
    },
    {
      name: "Step 8b cold wake curl",
      query: _stepQuery({ step: "8.", contains: "%{http_code} %{time_total}s" }),
      stdin: `${USER_JWT_SENTINEL}\n`,
      blankStdin: "   \n",
      expectedPayload: [`Authorization: Bearer ${USER_JWT_SENTINEL}`],
      expectedArgvSnippets: CURL_WAKE_ARGV,
    },
    {
      name: "Rotating shared secret",
      query: {
        heading: "Rotating the shared secret",
        contains: "New AVA_JOB_SERVER_SECRET:",
      },
      stdin: `${JOB_SECRET_SENTINEL}\n`,
      blankStdin: " \t \n",
      expectedPayload: [`AVA_JOB_SERVER_SECRET=${JOB_SECRET_SENTINEL}`],
      expectedArgvSnippets: [
        "fly secrets import --app example-job-server",
        "supabase secrets set --project-ref proj-ref-1 --env-file",
      ],
    },
  ])(
    "secret entry isolation for $name",
    ({ query, stdin, blankStdin, expectedPayload, expectedArgvSnippets }) => {
      it.each(
        AVAILABLE_SHELLS.flatMap((shell) => {
          return [
            { shell, exitCode: 0 },
            { shell, exitCode: 1 },
          ];
        }),
      )(
        "passes secrets off argv without leaking to $shell trace, HISTFILE, or TMPDIR (exit $exitCode)",
        ({ shell, exitCode }) => {
          const block = findRunbookBashBlock(query);
          const cli = installRecordingClis({ tempDirs, exitCode });
          const histDir = createTempDir(tempDirs);
          const histFile =
            shell === "zsh" ? join(histDir, "zsh_history") : undefined;
          const { tmpDir, env } = createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: SECRET_ENTRY_ENV,
          });

          const result = runShellSnippet({
            shell,
            code: block.code,
            env,
            stdin,
            traceOuter: true,
            interactiveHistFile: histFile,
          });

          expect(result.status).toBe(exitCode);
          const payload = readFileSync(cli.payloadLog, "utf8");
          expectedPayload.forEach((snippet) => {
            expect(payload).toContain(snippet);
          });
          if (exitCode === 0) {
            const argvText = readFileSync(cli.argvLog, "utf8");
            expectedArgvSnippets.forEach((snippet) => {
              expect(argvText).toContain(snippet);
            });
          }
          _expectNoSentinelsLeaked({
            stdout: result.stdout,
            stderr: result.stderr,
            argvLog: cli.argvLog,
            tmpDir,
            histFile,
          });
        },
      );

      it.each(AVAILABLE_SHELLS)(
        "rejects blank or whitespace-only input in %s before invoking CLIs",
        (shell) => {
          const block = findRunbookBashBlock(query);
          const cli = installRecordingClis({ tempDirs, exitCode: 0 });
          const { tmpDir, env } = createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: SECRET_ENTRY_ENV,
          });

          const result = runShellSnippet({
            shell,
            code: block.code,
            env,
            stdin: blankStdin,
            traceOuter: true,
          });

          expect(result.status).toBeGreaterThan(0);
          expect(existsSync(cli.argvLog)).toBe(false);
          expect(readdirSync(tmpDir)).toEqual([]);
        },
      );
    },
  );

  it("runs the CI temp-file block outside repo root with a two-word token without leaking", () => {
    const block = findRunbookBashBlock({
      heading: "Deploying from CI (optional)",
      contains: "AVA_JOB_SERVER_DEPLOY_ENV_FILE",
    });
    const fixture = createDeployCheckoutFixture({ tempDirs, gitCommit: true });
    const fakeFly = createFakeFly({ tempDirs });
    const { tmpDir, env } = createRunbookTestEnv({
      tempDirs,
      binDir: fakeFly.fakeBin,
      extra: {
        ENVIRONMENT: "staging",
        ...FLY_ENV,
        FLY_API_TOKEN: "FlyV1 synthetic-ci-token",
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    const result = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
      traceOuter: true,
    });

    expect(result.status).toBe(0);
    const targetMatch = /Reading the Fly target from ([^\n]+)/.exec(
      result.stderr,
    );
    expect(targetMatch).not.toBeNull();
    const envPath = targetMatch?.[1]?.trim() ?? "";
    expect(basename(envPath)).toBe(".env.job-server.staging");
    expect(envPath.startsWith(fixture.rootDir)).toBe(false);
    expect(existsSync(envPath)).toBe(false);
    expect(readdirSync(tmpDir)).toEqual([]);

    const tokenLog = readFileSync(fakeFly.tokenLogPath, "utf8")
      .trim()
      .split("\n");
    const expectedState =
      "api=set:FlyV1 synthetic-ci-token\taccess=unset\ttoken_file=unset\tconfig_dir=unset";
    expect(tokenLog).toEqual([expectedState, expectedState]);
    expect(result.stdout).not.toContain("FlyV1");
    expect(result.stdout).not.toContain("synthetic-ci-token");
    expect(result.stderr).not.toContain("FlyV1");
    expect(result.stderr).not.toContain("synthetic-ci-token");
  });

  describe("shell runner portability", () => {
    const zshOpts = { shell: "zsh" as const, fallbackPaths: [] as const };

    it("returns undefined when zsh is absent from PATH and fallbackPaths", () => {
      const emptyDir = createTempDir(tempDirs);
      const found = resolveShellBinary({ ...zshOpts, pathEnv: emptyDir });
      expect(found).toBeUndefined();
    });

    it("returns the executable zsh path when present on PATH", () => {
      const binDir = createTempDir(tempDirs);
      writeMockCli({ binDir, name: "zsh", scriptBody: "#!/bin/sh\nexit 0\n" });
      const found = resolveShellBinary({ ...zshOpts, pathEnv: binDir });
      expect(found).toBe(join(binDir, "zsh"));
    });

    it("throws on spawn error instead of returning status null", () => {
      const missing = join(createTempDir(tempDirs), "missing-zsh");
      expect(() => {
        runShellSnippet({ shell: "zsh", shellBinary: missing, code: "exit 0" });
      }).toThrow(/failed to spawn|not found/i);
    });

    it("returns the numeric exit status for a real non-zero shell exit", () => {
      expect(runShellSnippet({ shell: "bash", code: "exit 7" }).status).toBe(7);
    });
  });
});
