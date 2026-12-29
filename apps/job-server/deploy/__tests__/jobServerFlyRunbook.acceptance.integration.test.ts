/** Behavioral tests for Fly runbook acceptance, provenance, and maintenance. */
import { readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { makeFlyMachineStatusJsonFromOptions, installAcceptanceClis } =
  JobServerFlyRunbookRecoveryTestFixtures;
const { createDeployCheckoutFixture } = DeployScriptsTestFixtures;

const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER_SHA = "fedcba9876543210fedcba9876543210fedcba98";
const DIRTY_SHA = `${CLEAN_SHA}-dirty`;
const VALID_DIGEST = `sha256:${"a".repeat(64)}`;
const BASE_ENV = {
  FLY_APP_NAME: "example-job-server",
  MACHINE_ID: "mach-01",
  SUPABASE_PROJECT_REF: "proj-ref-1",
  CYCLE_START_UTC: "2026-12-29T07:50:00Z",
};

function _buildImageShowEntry(
  options: Readonly<{ rev: string; digest?: string }>,
): Record<string, string> {
  return {
    MachineID: "mach-01",
    Registry: "registry.fly.io",
    Repository: "example-job-server",
    Tag: "deployment-01",
    Version: "1",
    Digest: options.digest ?? VALID_DIGEST,
    Labels: JSON.stringify({
      "org.opencontainers.image.revision": options.rev,
    }),
  };
}

describe("job-server-fly-runbook.md acceptance, provenance, and maintenance", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("Step 8 finite machine status and logs acceptance check", () => {
    const cleanIdleLog = [
      JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
        JSON.stringify({ level: 30, msg: "Server listening." }),
      ),
      JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
        JSON.stringify({ level: 30, msg: "Shutting down.", reason: "idle" }),
      ),
    ].join("\n");
    const acceptQuery = {
      heading: "Steps per environment",
      step: "8.",
      contains: "fly logs --app",
    };

    it("passes on a clean stopped idle cycle with omitempty zero/false fields", () => {
      const block =
        JobServerFlyRunbookTestFixtures.findRunbookBashBlock(acceptQuery);
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const cli = installAcceptanceClis({
        tempDirs,
        machineStatusJson: makeFlyMachineStatusJsonFromOptions(),
        logsStream: `${cleanIdleLog}\n`,
      });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
      });

      expect(result.status).toBe(0);
    });

    describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
      "negative acceptance checks in %s",
      (shell) => {
        it.each([
          {
            label: "failed claimNext before idle exit 0",
            statusJson: makeFlyMachineStatusJsonFromOptions(),
            logsStream: [
              JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
                JSON.stringify({ level: 50, msg: "Claiming a job failed." }),
              ),
              JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
                JSON.stringify({
                  level: 30,
                  msg: "Shutting down.",
                  reason: "idle",
                }),
              ),
            ].join("\n"),
          },
          {
            label: "HTTP close failure during idle shutdown",
            statusJson: makeFlyMachineStatusJsonFromOptions(),
            logsStream: [
              JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
                JSON.stringify({
                  level: 30,
                  msg: "Shutting down.",
                  reason: "idle",
                }),
              ),
              JobServerFlyRunbookRecoveryTestFixtures.prettyFlyLogEntry(
                JSON.stringify({
                  level: 50,
                  msg: "Closing the HTTP server failed during shutdown.",
                }),
              ),
            ].join("\n"),
          },
          {
            label: "non-zero machine exit_code",
            statusJson: makeFlyMachineStatusJsonFromOptions({ exitCode: 1 }),
            logsStream: cleanIdleLog,
          },
          {
            label: "oom_killed exit event",
            statusJson: makeFlyMachineStatusJsonFromOptions({
              oomKilled: true,
            }),
            logsStream: cleanIdleLog,
          },
          {
            label: "unexpected restart_count > 0",
            statusJson: makeFlyMachineStatusJsonFromOptions({
              restartCount: 1,
            }),
            logsStream: cleanIdleLog,
          },
        ])("fails non-zero on $label", ({ statusJson, logsStream }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(acceptQuery);
          const fixture = createDeployCheckoutFixture({ tempDirs });
          const cli = installAcceptanceClis({
            tempDirs,
            machineStatusJson: statusJson,
            logsStream: `${logsStream}\n`,
          });
          const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: fixture.rootDir,
            code: block.code,
            env,
          });

          expect(result.status).toBeGreaterThan(0);
        });
      },
    );
  });

  it("includes --no-tail on every verification fly logs command in runbook bash blocks", () => {
    const flyLogLines =
      JobServerFlyRunbookTestFixtures.extractRunbookBashBlocks()
        .flatMap((block) => {
          return block.code.split("\n");
        })
        .filter((line) => {
          return /^\s*fly logs\b/.test(line);
        });

    expect(flyLogLines.length).toBeGreaterThan(0);
    flyLogLines.forEach((line) => {
      expect(line).toContain("--no-tail");
    });
  });

  describe("maintenance pause and resume", () => {
    it("unsets AVA_JOB_SERVER_URL, cordons before stopping with 60s wait, and verifies cordoned state", () => {
      expect(JobServerFlyRunbookTestFixtures.readRunbookMarkdown()).not.toMatch(
        /point away/i,
      );

      const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
        heading: "Pausing the job server",
        contains: "fly machine cordon",
      });
      const cli = installAcceptanceClis({
        tempDirs,
        machineStatusJson: makeFlyMachineStatusJsonFromOptions({
          state: "stopped",
          cordoned: true,
        }),
      });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        code: block.code,
        env,
      });

      expect(result.status).toBe(0);
      const calls = readFileSync(cli.argvLog, "utf8").trim().split("\n");
      const cordonIdx = calls.findIndex((line) => {
        return line.includes("fly machine cordon mach-01");
      });
      const stopIdx = calls.findIndex((line) => {
        return (
          line.includes("fly machine stop mach-01") &&
          line.includes("--wait-timeout 60s")
        );
      });
      expect(calls).toContain(
        "supabase secrets unset --project-ref proj-ref-1 AVA_JOB_SERVER_URL",
      );
      expect(cordonIdx).toBeGreaterThanOrEqual(0);
      expect(stopIdx).toBeGreaterThan(cordonIdx);
    });

    it.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
      "uncordons the machine before restoring AVA_JOB_SERVER_URL and probing /healthz in %s",
      (shell) => {
        const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
          heading: "Pausing the job server",
          contains: "fly machine uncordon",
        });
        const cli = installAcceptanceClis({ tempDirs });
        const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: BASE_ENV,
        });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          code: block.code,
          env,
        });

        expect(result.status).toBe(0);
        const calls = readFileSync(cli.argvLog, "utf8").trim().split("\n");
        const uncordonIdx = calls.findIndex((line) => {
          return line.includes("fly machine uncordon mach-01");
        });
        const curlIdx = calls.findIndex((line) => {
          return line.includes("curl") && line.includes("/healthz");
        });
        expect(uncordonIdx).toBeGreaterThanOrEqual(0);
        expect(curlIdx).toBeGreaterThan(uncordonIdx);
      },
    );
  });

  describe("deployed image provenance check", () => {
    const provenanceQuery = {
      heading: "Steps per environment",
      step: "6.",
      contains: "fly image show",
    };

    it.each([
      { shape: "array", singleObject: false, rev: CLEAN_SHA, expectedRc: 0 },
      { shape: "array", singleObject: false, rev: DIRTY_SHA, expectedRc: 1 },
      {
        shape: "single-object",
        singleObject: true,
        rev: CLEAN_SHA,
        expectedRc: 0,
      },
      {
        shape: "single-object",
        singleObject: true,
        rev: DIRTY_SHA,
        expectedRc: 1,
      },
    ])(
      "parses JSON-encoded Labels from $shape fly image show output (rev=$rev -> exit $expectedRc)",
      ({ singleObject, rev, expectedRc }) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(provenanceQuery);
        const fixture = createDeployCheckoutFixture({ tempDirs });
        const entry = _buildImageShowEntry({ rev });
        const cli = installAcceptanceClis({
          tempDirs,
          imageShowJson: JSON.stringify(singleObject ? entry : [entry]),
        });
        const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: {
            FLY_APP_NAME: "example-job-server",
            EXPECTED_COMMIT: CLEAN_SHA,
            ...(singleObject ? { MACHINE_ID: "mach-01" } : {}),
          },
        });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
        });

        if (expectedRc === 0) {
          expect(result.status).toBe(0);
          expect(result.stdout).toContain(CLEAN_SHA);
          expect(result.stdout).toContain(
            `registry.fly.io/example-job-server@${VALID_DIGEST}`,
          );
        } else {
          expect(result.status).toBeGreaterThan(0);
        }
      },
    );

    it.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
      "fails non-zero in %s when an unexported shell-local EXPECTED_COMMIT mismatches image revision",
      (shell) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(provenanceQuery);
        const fixture = createDeployCheckoutFixture({ tempDirs });
        const entry = _buildImageShowEntry({ rev: CLEAN_SHA });
        const cli = installAcceptanceClis({
          tempDirs,
          imageShowJson: JSON.stringify([entry]),
        });
        const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: { FLY_APP_NAME: "example-job-server" },
        });
        const code = [`EXPECTED_COMMIT="${OTHER_SHA}"`, block.code].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code,
          env,
        });

        expect(result.status).toBeGreaterThan(0);
      },
    );

    it.each([
      { label: "empty Digest", digest: "" },
      { label: "short Digest", digest: "sha256:abc123" },
    ])("fails non-zero on $label", ({ digest }) => {
      const block =
        JobServerFlyRunbookTestFixtures.findRunbookBashBlock(provenanceQuery);
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const entry = _buildImageShowEntry({ rev: CLEAN_SHA, digest });
      const cli = installAcceptanceClis({
        tempDirs,
        imageShowJson: JSON.stringify([entry]),
      });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: {
          FLY_APP_NAME: "example-job-server",
          EXPECTED_COMMIT: CLEAN_SHA,
        },
      });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
    });
  });
});
