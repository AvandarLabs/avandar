/** Behavioral tests for Fly runbook env loading, reset, and comments. */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { createDeployCheckoutFixture } = DeployScriptsTestFixtures;

const STEPS_HEADING = "Steps per environment";
const STALE_STAGING_OPERATOR_ENV = {
  ENVIRONMENT: "production",
  SUPABASE_PROJECT_REF: "staging-ref",
  SUPABASE_URL: "https://staging.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_staging",
  FLY_ORG: "staging-org",
  MACHINE_ID: "staging-mach",
  EXPECTED_COMMIT: "0123456789abcdef0123456789abcdef01234567",
  VERIFIED_SHA: "0123456789abcdef0123456789abcdef01234567",
};

function _step2LoadBlock(): { heading: string; step: string; code: string } {
  return JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
    heading: STEPS_HEADING,
    step: "2.",
    contains: "load-deploy-env.sh",
  });
}

function _writeRawEnv(
  options: Readonly<{
    dir: string;
    fileName: string;
    tokenLine: string;
  }>,
): void {
  const lines = [
    ...Object.entries(DeployScriptsTestFixtures.FLY_ENV).map(
      ([name, value]) => {
        return `${name}=${value}`;
      },
    ),
    options.tokenLine,
  ];
  writeFileSync(join(options.dir, options.fileName), `${lines.join("\n")}\n`);
}

