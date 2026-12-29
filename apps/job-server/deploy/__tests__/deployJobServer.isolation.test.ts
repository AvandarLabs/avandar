/** Behavioral tests for job server deploy environment and auth isolation. */
import {
  existsSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";

const INHERITED_GIT_ENV_KEYS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
] as const;

function _createFakeGit(tempDirs: string[]): {
  fakeBin: string;
  logPath: string;
} {
  const logDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
  const logPath = join(logDir, "git-env.log");
  const fakeBin = DeployScriptsTestFixtures.createTempDir(tempDirs);
  const loggedKeys = [
    ...INHERITED_GIT_ENV_KEYS,
    "GIT_CONFIG_GLOBAL",
    "GIT_CONFIG_NOSYSTEM",
    "GIT_TERMINAL_PROMPT",
  ];
  const envLines = loggedKeys.flatMap((key) => {
    return [
      `if [ -n "\${${key}+x}" ]; then`,
      `  printf "%s=%s\\n" "${key}" "$${key}" >> "${logPath}"`,
      "else",
      `  printf "%s=unset\\n" "${key}" >> "${logPath}"`,
      "fi",
    ];
  });
  const script = [
    "#!/bin/sh",
    ...envLines,
    `printf "PWD=%s\\n" "$PWD" >> "${logPath}"`,
    "exit 0",
    "",
  ].join("\n");
  writeFileSync(join(fakeBin, "git"), script, { mode: 0o755 });
  return { fakeBin, logPath };
}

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

