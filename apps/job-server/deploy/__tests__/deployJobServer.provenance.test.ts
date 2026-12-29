/** Behavioral tests for job server deploy provenance and post-deploy hints. */
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createFakeFly,
  createTempDir,
  DEPLOY_DIR,
  FLY_ENV,
  runDeployScript,
  writeEnvFile,
} from "./deployScripts.fixtures";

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
      const fixture = createDeployCheckoutFixture({
        tempDirs,
        gitCommit: true,
      });
      const envDir = createTempDir(tempDirs);
      const envFile = writeEnvFile({
        dir: envDir,
        fileName: `.env.job-server.${environment}`,
        values: FLY_ENV,
      });
      const fakeFly = createFakeFly({ tempDirs });

      const result = runDeployScript({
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
    const fixture = createDeployCheckoutFixture({
      tempDirs,
      gitCommit: true,
      dirtyFile: "uncommitted.txt",
    });
    const envDir = createTempDir(tempDirs);
    const envFile = writeEnvFile({
      dir: envDir,
      fileName: ".env.job-server.staging",
      values: FLY_ENV,
    });
    const fakeFly = createFakeFly({ tempDirs });

    const result = runDeployScript({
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
    const fixture = createDeployCheckoutFixture({
      tempDirs,
      gitCommit: true,
    });
    const envDir = createTempDir(tempDirs);
    const values = {
      ...FLY_ENV,
      FLY_APP_NAME: "example-job-server-staging",
    };
    const envFile = writeEnvFile({
      dir: envDir,
      fileName: ".env.job-server.staging",
      values,
    });
    const fakeFly = createFakeFly({ tempDirs });

    const result = runDeployScript({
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
      join(DEPLOY_DIR, "..", "Dockerfile"),
      "utf8",
    );

    expect(dockerfile).toMatch(/^ARG AVA_CODE_VERSION(?:=unknown)?$/m);
    expect(dockerfile).toContain("ENV AVA_CODE_VERSION=${AVA_CODE_VERSION}");
    expect(dockerfile).toContain(
      'LABEL org.opencontainers.image.revision="${AVA_CODE_VERSION}"',
    );
  });
});