function _runInteractiveZsh(
  options: Readonly<{
    cwd: string;
    code: string;
    env?: Readonly<Record<string, string>>;
  }>,
): { status: number; stdout: string; stderr: string } {
  const bin = JobServerFlyRunbookTestFixtures.getShellBinaryFromPaths({
    shell: "zsh",
  });
  if (bin === undefined) {
    throw new Error("zsh binary not found on PATH or default system paths.");
  }
  const result = spawnSync(bin, ["-f", "-i", "-c", options.code], {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { PATH: process.env.PATH ?? "", NO_COLOR: "1", ...options.env },
  });
  if (result.error !== undefined || result.status === null) {
    throw new Error(
      `Failed to spawn zsh: ${result.error?.message ?? result.signal ?? "unknown"}`,
    );
  }
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

describe("job-server-fly-runbook.md env loader and shell portability", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "Step 2 env loading in %s",
    (shell) => {
      it("clears inherited Fly auth overrides when the env file omits FLY_API_TOKEN", () => {
        const block = _step2LoadBlock();
        const fixture = createDeployCheckoutFixture({ tempDirs });
        DeployScriptsTestFixtures.writeEnvFile({
          dir: fixture.rootDir,
          fileName: ".env.job-server.staging",
          values: DeployScriptsTestFixtures.FLY_ENV,
        });
        const probeCode = [
          block.code,
          'printf "api=%s access=%s file=%s app=%s\\n" "${FLY_API_TOKEN-unset}" "${FLY_ACCESS_TOKEN-unset}" "${FLYCTL_INTERNAL_ACCESS_TOKEN_FILE-unset}" "$FLY_APP_NAME"',
        ].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code: probeCode,
          env: {
            ENVIRONMENT: "staging",
            FLY_ACCESS_TOKEN: "leaked",
            FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/leaked",
            FLY_API_TOKEN: "leaked",
          },
        });

        expect(result.status).toBe(0);
        expect(result.stdout.trim().split("\n").at(-1)).toBe(
          "api=unset access=unset file=unset app=example-job-server",
        );
      });

      it("loads a quoted two-word FLY_API_TOKEN under outer set -x without leaking", () => {
        const block = _step2LoadBlock();
        const fixture = createDeployCheckoutFixture({ tempDirs });
        _writeRawEnv({
          dir: fixture.rootDir,
          fileName: ".env.job-server.staging",
          tokenLine: 'FLY_API_TOKEN="FlyV1 synthetic-step2-token"',
        });
        const probeFile = join(
          DeployScriptsTestFixtures.createTempDir(tempDirs),
          "probe.txt",
        );
        const code = [
          block.code,
          "set +x",
          `printf 'app=%s\\ntoken=%s\\n' "\${FLY_APP_NAME-unset}" "\${FLY_API_TOKEN-unset}" > "${probeFile}"`,
        ].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code,
          traceOuter: true,
          env: { ENVIRONMENT: "staging" },
        });

        expect(result.status).toBe(0);
        expect(readFileSync(probeFile, "utf8")).toBe(
          "app=example-job-server\ntoken=FlyV1 synthetic-step2-token\n",
        );
        expect(result.stdout).not.toContain("FlyV1");
        expect(result.stdout).not.toContain("synthetic-step2-token");
        expect(result.stderr).not.toContain("FlyV1");
        expect(result.stderr).not.toContain("synthetic-step2-token");
      });

      it("exits non-zero without leaking or partial vars on malformed unquoted token under outer set -x", () => {
        const block = _step2LoadBlock();
        const fixture = createDeployCheckoutFixture({ tempDirs });
        _writeRawEnv({
          dir: fixture.rootDir,
          fileName: ".env.job-server.staging",
          tokenLine: "FLY_API_TOKEN=FlyV1 synthetic-step2-leak",
        });
        const probeFile = join(
          DeployScriptsTestFixtures.createTempDir(tempDirs),
          "probe.txt",
        );
        const code = [
          "rc=0",
          "{",
          block.code,
          "} || rc=$?",
          "set +x",
          `printf 'app=%s\\ntoken=%s\\n' "\${FLY_APP_NAME-unset}" "\${FLY_API_TOKEN-unset}" > "${probeFile}"`,
          'exit "$rc"',
        ].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code,
          traceOuter: true,
          env: {
            ENVIRONMENT: "staging",
            FLY_APP_NAME: "stale-app",
            FLY_API_TOKEN: "stale-token",
          },
        });

        expect(result.status).toBeGreaterThan(0);
        expect(readFileSync(probeFile, "utf8")).toBe(
          "app=unset\ntoken=unset\n",
        );
        expect(result.stdout).not.toContain("FlyV1");
        expect(result.stdout).not.toContain("synthetic-step2-leak");
        expect(result.stderr).not.toContain("FlyV1");
        expect(result.stderr).not.toContain("synthetic-step2-leak");
      });
    },
  );

  describe("stale staging shell isolation on production load", () => {
    it.each([
      {
        label: "Step 4 Fly secrets import without production SUPABASE_URL",
        stepQuery: {
          heading: STEPS_HEADING,
          step: "4.",
          contains: "job-server-secrets",
        },
        stdin: "SYNTHETIC_SB_KEY\nSYNTHETIC_JOB_SECRET\n",
      },
      {
        label:
          "Step 7 edge secrets set without production SUPABASE_PROJECT_REF",
        stepQuery: {
          heading: STEPS_HEADING,
          step: "7.",
          contains: "job-server-edge-secrets",
        },
        stdin: "SYNTHETIC_JOB_SECRET\n",
      },
    ])(
      "fails non-zero before invoking CLIs for $label",
      ({ stepQuery, stdin }) => {
        const step2Block = _step2LoadBlock();
        const targetBlock =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(stepQuery);
        const fixture = createDeployCheckoutFixture({ tempDirs });
        DeployScriptsTestFixtures.writeEnvFile({
          dir: fixture.rootDir,
          fileName: ".env.job-server.production",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_APP_NAME: "example-job-server-prod",
          },
        });
        const cli = JobServerFlyRunbookTestFixtures.installRecordingClis({
          tempDirs,
        });
        const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: STALE_STAGING_OPERATOR_ENV,
        });
        const code = [step2Block.code, targetBlock.code].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code,
          env,
          stdin,
        });

        expect(result.status).toBeGreaterThan(0);
        expect(existsSync(cli.argvLog)).toBe(false);
      },
    );
  });

  describe("inline # comment portability", () => {
    it("omits trailing inline # comments from every fenced bash block", () => {
      const offendingLines =
        JobServerFlyRunbookTestFixtures.extractRunbookBashBlocks()
          .flatMap((block) => {
            return block.code.split("\n");
          })
          .filter((line) => {
            return /(?:^|\s)#/.test(line) && !/^\s*#!/.test(line);
          });

      expect(offendingLines).toEqual([]);
    });

    it.runIf(JobServerFlyRunbookTestFixtures.HAS_ZSH)(
      "executes Step 2 environment setup and Step 4 secret generator in interactive zsh",
      () => {
        const step2CopyBlock =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
            heading: STEPS_HEADING,
            step: "2.",
            contains: "ENVIRONMENT=staging",
          });
        const step4RandBlock =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
            heading: STEPS_HEADING,
            step: "4.",
            contains: "openssl rand -hex 32",
          });
        const workDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
        writeFileSync(
          join(workDir, ".env.job-server.deploy.example"),
          "FLY_APP_NAME=example\n",
        );
        const histDir = DeployScriptsTestFixtures.createTempDir(tempDirs);

        const step2Result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "zsh",
          cwd: workDir,
          code: step2CopyBlock.code,
          interactiveHistFile: join(histDir, "step2.hist"),
        });
        expect(step2Result.status).toBe(0);
        expect(existsSync(join(workDir, ".env.job-server.staging"))).toBe(true);
        expect(step2Result.stderr).not.toContain("command not found");

        const step4Result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "zsh",
          cwd: workDir,
          code: step4RandBlock.code,
          interactiveHistFile: join(histDir, "step4.hist"),
        });
        expect(step4Result.status).toBe(0);
        expect(step4Result.stdout).toMatch(/[0-9a-f]{64}/);
      },
    );

    it.runIf(JobServerFlyRunbookTestFixtures.HAS_ZSH)(
      "loads staging env cleanly via relative dot-source and Step 2 block in interactive zsh -f -i -c",
      () => {
        const block = _step2LoadBlock();
        const fixture = createDeployCheckoutFixture({ tempDirs });
        DeployScriptsTestFixtures.writeEnvFile({
          dir: fixture.rootDir,
          fileName: ".env.job-server.staging",
          values: DeployScriptsTestFixtures.FLY_ENV,
        });
        const snippets = [
          [
            ". apps/job-server/deploy/load-deploy-env.sh --reset-operator-env staging",
            'printf "app=%s\\n" "$FLY_APP_NAME"',
          ].join("\n"),
          [
            "ENVIRONMENT=staging",
            block.code,
            'printf "app=%s\\n" "$FLY_APP_NAME"',
          ].join("\n"),
        ];

        snippets.forEach((code) => {
          const result = _runInteractiveZsh({ cwd: fixture.rootDir, code });
          expect(result.status).toBe(0);
          expect(result.stdout.trim().split("\n").at(-1)).toBe(
            "app=example-job-server",
          );
          expect(result.stderr.toLowerCase()).not.toContain(
            "no such file or directory",
          );
          expect(result.stderr.trim()).toBe("");
        });
      },
    );

    it("returns non-zero, restores shell options, and cleans up scratch state when output.sh is missing", () => {
      const isolatedDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      copyFileSync(
        join(DeployScriptsTestFixtures.DEPLOY_DIR, "load-deploy-env.sh"),
        join(isolatedDir, "load-deploy-env.sh"),
      );
      const probeFile = join(
        DeployScriptsTestFixtures.createTempDir(tempDirs),
        "probe.txt",
      );
      const code = [
        "set +a; rc=0; . ./load-deploy-env.sh staging || rc=$?; opts=$-; set +x",
        'vars="$(compgen -v _ava_ || true)"; fn="$(declare -F _ava_validate_env_file || true)"',
        `printf 'rc=%s\\nopts=%s\\nvars=%s\\nfn=%s\\n' "$rc" "$opts" "$vars" "$fn" > "${probeFile}"`,
        'exit "$rc"',
      ].join("\n");
      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: isolatedDir,
        code,
        traceOuter: true,
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("load-deploy-env");
      expect(result.stderr).not.toContain("command not found");
      const probe = readFileSync(probeFile, "utf8");
      expect(probe).toMatch(/^rc=1\nopts=.*x.*\nvars=\nfn=\n$/);
      expect(probe).not.toMatch(/^opts=.*a.*$/m);
    });
  });
});
