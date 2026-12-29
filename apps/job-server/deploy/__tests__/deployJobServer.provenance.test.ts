/** Behavioral tests for job server deploy provenance and post-deploy hints. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";

function _createFailingStatusGit(tempDirs: string[]): string {
  const binDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
  const script = [
    "#!/bin/sh",
    'case " $* " in',
    '  *" rev-parse "*)',
    '    printf "0123456789abcdef0123456789abcdef01234567\\n"',
    "    exit 0",
    "    ;;",
    '  *" status "*)',
    "    exit 128",
    "    ;;",
    "esac",
    "exit 0",
    "",
  ].join("\n");
  writeFileSync(join(binDir, "git"), script, { mode: 0o755 });
  return binDir;
}

describe("deploy-job-server.sh provenance and post-deploy hints", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it.each(["staging", "production"])(
    "passes clean git commit SHA in AVA_CODE_VERSION build arg and OCI revision label without mutable image-label for %s",
    (environment) => {
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
        gitCommit: true,
      });
      const envDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const envFile = DeployScriptsTestFixtures.writeEnvFile({
        dir: envDir,
        fileName: `.env.job-server.${environment}`,
        values: DeployScriptsTestFixtures.FLY_ENV,
      });
      const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

      const result = DeployScriptsTestFixtures.runDeployScript({
        script: fixture.deployScript,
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
      expect(fixture.headSha).toMatch(/^[0-9a-f]{40}$/);
      const flyCalls = readFileSync(fakeFly.logPath, "utf8");
      expect(flyCalls).toContain(
        `--build-arg AVA_CODE_VERSION=${fixture.headSha}`,
      );
      expect(flyCalls).toContain(
        `--label org.opencontainers.image.revision=${fixture.headSha}`,
      );
      expect(flyCalls).not.toContain("-dirty");
      expect(flyCalls).not.toContain("--image-label");
    },
  );

  it("marks dirty working trees with -dirty provenance suffix and warns on stderr", () => {
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
      gitCommit: true,
      dirtyFile: "uncommitted.txt",
    });
    const envDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir: envDir,
      fileName: ".env.job-server.staging",
      values: DeployScriptsTestFixtures.FLY_ENV,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: fixture.deployScript,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(0);
    expect(fixture.headSha).toMatch(/^[0-9a-f]{40}$/);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain(
      `--build-arg AVA_CODE_VERSION=${fixture.headSha}-dirty`,
    );
    expect(flyCalls).toContain(
      `--label org.opencontainers.image.revision=${fixture.headSha}-dirty`,
    );
    expect(flyCalls).not.toContain("--image-label");
    expect(result.stderr).toContain("⚠️");
    expect(result.stderr).toContain("-dirty");
  });

  it("reminds the operator in success output to verify status and /healthz when redeploying a stopped machine", () => {
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
      gitCommit: true,
    });
    const envDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const values = {
      ...DeployScriptsTestFixtures.FLY_ENV,
      FLY_APP_NAME: "example-job-server-staging",
    };
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir: envDir,
      fileName: ".env.job-server.staging",
      values,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: fixture.deployScript,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toContain(`fly status --app ${values.FLY_APP_NAME}`);
    expect(result.stderr).toContain("/healthz");
    expect(result.stderr).toContain("stopped");
  });

  it("declares AVA_CODE_VERSION build arg, env var, and OCI revision label in Dockerfile", () => {
    const dockerfile = readFileSync(
      join(DeployScriptsTestFixtures.DEPLOY_DIR, "..", "Dockerfile"),
      "utf8",
    );

    expect(dockerfile).toMatch(/^ARG AVA_CODE_VERSION(?:=unknown)?$/m);
    expect(dockerfile).toContain("ENV AVA_CODE_VERSION=${AVA_CODE_VERSION}");
    expect(dockerfile).toContain(
      'LABEL org.opencontainers.image.revision="${AVA_CODE_VERSION}"',
    );
  });

  it("fails closed before invoking fly when git status --porcelain exits non-zero", () => {
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const envDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const envFile = DeployScriptsTestFixtures.writeEnvFile({
      dir: envDir,
      fileName: ".env.job-server.staging",
      values: DeployScriptsTestFixtures.FLY_ENV,
    });
    const fakeFly = DeployScriptsTestFixtures.createFakeFly({ tempDirs });
    const fakeGitBin = _createFailingStatusGit(tempDirs);

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: fixture.deployScript,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeGitBin}:${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("❌");
    expect(existsSync(fakeFly.logPath)).toBe(false);
  });
});
