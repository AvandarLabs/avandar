/** Behavioral tests for Fly runbook guarded commit rollback blocks. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const COMMIT_ROLLBACK_QUERY = {
  heading: "Rolling back",
  contains: "git switch --detach",
};
const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";

type CommitRollbackOptions = {
  tempDirs: string[];
  shell?: "bash" | "zsh";
  targetCommit?: string;
  pnpmRc?: number;
  dirty?: boolean;
};

type CommitRollbackResult = {
  status: number;
  repoDir: string;
  firstSha: string;
  originalBranch: string;
  cli: ReturnType<
    typeof JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis
  >;
};

function _runCommitRollback(
  options: Readonly<CommitRollbackOptions>,
): CommitRollbackResult {
  const { repoDir, firstSha, originalBranch } =
    DeployScriptsTestFixtures.createTwoCommitRepo(options.tempDirs);
  if (options.dirty) {
    writeFileSync(join(repoDir, "dirty.txt"), "uncommitted\n");
  }
  const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
    tempDirs: options.tempDirs,
    pnpmRc: options.pnpmRc,
  });
  const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: cli.binDir,
    extra: {
      ENVIRONMENT: "staging",
      TARGET_COMMIT: options.targetCommit ?? firstSha,
    },
  });
  const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
    shell: options.shell ?? "bash",
    cwd: repoDir,
    code: JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      COMMIT_ROLLBACK_QUERY,
    ).code,
    env,
  });
  return { status: result.status, repoDir, firstSha, originalBranch, cli };
}

describe("job-server-fly-runbook.md rollback", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("guarded commit rollback", () => {
    it("halts before git switch or deploy on a dirty working tree", () => {
      const { status, repoDir, originalBranch, cli } = _runCommitRollback({
        tempDirs,
        dirty: true,
      });

      expect(status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(
        DeployScriptsTestFixtures.runIsolatedGit({
          cwd: repoDir,
          args: ["branch", "--show-current"],
        }),
      ).toBe(originalBranch);
    });

    it("halts non-zero before git switch or pnpm deploy when git status --porcelain exits non-zero", () => {
      const repoDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
      });
      const gitBinDir = DeployScriptsTestFixtures.createTempDir(tempDirs);
      const gitLogPath = join(
        DeployScriptsTestFixtures.createTempDir(tempDirs),
        "git.log",
      );
      JobServerFlyRunbookTestFixtures.writeMockCli({
        binDir: gitBinDir,
        name: "git",
        scriptBody: `#!/bin/sh\nprintf "%s\\n" "$*" >> "${gitLogPath}"\nif [ "$1" = "status" ]; then exit 128; fi\nexit 0\n`,
      });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: `${gitBinDir}:${cli.binDir}`,
        extra: { ENVIRONMENT: "staging", TARGET_COMMIT: CLEAN_SHA },
      });
      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: repoDir,
        code: JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
          COMMIT_ROLLBACK_QUERY,
        ).code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(readFileSync(gitLogPath, "utf8")).not.toContain("switch");
    });

    it("halts before deploy on an invalid target commit SHA and stays on original branch", () => {
      const { status, repoDir, originalBranch, cli } = _runCommitRollback({
        tempDirs,
        targetCommit: "deadbeefdeadbeef",
      });

      expect(status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(
        DeployScriptsTestFixtures.runIsolatedGit({
          cwd: repoDir,
          args: ["branch", "--show-current"],
        }),
      ).toBe(originalBranch);
    });

    it.each(
      JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS.flatMap((shell) => {
        return [
          { shell, label: "fails", pnpmRc: 1 },
          { shell, label: "succeeds", pnpmRc: 0 },
        ];
      }),
    )(
      "deploys at target SHA, returns to original branch, and preserves exit code in $shell when deploy $label",
      ({ shell, pnpmRc }) => {
        const { status, repoDir, firstSha, originalBranch, cli } =
          _runCommitRollback({ tempDirs, shell, pnpmRc });

        expect(status).toBe(pnpmRc);
        expect(readFileSync(cli.pnpmHeadLog, "utf8").trim()).toBe(firstSha);
        expect(
          DeployScriptsTestFixtures.runIsolatedGit({
            cwd: repoDir,
            args: ["branch", "--show-current"],
          }),
        ).toBe(originalBranch);
      },
    );
  });
});
