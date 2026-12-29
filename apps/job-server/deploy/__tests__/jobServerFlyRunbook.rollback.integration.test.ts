/** Behavioral tests for Fly runbook commit and direct-image rollback blocks. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createFakeFly,
  createTempDir,
  FLY_ENV,
  writeEnvFile,
} from "./deployScripts.fixtures";
import {
  AVAILABLE_SHELLS,
  createRunbookTestEnv,
  findRunbookBashBlock,
  runShellSnippet,
  writeMockCli,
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
const IMAGE_ROLLBACK_QUERY = {
  heading: "Rolling back",
  contains: '--image "$IMAGE_REF"',
};
const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";
const VALID_DIGEST = `sha256:${"a".repeat(64)}`;
const VALID_IMAGE_REF = `registry.fly.io/example-job-server@${VALID_DIGEST}`;

function _shellEnvStateLines(
  options: Readonly<{ varName: string; target: string }>,
): string[] {
  return [
    `if [ -n "\${${options.varName}+x}" ]; then`,
    `  ${options.target}="set:$${options.varName}"`,
    "else",
    `  ${options.target}="unset"`,
    "fi",
  ];
}

function _createRollbackFlyCli(
  options: Readonly<{ tempDirs: string[]; imageShowJson: string }>,
): { binDir: string; logPath: string; tokenLogPath: string } {
  const dir = createTempDir(options.tempDirs);
  const binDir = createTempDir(options.tempDirs);
  const logPath = join(dir, "fly.log");
  const tokenLogPath = join(dir, "fly-token.log");
  const imagePath = join(dir, "image.json");
  writeFileSync(imagePath, options.imageShowJson);
  const scriptBody = [
    "#!/bin/sh",
    `printf "%s\\n" "$*" >> "${logPath}"`,
    ..._shellEnvStateLines({ varName: "FLY_API_TOKEN", target: "api_state" }),
    ..._shellEnvStateLines({
      varName: "FLY_ACCESS_TOKEN",
      target: "access_state",
    }),
    ..._shellEnvStateLines({
      varName: "FLYCTL_INTERNAL_ACCESS_TOKEN_FILE",
      target: "token_file_state",
    }),
    ..._shellEnvStateLines({
      varName: "FLY_CONFIG_DIR",
      target: "config_dir_state",
    }),
    `printf "api=%s\\taccess=%s\\ttoken_file=%s\\tconfig_dir=%s\\n" "$api_state" "$access_state" "$token_file_state" "$config_dir_state" >> "${tokenLogPath}"`,
    'if [ "$1" = "image" ] && [ "$2" = "show" ]; then',
    `  cat "${imagePath}"`,
    "fi",
    "exit 0",
    "",
  ].join("\n");
  writeMockCli({ binDir, name: "fly", scriptBody });
  return { binDir, logPath, tokenLogPath };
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

    it("halts non-zero before git switch or pnpm deploy when git status --porcelain exits non-zero", () => {
      const block = findRunbookBashBlock(COMMIT_ROLLBACK_QUERY);
      const repoDir = createTempDir(tempDirs);
      const cli = installRecoveryClis({ tempDirs });
      const gitBinDir = createTempDir(tempDirs);
      const gitLogPath = join(createTempDir(tempDirs), "git.log");
      writeMockCli({
        binDir: gitBinDir,
        name: "git",
        scriptBody: [
          "#!/bin/sh",
          `printf "%s\\n" "$*" >> "${gitLogPath}"`,
          'if [ "$1" = "status" ]; then',
          "  exit 128",
          "fi",
          "exit 0",
          "",
        ].join("\n"),
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: `${gitBinDir}:${cli.binDir}`,
        extra: { ENVIRONMENT: "staging", TARGET_COMMIT: CLEAN_SHA },
      });

      const result = runShellSnippet({
        shell: "bash",
        cwd: repoDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(cli.argvLog)).toBe(false);
      expect(readFileSync(gitLogPath, "utf8")).not.toContain("switch");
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

  it("clears inherited Fly auth overrides and verifies provenance in direct-image rollback", () => {
    const block = findRunbookBashBlock(IMAGE_ROLLBACK_QUERY);
    const fixture = createDeployCheckoutFixture({ tempDirs, gitCommit: true });
    writeEnvFile({
      dir: fixture.rootDir,
      fileName: ".env.job-server.staging",
      values: FLY_ENV,
    });
    const imageShowJson = JSON.stringify([
      {
        MachineID: "mach-01",
        Registry: "registry.fly.io",
        Repository: "example-job-server",
        Digest: VALID_DIGEST,
        Labels: JSON.stringify({
          "org.opencontainers.image.revision": CLEAN_SHA,
        }),
      },
    ]);
    const fakeFly = _createRollbackFlyCli({ tempDirs, imageShowJson });
    const { env } = createRunbookTestEnv({
      tempDirs,
      binDir: fakeFly.binDir,
      extra: {
        ENVIRONMENT: "staging",
        IMAGE_REF: VALID_IMAGE_REF,
        EXPECTED_COMMIT: CLEAN_SHA,
        FLY_API_TOKEN: "leaked-api",
        FLY_ACCESS_TOKEN: "leaked-access",
        FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/leaked-handoff",
      },
    });

    const result = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain(`--image ${VALID_IMAGE_REF}`);
    expect(flyCalls).toContain("image show --app example-job-server --json");
    expect(result.stdout).toContain(VALID_IMAGE_REF);
    const tokenLines = readFileSync(fakeFly.tokenLogPath, "utf8")
      .trim()
      .split("\n");
    const expectedTokenLine =
      "api=unset\taccess=unset\ttoken_file=unset\tconfig_dir=unset";
    expect(tokenLines).toEqual([expectedTokenLine, expectedTokenLine]);
  });

  it.each([
    {
      label: "mutable tag",
      imageRef: "registry.fly.io/example-job-server:deployment-01",
    },
    {
      label: "other app repository",
      imageRef: `registry.fly.io/other-app@${VALID_DIGEST}`,
    },
    {
      label: "short digest",
      imageRef: "registry.fly.io/example-job-server@sha256:abc123",
    },
  ])(
    "rejects direct-image rollback for $label before invoking fly deploy",
    ({ imageRef }) => {
      const block = findRunbookBashBlock(IMAGE_ROLLBACK_QUERY);
      const fixture = createDeployCheckoutFixture({
        tempDirs,
        gitCommit: true,
      });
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
          IMAGE_REF: imageRef,
          EXPECTED_COMMIT: CLEAN_SHA,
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

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each(AVAILABLE_SHELLS)(
    "rejects malformed unquoted FLY_API_TOKEN in direct-image rollback under outer set -x in %s without leaking or invoking fly",
    (shell) => {
      const block = findRunbookBashBlock(IMAGE_ROLLBACK_QUERY);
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
          IMAGE_REF: VALID_IMAGE_REF,
          EXPECTED_COMMIT: CLEAN_SHA,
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
