/** Behavioral tests for Fly runbook acceptance, provenance, and maintenance. */
import { readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  AVAILABLE_SHELLS,
  createRunbookTestEnv,
  extractRunbookBashBlocks,
  findRunbookBashBlock,
  readRunbookMarkdown,
  runShellSnippet,
} from "./jobServerFlyRunbook.fixtures";
import {
  buildFlyMachineStatus,
  installAcceptanceClis,
  prettyFlyLogEntry,
} from "./jobServerFlyRunbook.recovery.fixtures";

const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";
const DIRTY_SHA = `${CLEAN_SHA}-dirty`;
const BASE_ENV = {
  FLY_APP_NAME: "example-job-server",
  MACHINE_ID: "mach-01",
  SUPABASE_PROJECT_REF: "proj-ref-1",
};

describe("job-server-fly-runbook.md acceptance, provenance, and maintenance", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("Step 8 finite machine status and logs acceptance check", () => {
    const cleanIdleLog = [
      prettyFlyLogEntry(
        JSON.stringify({ level: 30, msg: "Server listening." }),
      ),
      prettyFlyLogEntry(
        JSON.stringify({ level: 30, msg: "Shutting down.", reason: "idle" }),
      ),
    ].join("\n");
    const acceptQuery = {
      heading: "Steps per environment",
      step: "8.",
      contains: "fly logs --app",
    };

    it("passes on a clean stopped idle cycle with omitempty zero/false fields", () => {
      const block = findRunbookBashBlock(acceptQuery);
      const cli = installAcceptanceClis({
        tempDirs,
        machineStatusJson: buildFlyMachineStatus(),
        logsStream: `${cleanIdleLog}\n`,
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });

      const result = runShellSnippet({ shell: "bash", code: block.code, env });

      expect(result.status).toBe(0);
    });

    describe.each(AVAILABLE_SHELLS)(
      "negative acceptance checks in %s",
      (shell) => {
        it.each([
          {
            label: "failed claimNext before idle exit 0",
            statusJson: buildFlyMachineStatus(),
            logsStream: [
              prettyFlyLogEntry(
                JSON.stringify({ level: 50, msg: "Claiming a job failed." }),
              ),
              prettyFlyLogEntry(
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
            statusJson: buildFlyMachineStatus(),
            logsStream: [
              prettyFlyLogEntry(
                JSON.stringify({
                  level: 30,
                  msg: "Shutting down.",
                  reason: "idle",
                }),
              ),
              prettyFlyLogEntry(
                JSON.stringify({
                  level: 50,
                  msg: "Closing the HTTP server failed during shutdown.",
                }),
              ),
            ].join("\n"),
          },
          {
            label: "non-zero machine exit_code",
            statusJson: buildFlyMachineStatus({ exitCode: 1 }),
            logsStream: cleanIdleLog,
          },
          {
            label: "oom_killed exit event",
            statusJson: buildFlyMachineStatus({ oomKilled: true }),
            logsStream: cleanIdleLog,
          },
          {
            label: "unexpected restart_count > 0",
            statusJson: buildFlyMachineStatus({ restartCount: 1 }),
            logsStream: cleanIdleLog,
          },
        ])("fails non-zero on $label", ({ statusJson, logsStream }) => {
          const block = findRunbookBashBlock(acceptQuery);
          const cli = installAcceptanceClis({
            tempDirs,
            machineStatusJson: statusJson,
            logsStream: `${logsStream}\n`,
          });
          const { env } = createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });

          const result = runShellSnippet({ shell, code: block.code, env });

          expect(result.status).toBeGreaterThan(0);
        });
      },
    );
  });

  it("includes --no-tail on every verification fly logs command in runbook bash blocks", () => {
    const flyLogLines = extractRunbookBashBlocks()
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
      expect(readRunbookMarkdown()).not.toMatch(/point away/i);

      const block = findRunbookBashBlock({
        heading: "Pausing the job server",
        contains: "fly machine cordon",
      });
      const cli = installAcceptanceClis({
        tempDirs,
        machineStatusJson: buildFlyMachineStatus({
          state: "stopped",
          cordoned: true,
        }),
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });

      const result = runShellSnippet({ shell: "bash", code: block.code, env });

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

    it.each(AVAILABLE_SHELLS)(
      "uncordons the machine before restoring AVA_JOB_SERVER_URL and probing /healthz in %s",
      (shell) => {
        const block = findRunbookBashBlock({
          heading: "Pausing the job server",
          contains: "fly machine uncordon",
        });
        const cli = installAcceptanceClis({ tempDirs });
        const { env } = createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: BASE_ENV,
        });

        const result = runShellSnippet({ shell, code: block.code, env });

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
        const block = findRunbookBashBlock({
          heading: "Steps per environment",
          step: "6.",
          contains: "fly image show",
        });
        const entry = {
          MachineID: "mach-01",
          Registry: "registry.fly.io",
          Repository: "example-job-server",
          Tag: "deployment-01",
          Version: "1",
          Digest: "sha256:abc123",
          Labels: JSON.stringify({
            "org.opencontainers.image.revision": rev,
          }),
        };
        const cli = installAcceptanceClis({
          tempDirs,
          imageShowJson: JSON.stringify(singleObject ? entry : [entry]),
        });
        const { env } = createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: {
            FLY_APP_NAME: "example-job-server",
            EXPECTED_COMMIT: CLEAN_SHA,
            ...(singleObject ? { MACHINE_ID: "mach-01" } : {}),
          },
        });

        const result = runShellSnippet({
          shell: "bash",
          code: block.code,
          env,
        });

        if (expectedRc === 0) {
          expect(result.status).toBe(0);
          expect(result.stdout).toContain(CLEAN_SHA);
        } else {
          expect(result.status).toBeGreaterThan(0);
        }
      },
    );
  });
});
