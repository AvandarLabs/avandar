/** Behavioral tests for job server deploy Fly token quoting and leak guards. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const LOAD_ENV_SCRIPT = join(
  DeployScriptsTestFixtures.DEPLOY_DIR,
  "load-deploy-env.sh",
);

function _buildFakeFlyEnv(
  options: Readonly<{
    fakeFly: ReturnType<typeof DeployScriptsTestFixtures.createFakeFly>;
    extra?: Readonly<Record<string, string>>;
  }>,
): Record<string, string> {
  return {
    PATH: `${options.fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
    FAKE_FLY_LOG: options.fakeFly.logPath,
    FAKE_FLY_TOKEN_LOG: options.fakeFly.tokenLogPath,
    FAKE_FLY_CONFIG_COPY: options.fakeFly.configCopyPath,
    ...options.extra,
  };
}

function _writeRawEnvFile(
  options: Readonly<{
    dir: string;
    fileName: string;
    tokenLine: string;
  }>,
): string {
  const envFile = join(options.dir, options.fileName);
  const lines = [
    ...Object.entries(DeployScriptsTestFixtures.FLY_ENV).map(
      ([name, value]) => {
        return `${name}=${value}`;
      },
    ),
    options.tokenLine,
  ];
  writeFileSync(envFile, `${lines.join("\n")}\n`);
  return envFile;
}

describe("deploy-job-server.sh token quoting", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe.each(["staging", "production"])(
    "FLY_API_TOKEN handling for %s",
    (environment) => {
      it.each([
        {
          form: "double-quoted",
          tokenLine: 'FLY_API_TOKEN="FlyV1 synthetic-secret-part2"',
        },
        {
          form: "single-quoted",
          tokenLine: "FLY_API_TOKEN='FlyV1 synthetic-secret-part2'",
        },
        {
          form: "backslash-escaped",
          tokenLine: "FLY_API_TOKEN=FlyV1\\ synthetic-secret-part2",
        },
      ])(
        "passes $form multi-word FLY_API_TOKEN to both fly calls without leaking",
        ({ tokenLine }) => {
          const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
          const envFile = _writeRawEnvFile({
            dir,
            fileName: `.env.job-server.${environment}`,
            tokenLine,
          });
          const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

          const result = DeployScriptsTestFixtures.runDeployScript({
            script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
            args: [environment],
            env: _buildFakeFlyEnv({
              fakeFly,
              extra: { AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile },
            }),
          });

          expect(result.status).toBe(0);
          const flyCalls = readFileSync(fakeFly.logPath, "utf8")
            .trim()
            .split("\n");
          expect(flyCalls).toHaveLength(2);
          expect(flyCalls[0]).toContain("auth whoami");
          expect(flyCalls[1]).toContain("deploy .");

          const tokenLog = readFileSync(fakeFly.tokenLogPath, "utf8")
            .trim()
            .split("\n");
          const expectedState =
            "api=set:FlyV1 synthetic-secret-part2\taccess=unset\ttoken_file=unset\tconfig_dir=unset";
          expect(tokenLog).toEqual([expectedState, expectedState]);
          expect(result.stdout).not.toContain("FlyV1");
          expect(result.stdout).not.toContain("synthetic-secret-part2");
          expect(result.stderr).not.toContain("FlyV1");
          expect(result.stderr).not.toContain("synthetic-secret-part2");
        },
      );

      it("rejects unquoted multi-word FLY_API_TOKEN before invoking fly without leaking", () => {
        const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
        const envFile = _writeRawEnvFile({
          dir,
          fileName: `.env.job-server.${environment}`,
          tokenLine: "FLY_API_TOKEN=FlyV1 synthetic-leaked-fragment",
        });
        const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

        const result = DeployScriptsTestFixtures.runDeployScript({
          script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
          args: [environment],
          env: _buildFakeFlyEnv({
            fakeFly,
            extra: { AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile },
          }),
        });

        expect(result.status).toBe(1);
        expect(existsSync(fakeFly.logPath)).toBe(false);
        expect(result.stderr).toContain("❌");
        expect(result.stderr).toMatch(/quote values.*spaces/i);
        expect(result.stdout).not.toContain("synthetic-leaked-fragment");
        expect(result.stdout).not.toContain("FlyV1");
        expect(result.stderr).not.toContain("synthetic-leaked-fragment");
        expect(result.stderr).not.toContain("FlyV1");
      });
    },
  );

  it("shows a quoted FlyV1 FLY_API_TOKEN placeholder in .env.job-server.deploy.example", () => {
    const examplePath = join(
      DeployScriptsTestFixtures.DEPLOY_DIR,
      "..",
      "..",
      "..",
      ".env.job-server.deploy.example",
    );
    const example = readFileSync(examplePath, "utf8");

    expect(example).toMatch(/^#\s*FLY_API_TOKEN="FlyV1 [^"]+"$/m);
  });

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "load-deploy-env.sh direct sourcing in %s",
    (shell) => {
      it("loads a valid two-word FLY_API_TOKEN under outer set -x without leaking", () => {
        const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
        const envFile = _writeRawEnvFile({
          dir,
          fileName: ".env.job-server.staging",
          tokenLine: 'FLY_API_TOKEN="FlyV1 synthetic-loader-token"',
        });
        const probeFile = join(dir, "probe.txt");
        const code = [
          `. "${LOAD_ENV_SCRIPT}" staging "${envFile}"`,
          "xtrace_after=off",
          'case "$-" in *x*) xtrace_after=on ;; esac',
          "set +x",
          `printf 'xtrace=%s\\napp=%s\\ntoken=%s\\n' "$xtrace_after" "\${FLY_APP_NAME-unset}" "\${FLY_API_TOKEN-unset}" > "${probeFile}"`,
        ].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          code,
          traceOuter: true,
        });

        expect(result.status).toBe(0);
        expect(readFileSync(probeFile, "utf8")).toBe(
          "xtrace=on\napp=example-job-server\ntoken=FlyV1 synthetic-loader-token\n",
        );
        expect(result.stdout).not.toContain("FlyV1");
        expect(result.stdout).not.toContain("synthetic-loader-token");
        expect(result.stderr).not.toContain("FlyV1");
        expect(result.stderr).not.toContain("synthetic-loader-token");
      });

      it("rejects malformed unquoted FLY_API_TOKEN under outer set -x with zero partial settings", () => {
        const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
        const envFile = _writeRawEnvFile({
          dir,
          fileName: ".env.job-server.staging",
          tokenLine: "FLY_API_TOKEN=FlyV1 synthetic-unquoted-leak",
        });
        const probeFile = join(dir, "probe.txt");
        const code = [
          "rc=0",
          `. "${LOAD_ENV_SCRIPT}" staging "${envFile}" || rc=$?`,
          "set +x",
          `printf 'app=%s\\ntoken=%s\\n' "\${FLY_APP_NAME-unset}" "\${FLY_API_TOKEN-unset}" > "${probeFile}"`,
          'exit "$rc"',
        ].join("\n");

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          code,
          traceOuter: true,
          env: {
            FLY_APP_NAME: "stale-app",
            FLY_API_TOKEN: "stale-token",
          },
        });

        expect(result.status).toBeGreaterThan(0);
        expect(readFileSync(probeFile, "utf8")).toBe(
          "app=unset\ntoken=unset\n",
        );
        expect(result.stdout).not.toContain("FlyV1");
        expect(result.stdout).not.toContain("synthetic-unquoted-leak");
        expect(result.stderr).not.toContain("FlyV1");
        expect(result.stderr).not.toContain("synthetic-unquoted-leak");
      });
    },
  );
});