describe("deploy-job-server.sh isolation", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe.each(["staging", "production"])(
    "auth override clearing for %s",
    (environment) => {
      it("clears inherited Fly auth overrides while keeping unrelated FLY_CONFIG_DIR", () => {
        const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
        const envFile = DeployScriptsTestFixtures.writeEnvFile({
          dir,
          fileName: `.env.job-server.${environment}`,
          values: DeployScriptsTestFixtures.FLY_ENV,
        });
        const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

        const result = DeployScriptsTestFixtures.runDeployScript({
          script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
          args: [environment],
          env: _buildFakeFlyEnv({
            fakeFly,
            extra: {
              AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
              FLY_ACCESS_TOKEN: "synthetic-inherited-access",
              FLY_API_TOKEN: "synthetic-inherited-api",
              FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/synthetic-handoff",
              FLY_CONFIG_DIR: "/tmp/custom-fly-cfg",
            },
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
          "api=unset\taccess=unset\ttoken_file=unset\tconfig_dir=set:/tmp/custom-fly-cfg";
        expect(tokenLog).toEqual([expectedState, expectedState]);
      });

      it.each([
        {
          label: "non-empty inherited FLY_ACCESS_TOKEN",
          inheritedAccessToken: "synthetic-other-access",
        },
        {
          label: "empty inherited FLY_ACCESS_TOKEN",
          inheritedAccessToken: "",
        },
      ])(
        "uses ENV_FILE FLY_API_TOKEN and clears $label and handoff file",
        ({ inheritedAccessToken }) => {
          const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
          const envFile = DeployScriptsTestFixtures.writeEnvFile({
            dir,
            fileName: `.env.job-server.${environment}`,
            values: {
              ...DeployScriptsTestFixtures.FLY_ENV,
              FLY_API_TOKEN: "synthetic-selected-token",
            },
          });
          const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

          const result = DeployScriptsTestFixtures.runDeployScript({
            script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
            args: [environment],
            env: _buildFakeFlyEnv({
              fakeFly,
              extra: {
                AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
                FLY_ACCESS_TOKEN: inheritedAccessToken,
                FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/synthetic-handoff",
              },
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
            "api=set:synthetic-selected-token\taccess=unset\ttoken_file=unset\tconfig_dir=unset";
          expect(tokenLog).toEqual([expectedState, expectedState]);
        },
      );
    },
  );

  it.each([
    {
      environment: "staging",
      expectedApp: "example-staging-app",
      siblingApp: "example-production-app",
    },
    {
      environment: "production",
      expectedApp: "example-production-app",
      siblingApp: "example-staging-app",
    },
  ])(
    "reads default repo-root .env.job-server.$environment without mixing sibling env",
    ({ environment, expectedApp, siblingApp }) => {
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
        gitCommit: true,
      });
      DeployScriptsTestFixtures.writeEnvFile({
        dir: fixture.rootDir,
        fileName: ".env.job-server.staging",
        values: {
          ...DeployScriptsTestFixtures.FLY_ENV,
          FLY_APP_NAME: "example-staging-app",
        },
      });
      DeployScriptsTestFixtures.writeEnvFile({
        dir: fixture.rootDir,
        fileName: ".env.job-server.production",
        values: {
          ...DeployScriptsTestFixtures.FLY_ENV,
          FLY_APP_NAME: "example-production-app",
        },
      });
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

      const result = DeployScriptsTestFixtures.runDeployScript({
        script: fixture.deployScript,
        args: [environment],
        env: _buildFakeFlyEnv({ fakeFly }),
      });

      expect(result.status).toBe(0);
      const flyCalls = readFileSync(fakeFly.logPath, "utf8");
      expect(flyCalls).toContain(`--app ${expectedApp}`);
      expect(flyCalls).not.toContain(siblingApp);

      const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
      expect(renderedConfig).toContain(`app = "${expectedApp}"`);
      expect(renderedConfig).not.toContain(siblingApp);
    },
  );

  it.each([
    { environment: "staging", fileName: ".env.job-server.production" },
    { environment: "production", fileName: ".env.job-server.staging" },
    { environment: "staging", fileName: "custom.env" },
  ])(
    "rejects $environment deploy when AVA_JOB_SERVER_DEPLOY_ENV_FILE is $fileName",
    ({ environment, fileName }) => {
      const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const envFile = DeployScriptsTestFixtures.writeEnvFile({
        dir,
        fileName,
        values: DeployScriptsTestFixtures.FLY_ENV,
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
      expect(result.stderr).toContain("❌");
      expect(result.stderr).toContain(`.env.job-server.${environment}`);
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it("reads bare AVA_JOB_SERVER_DEPLOY_ENV_FILE from cwd instead of a decoy on PATH", () => {
    const decoyDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    DeployScriptsTestFixtures.writeEnvFile({
      dir: decoyDir,
      fileName: ".env.job-server.staging",
      values: {
        ...DeployScriptsTestFixtures.FLY_ENV,
        FLY_APP_NAME: "decoy-from-path",
      },
    });
    const cwdDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    DeployScriptsTestFixtures.writeEnvFile({
      dir: cwdDir,
      fileName: ".env.job-server.staging",
      values: {
        ...DeployScriptsTestFixtures.FLY_ENV,
        FLY_APP_NAME: "real-from-cwd",
      },
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.DEPLOY_SCRIPT,
      args: ["staging"],
      cwd: cwdDir,
      env: _buildFakeFlyEnv({
        fakeFly,
        extra: {
          AVA_JOB_SERVER_DEPLOY_ENV_FILE: ".env.job-server.staging",
          PATH: `${decoyDir}:${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        },
      }),
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("--app real-from-cwd");
    expect(flyCalls).not.toContain("decoy-from-path");

    const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
    expect(renderedConfig).toContain('app = "real-from-cwd"');
    expect(renderedConfig).not.toContain("decoy-from-path");
  });

  it("strips inherited GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, and GIT_COMMON_DIR in runIsolatedGit", () => {
    const fixtureDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const sentinelDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const fakeGit = _createFakeGit(tempDirs);
    const previousEnv = new Map(
      INHERITED_GIT_ENV_KEYS.map((key) => {
        return [key, process.env[key]] as const;
      }),
    );

    try {
      INHERITED_GIT_ENV_KEYS.forEach((key) => {
        process.env[key] = join(sentinelDir, key.toLowerCase());
      });
      DeployScriptsTestFixtures.runIsolatedGit({
        cwd: fixtureDir,
        args: ["status"],
        pathEnv: `${fakeGit.fakeBin}:${process.env.PATH ?? ""}`,
      });
    } finally {
      previousEnv.forEach((value, key) => {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      });
    }

    const actualLines = readFileSync(fakeGit.logPath, "utf8")
      .trim()
      .split("\n");
    expect(actualLines).toEqual([
      "GIT_DIR=unset",
      "GIT_WORK_TREE=unset",
      "GIT_INDEX_FILE=unset",
      "GIT_COMMON_DIR=unset",
      "GIT_OBJECT_DIRECTORY=unset",
      "GIT_ALTERNATE_OBJECT_DIRECTORIES=unset",
      "GIT_CONFIG_GLOBAL=/dev/null",
      "GIT_CONFIG_NOSYSTEM=1",
      "GIT_TERMINAL_PROMPT=0",
      `PWD=${realpathSync(fixtureDir)}`,
    ]);
  });
});
