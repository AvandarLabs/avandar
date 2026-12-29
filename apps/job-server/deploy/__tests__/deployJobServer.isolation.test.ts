/** Behavioral tests for job server deploy environment and auth isolation. */
import { readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFakeFly,
  createTempDir,
  DEPLOY_SCRIPT,
  FLY_ENV,
  runDeployScript,
  writeEnvFile,
} from "./deployScripts.fixtures";

function _buildFakeFlyEnv(
  options: Readonly<{
    fakeFly: ReturnType<typeof createFakeFly>;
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
        const dir = createTempDir(tempDirs);
        const envFile = writeEnvFile({
          dir,
          fileName: `.env.job-server.${environment}`,
          values: FLY_ENV,
        });
        const fakeFly = createFakeFly({ tempDirs });

        const result = runDeployScript({
          script: DEPLOY_SCRIPT,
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
          const dir = createTempDir(tempDirs);
          const envFile = writeEnvFile({
            dir,
            fileName: `.env.job-server.${environment}`,
            values: {
              ...FLY_ENV,
              FLY_API_TOKEN: "synthetic-selected-token",
            },
          });
          const fakeFly = createFakeFly({ tempDirs });

          const result = runDeployScript({
            script: DEPLOY_SCRIPT,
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
});
