/** Behavioral tests for job server deploy Fly token quoting and leak guards. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFakeFly,
  createTempDir,
  DEPLOY_DIR,
  DEPLOY_SCRIPT,
  FLY_ENV,
  runDeployScript,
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

function _writeRawEnvFile(
  options: Readonly<{
    dir: string;
    fileName: string;
    tokenLine: string;
  }>,
): string {
  const envFile = join(options.dir, options.fileName);
  const lines = [
    ...Object.entries(FLY_ENV).map(([name, value]) => {
      return `${name}=${value}`;
    }),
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
          const dir = createTempDir(tempDirs);
          const envFile = _writeRawEnvFile({
            dir,
            fileName: `.env.job-server.${environment}`,
            tokenLine,
          });
          const fakeFly = createFakeFly({ tempDirs });

          const result = runDeployScript({
            script: DEPLOY_SCRIPT,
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
        const dir = createTempDir(tempDirs);
        const envFile = _writeRawEnvFile({
          dir,
          fileName: `.env.job-server.${environment}`,
          tokenLine: "FLY_API_TOKEN=FlyV1 synthetic-leaked-fragment",
        });
        const fakeFly = createFakeFly({ tempDirs });

        const result = runDeployScript({
          script: DEPLOY_SCRIPT,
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
      DEPLOY_DIR,
      "..",
      "..",
      "..",
      ".env.job-server.deploy.example",
    );
    const example = readFileSync(examplePath, "utf8");

    expect(example).toMatch(/^#\s*FLY_API_TOKEN="FlyV1 [^"]+"$/m);
  });
});
