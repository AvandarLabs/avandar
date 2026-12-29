/** Behavioral tests for the job server Fly deploy script. */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";

describe("deploy-job-server.sh", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it.each([["-h"], ["--help"]])(
    "prints help for %s naming env file and deploy commands without calling fly",
    (flag) => {
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
        args: [flag],
        env: {
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Usage:/);
      expect(result.stdout).toContain(".env.job-server.<environment>");
      expect(result.stdout).toContain("pnpm deploy:job-server staging");
      expect(result.stdout).toContain("pnpm deploy:job-server production");
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each([
    [[]],
    [[""]],
    [["demo"]],
    [["staging", "extra"]],
    [["staging", "--help"]],
    [["--help", "staging"]],
    [["-h", "production"]],
    [["--help", "--help"]],
  ])(
    "refuses invalid arguments %j with exit code 2 without invoking fly",
    (args) => {
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
        args,
        env: {
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/Usage:/);
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each(["staging", "production"])(
    "fails with a recovery hint when the %s env file is missing without invoking fly",
    (environment) => {
      const emptyDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
        args: [environment],
        env: {
          AVA_JOB_SERVER_DEPLOY_ENV_FILE: join(
            emptyDir,
            `.env.job-server.${environment}`,
          ),
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("❌");
      expect(result.stderr).toMatch(
        /\n {2}⚠️ .*\.env\.job-server\.deploy\.example/,
      );
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  describe.each(["staging", "production"])(
    "pre-fly validation for %s",
    (environment) => {
      it.each([
        {
          label: "a missing variable",
          values: {
            FLY_PRIMARY_REGION: "iad",
            FLY_VM_SIZE: "shared-cpu-1x",
            FLY_VM_MEMORY: "512mb",
            JOB_SERVER_IDLE_EXIT_MS: "300000",
          },
          expectedVariable: "FLY_APP_NAME",
        },
        {
          label: "a malformed FLY_APP_NAME",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_APP_NAME: "Bad App",
          },
          expectedVariable: "FLY_APP_NAME",
        },
        {
          label: "an out-of-bounds JOB_SERVER_IDLE_EXIT_MS",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            JOB_SERVER_IDLE_EXIT_MS: "2147483648",
          },
          expectedVariable: "JOB_SERVER_IDLE_EXIT_MS",
        },
        {
          label: "FLY_VM_SIZE 512mb",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_VM_SIZE: "512mb",
          },
          expectedVariable: "FLY_VM_SIZE",
        },
        {
          label: "FLY_VM_SIZE shared-cpu-0x",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_VM_SIZE: "shared-cpu-0x",
          },
          expectedVariable: "FLY_VM_SIZE",
        },
        {
          label: "trailing-hyphen FLY_APP_NAME",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_APP_NAME: "bad-trailing-",
          },
          expectedVariable: "FLY_APP_NAME",
        },
        {
          label: "64-character FLY_APP_NAME",
          values: {
            ...DeployScriptsTestFixtures.FLY_ENV,
            FLY_APP_NAME: "a".repeat(64),
          },
          expectedVariable: "FLY_APP_NAME",
        },
      ])(
        "rejects $label before invoking fly",
        ({ values, expectedVariable }) => {
          const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
          const envFile = DeployScriptsTestFixtures.writeEnvFile({
            dir,
            fileName: `.env.job-server.${environment}`,
            values,
          });
          const fakeFly = DeployScriptsTestFixtures.createFakeFly({
            tempDirs,
            authExitCode: 1,
          });

          const result = DeployScriptsTestFixtures.runDeployScript({
            script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
            args: [environment],
            env: {
              AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
              PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
              FAKE_FLY_LOG: fakeFly.logPath,
              FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
              FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
            },
          });

          expect(result.status).toBe(1);
          expect(result.stderr).toContain("❌");
          expect(result.stderr).toContain(expectedVariable);
          expect(existsSync(fakeFly.logPath)).toBe(false);
        },
      );
    },
  );

  it("ignores conflicting inherited config vars and does not leak inherited FLY_API_TOKEN", () => {
    const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const fileEnv = {
      FLY_APP_NAME: "example-job-server-staging",
      FLY_PRIMARY_REGION: "iad",
      FLY_VM_SIZE: "shared-cpu-1x",
      FLY_VM_MEMORY: "512mb",
      JOB_SERVER_IDLE_EXIT_MS: "300000",
    };
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: fileEnv,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        FLY_APP_NAME: "inherited-other-app",
        FLY_PRIMARY_REGION: "ord",
        FLY_VM_SIZE: "performance-2x",
        FLY_VM_MEMORY: "4gb",
        JOB_SERVER_IDLE_EXIT_MS: "900000",
        FLY_API_TOKEN: "synthetic-inherited-token",
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("--app example-job-server-staging");
    expect(flyCalls).not.toContain("inherited-other-app");

    const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
    expect(renderedConfig).toContain('app = "example-job-server-staging"');
    expect(renderedConfig).toContain('primary_region = "iad"');
    expect(renderedConfig).toContain('size = "shared-cpu-1x"');
    expect(renderedConfig).toContain('memory = "512mb"');
    expect(renderedConfig).toContain('JOB_SERVER_IDLE_EXIT_MS = "300000"');

    const tokenLog = readFileSync(fakeFly.tokenLogPath, "utf8")
      .trim()
      .split("\n");
    expect(tokenLog.length).toBeGreaterThan(0);
    expect(
      tokenLog.every((line) => {
        return (
          line === "api=unset\taccess=unset\ttoken_file=unset\tconfig_dir=unset"
        );
      }),
    ).toBe(true);
  });

  it("does not allow an inherited FLY_APP_NAME to satisfy an env file that omits it", () => {
    const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const { FLY_APP_NAME: _omitted, ...incompleteEnv } =
      DeployScriptsTestFixtures.FLY_ENV;
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: incompleteEnv,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        FLY_APP_NAME: "inherited-app-should-be-cleared",
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("FLY_APP_NAME");
    expect(existsSync(fakeFly.logPath)).toBe(false);
  });

  it("stops before deploying when fly auth whoami fails", () => {
    const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: DeployScriptsTestFixtures.FLY_ENV,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({
      tempDirs,
      authExitCode: 1,
    });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/\n {2}⚠️ .*fly auth login/);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("auth whoami");
    expect(flyCalls).not.toContain("deploy");
  });

  it.each([
    {
      environment: "staging",
      values: {
        FLY_APP_NAME: "example-job-server-staging",
        FLY_PRIMARY_REGION: "iad",
        FLY_VM_SIZE: "shared-cpu-1x",
        FLY_VM_MEMORY: "512mb",
        JOB_SERVER_IDLE_EXIT_MS: "180000",
      },
    },
    {
      environment: "production",
      values: {
        FLY_APP_NAME: "example-job-server-prod",
        FLY_PRIMARY_REGION: "iad",
        FLY_VM_SIZE: "shared-cpu-2x",
        FLY_VM_MEMORY: "1gb",
        JOB_SERVER_IDLE_EXIT_MS: "300000",
      },
    },
  ])(
    "deploys $environment with rendered config and expected fly flags",
    ({ environment, values }) => {
      const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const envFile = DeployScriptsTestFixtures.writeEnvFile({
        dir,
        fileName: `.env.job-server.${environment}`,
        values,
      });
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
        args: [environment],
        env: {
          AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(0);
      const flyCalls = readFileSync(fakeFly.logPath, "utf8");
      expect(flyCalls).toContain("auth whoami");
      expect(flyCalls).toContain("deploy .");
      expect(flyCalls).toContain("--dockerfile apps/job-server/Dockerfile");
      expect(flyCalls).toContain(`--app ${values.FLY_APP_NAME}`);
      expect(flyCalls).toContain("--ha=false");
      expect(flyCalls).toMatch(
        /--build-arg AVA_CODE_VERSION=[0-9a-f]{40}(-dirty)?/,
      );
      const versionMatch = flyCalls.match(
        /--build-arg AVA_CODE_VERSION=([0-9a-f]{40}(?:-dirty)?)/,
      );
      expect(flyCalls).toContain(
        `--label org.opencontainers.image.revision=${versionMatch?.[1]}`,
      );
      expect(flyCalls).not.toContain("--image-label");

      const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
      expect(renderedConfig).toContain(`app = "${values.FLY_APP_NAME}"`);
      expect(renderedConfig).toContain(
        `primary_region = "${values.FLY_PRIMARY_REGION}"`,
      );
      expect(renderedConfig).toContain(`size = "${values.FLY_VM_SIZE}"`);
      expect(renderedConfig).toContain(`memory = "${values.FLY_VM_MEMORY}"`);
      expect(renderedConfig).toContain(
        `JOB_SERVER_IDLE_EXIT_MS = "${values.JOB_SERVER_IDLE_EXIT_MS}"`,
      );
    },
  );
});
