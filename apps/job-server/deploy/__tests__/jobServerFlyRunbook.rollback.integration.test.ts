/** Behavioral tests for Fly runbook commit and direct-image rollback blocks. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createFakeFly,
  FLY_ENV,
  writeEnvFile,
} from "./deployScripts.fixtures";
import {
  AVAILABLE_SHELLS,
  createRunbookTestEnv,
  findRunbookBashBlock,
  runShellSnippet,
} from "./jobServerFlyRunbook.fixtures";
import {
  createTwoCommitRepo,
  installRecoveryClis,
  runIsolatedGit,
} from "./jobServerFlyRunbook.recovery.fixtures";

const COMMIT_ROLLBACK_QUERY = {
  heading: "Rolling back",
  contains: "git switch --detach",
};

describe("job-server-fly-runbook.md rollback", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("guarded commit rollback", () => {
    it("halts before git switch or deploy on a dirty working tree", () => {
      const block = findRunbookBashBlock(COMMIT_ROLLBACK_QUERY);
      const { repoDir, firstSha, originalBranch } =
        createTwoCommitRepo(tempDirs);
      writeFileSync(join(repoDir, "dirty.txt"), "uncommitted\n");
      const cli = installRecoveryClis({ tempDirs });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: { ENVIRONMENT: "staging", TARGET_COMMIT: firstSha },
      });

      const result = runShellSnippet({
        shell: "bash",
        cwd: repoDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(
        runIsolatedGit({ cwd: repoDir, args: ["branch", "--show-current"] }),
      ).toBe(originalBranch);
    });

    it("halts before deploy on an invalid target commit SHA and stays on original branch", () => {
      const block = findRunbookBashBlock(COMMIT_ROLLBACK_QUERY);
      const { repoDir, originalBranch } = createTwoCommitRepo(tempDirs);
      const cli = installRecoveryClis({ tempDirs });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: { ENVIRONMENT: "staging", TARGET_COMMIT: "deadbeefdeadbeef" },
      });

      const result = runShellSnippet({
        shell: "bash",
        cwd: repoDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(
        runIsolatedGit({ cwd: repoDir, args: ["branch", "--show-current"] }),
      ).toBe(originalBranch);
    });

    it.each(
      AVAILABLE_SHELLS.flatMap((shell) => {
        return [
          { shell, label: "fails", pnpmRc: 1 },
          { shell, label: "succeeds", pnpmRc: 0 },
        ];
      }),
    )(
      "deploys at target SHA, returns to original branch, and preserves exit code in $shell when deploy $label",
      ({ shell, pnpmRc }) => {
        const block = findRunbookBashBlock(COMMIT_ROLLBACK_QUERY);
        const { repoDir, firstSha, originalBranch } =
          createTwoCommitRepo(tempDirs);
        const cli = installRecoveryClis({ tempDirs, pnpmRc });
        const { env } = createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: { ENVIRONMENT: "staging", TARGET_COMMIT: firstSha },
        });

        const result = runShellSnippet({
          shell,
          cwd: repoDir,
          code: block.code,
          env,
        });

        expect(result.status).toBe(pnpmRc);
        expect(readFileSync(cli.pnpmHeadLog, "utf8").trim()).toBe(firstSha);
        expect(
          runIsolatedGit({ cwd: repoDir, args: ["branch", "--show-current"] }),
        ).toBe(originalBranch);
      },
    );
  });

  it("clears inherited Fly auth overrides in direct-image rollback before sourcing env", () => {
    const block = findRunbookBashBlock({
      heading: "Rolling back",
      contains: '--image "$IMAGE_REF"',
    });
    const fixture = createDeployCheckoutFixture({ tempDirs, gitCommit: true });
    writeEnvFile({
      dir: fixture.rootDir,
      fileName: ".env.job-server.staging",
      values: FLY_ENV,
    });
    const fakeFly = createFakeFly({ tempDirs });
    const { env } = createRunbookTestEnv({
      tempDirs,
      binDir: fakeFly.fakeBin,
      extra: {
        ENVIRONMENT: "staging",
        IMAGE_REF: "registry.fly.io/example-job-server@sha256:abc123",
        FLY_API_TOKEN: "leaked-api",
        FLY_ACCESS_TOKEN: "leaked-access",
        FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/leaked-handoff",
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    const result = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
    });

    expect(result.status).toBe(0);
    expect(readFileSync(fakeFly.logPath, "utf8")).toContain(
      "--image registry.fly.io/example-job-server@sha256:abc123",
    );
    expect(readFileSync(fakeFly.tokenLogPath, "utf8").trim()).toBe(
      "api=unset\taccess=unset\ttoken_file=unset\tconfig_dir=unset",
    );
  });

  it.each(AVAILABLE_SHELLS)(
    "rejects malformed unquoted FLY_API_TOKEN in direct-image rollback under outer set -x in %s without leaking or invoking fly",
    (shell) => {
      const block = findRunbookBashBlock({
        heading: "Rolling back",
        contains: '--image "$IMAGE_REF"',
      });
      const fixture = createDeployCheckoutFixture({
        tempDirs,
        gitCommit: true,
      });
      const rawEnvLines = [
        ...Object.entries(FLY_ENV).map(([name, value]) => {
          return `${name}=${value}`;
        }),
        "FLY_API_TOKEN=FlyV1 synthetic-rollback-leak",
      ];
      writeFileSync(
        join(fixture.rootDir, ".env.job-server.staging"),
        `${rawEnvLines.join("\n")}\n`,
      );
      const fakeFly = createFakeFly({ tempDirs });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: fakeFly.fakeBin,
        extra: {
          ENVIRONMENT: "staging",
          IMAGE_REF: "registry.fly.io/example-job-server@sha256:abc123",
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      const result = runShellSnippet({
        shell,
        cwd: fixture.rootDir,
        code: block.code,
        env,
        traceOuter: true,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(fakeFly.logPath)).toBe(false);
      expect(result.stdout).not.toContain("FlyV1");
      expect(result.stdout).not.toContain("synthetic-rollback-leak");
      expect(result.stderr).not.toContain("FlyV1");
      expect(result.stderr).not.toContain("synthetic-rollback-leak");
    },
  );
});
