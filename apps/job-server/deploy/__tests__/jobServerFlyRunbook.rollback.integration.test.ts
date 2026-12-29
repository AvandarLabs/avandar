/** Behavioral tests for Fly runbook commit and direct-image rollback blocks. */
import { spawnSync } from "node:child_process";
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
  HAS_ZSH,
  resolveShellBinary,
  runShellSnippet,
  writeMockCli,
} from "./jobServerFlyRunbook.fixtures";
import {
  createTwoCommitRepo,
  installRecoveryClis,
  runIsolatedGit,
} from "./jobServerFlyRunbook.recovery.fixtures";

const COMMIT_ROLLBACK_QUERY = { heading: "Rolling back", contains: "git switch --detach" };
const IMAGE_ROLLBACK_QUERY = { heading: "Rolling back", contains: '--image "$IMAGE_REF"' };
const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";
const VALID_DIGEST = `sha256:${"a".repeat(64)}`;
const VALID_IMAGE_REF = `registry.fly.io/example-job-server@${VALID_DIGEST}`;
const IMAGE_SHOW_JSON = JSON.stringify([
  {
    MachineID: "mach-01",
    Registry: "registry.fly.io",
    Repository: "example-job-server",
    Digest: VALID_DIGEST,
    Labels: JSON.stringify({ "org.opencontainers.image.revision": CLEAN_SHA }),
  },
]);

function _createRollbackFlyCli(tempDirs: string[]): {
  binDir: string;
  logPath: string;
  tokenLogPath: string;
} {
  const dir = createTempDir(tempDirs);
  const binDir = createTempDir(tempDirs);
  const logPath = join(dir, "fly.log");
  const tokenLogPath = join(dir, "fly-token.log");
  const imagePath = join(dir, "image.json");
  writeFileSync(imagePath, IMAGE_SHOW_JSON);
  const scriptBody = [
    "#!/bin/sh",
    `printf "%s\\n" "$*" >> "${logPath}"`,
    `printf "api=%s\\taccess=%s\\ttoken_file=%s\\tconfig_dir=%s\\n" "\${FLY_API_TOKEN:+set:$FLY_API_TOKEN}" "\${FLY_ACCESS_TOKEN:+set:$FLY_ACCESS_TOKEN}" "\${FLYCTL_INTERNAL_ACCESS_TOKEN_FILE:+set:$FLYCTL_INTERNAL_ACCESS_TOKEN_FILE}" "\${FLY_CONFIG_DIR:+set:$FLY_CONFIG_DIR}" | sed 's/=\t/=unset\t/g; s/=$/=unset/' >> "${tokenLogPath}"`,
    `if [ "$1" = "machine" ] && [ "$2" = "list" ]; then printf '[{"id":"mach-01"}]\\n'; fi`,
    `if [ "$1" = "image" ] && [ "$2" = "show" ]; then cat "${imagePath}"; fi`,
    "exit 0\n",
  ].join("\n");
  writeMockCli({ binDir, name: "fly", scriptBody });
  return { binDir, logPath, tokenLogPath };
}

function _setupDirectImageRollback(
  options: Readonly<{
    tempDirs: string[];
    extraEnv?: Readonly<Record<string, string>>;
  }>,
): {
  rootDir: string;
  env: Record<string, string>;
  fakeFly: ReturnType<typeof _createRollbackFlyCli>;
} {
  const { rootDir } = createDeployCheckoutFixture({
    tempDirs: options.tempDirs,
    gitCommit: true,
  });
  writeEnvFile({ dir: rootDir, fileName: ".env.job-server.staging", values: FLY_ENV });
  const fakeFly = _createRollbackFlyCli(options.tempDirs);
  const { env } = createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: fakeFly.binDir,
    extra: {
      ENVIRONMENT: "staging",
      IMAGE_REF: VALID_IMAGE_REF,
      EXPECTED_COMMIT: CLEAN_SHA,
      ...options.extraEnv,
    },
  });
  return { rootDir, env, fakeFly };
}

function _createFakeFlyRollbackEnv(
  options: Readonly<{ tempDirs: string[]; imageRef: string }>,
): {
  rootDir: string;
  fakeFly: ReturnType<typeof createFakeFly>;
  env: Record<string, string>;
} {
  const { rootDir } = createDeployCheckoutFixture({
    tempDirs: options.tempDirs,
    gitCommit: true,
  });
  const fakeFly = createFakeFly({ tempDirs: options.tempDirs });
  const { env } = createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: fakeFly.fakeBin,
    extra: {
      ENVIRONMENT: "staging",
      IMAGE_REF: options.imageRef,
      EXPECTED_COMMIT: CLEAN_SHA,
      FAKE_FLY_LOG: fakeFly.logPath,
      FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
      FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
    },
  });
  return { rootDir, fakeFly, env };
}

function _runInteractiveZsh(
  options: Readonly<{
    cwd: string;
    code: string;
    env: Readonly<Record<string, string>>;
  }>,
): { status: number; stdout: string; stderr: string } {
  const bin = resolveShellBinary({ shell: "zsh" });
  if (bin === undefined) {
    throw new Error("zsh binary not found on PATH or default system paths.");
  }
  const res = spawnSync(bin, ["-f", "-i", "-c", options.code], {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: options.env,
  });
  if (res.error !== undefined || res.status === null) {
    throw new Error(`Failed to spawn zsh: ${res.error?.message ?? res.signal ?? "unknown"}`);
  }
  return { status: res.status, stdout: res.stdout, stderr: res.stderr };
}

type CommitRollbackOptions = Readonly<{
  tempDirs: string[];
  shell?: "bash" | "zsh";
  targetCommit?: string;
  pnpmRc?: number;
  dirty?: boolean;
}>;

type CommitRollbackResult = {
  status: number;
  repoDir: string;
  firstSha: string;
  originalBranch: string;
  cli: ReturnType<typeof installRecoveryClis>;
};

function _runCommitRollback(options: CommitRollbackOptions): CommitRollbackResult {
  const { repoDir, firstSha, originalBranch } = createTwoCommitRepo(options.tempDirs);
  if (options.dirty) {
    writeFileSync(join(repoDir, "dirty.txt"), "uncommitted\n");
  }
  const cli = installRecoveryClis({ tempDirs: options.tempDirs, pnpmRc: options.pnpmRc });
  const { env } = createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: cli.binDir,
    extra: { ENVIRONMENT: "staging", TARGET_COMMIT: options.targetCommit ?? firstSha },
  });
  const result = runShellSnippet({
    shell: options.shell ?? "bash",
    cwd: repoDir,
    code: findRunbookBashBlock(COMMIT_ROLLBACK_QUERY).code,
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
        runIsolatedGit({ cwd: repoDir, args: ["branch", "--show-current"] }),
      ).toBe(originalBranch);
    });

    it("halts non-zero before git switch or pnpm deploy when git status --porcelain exits non-zero", () => {
      const repoDir = createTempDir(tempDirs);
      const cli = installRecoveryClis({ tempDirs });
      const gitBinDir = createTempDir(tempDirs);
      const gitLogPath = join(createTempDir(tempDirs), "git.log");
      writeMockCli({
        binDir: gitBinDir,
        name: "git",
        scriptBody: `#!/bin/sh\nprintf "%s\\n" "$*" >> "${gitLogPath}"\nif [ "$1" = "status" ]; then exit 128; fi\nexit 0\n`,
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: `${gitBinDir}:${cli.binDir}`,
        extra: { ENVIRONMENT: "staging", TARGET_COMMIT: CLEAN_SHA },
      });
      const result = runShellSnippet({
        shell: "bash",
        cwd: repoDir,
        code: findRunbookBashBlock(COMMIT_ROLLBACK_QUERY).code,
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
        const { status, repoDir, firstSha, originalBranch, cli } =
          _runCommitRollback({ tempDirs, shell, pnpmRc });

        expect(status).toBe(pnpmRc);
        expect(readFileSync(cli.pnpmHeadLog, "utf8").trim()).toBe(firstSha);
        expect(
          runIsolatedGit({ cwd: repoDir, args: ["branch", "--show-current"] }),
        ).toBe(originalBranch);
      },
    );
  });

  it("clears inherited Fly auth overrides and verifies provenance in direct-image rollback", () => {
    const { rootDir, env, fakeFly } = _setupDirectImageRollback({
      tempDirs,
      extraEnv: {
        FLY_API_TOKEN: "leaked-api",
        FLY_ACCESS_TOKEN: "leaked-access",
        FLYCTL_INTERNAL_ACCESS_TOKEN_FILE: "/tmp/leaked-handoff",
      },
    });
    const result = runShellSnippet({
      shell: "bash",
      cwd: rootDir,
      code: findRunbookBashBlock(IMAGE_ROLLBACK_QUERY).code,
      env,
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain(`--image ${VALID_IMAGE_REF}`);
    expect(flyCalls).toContain(
      "image show mach-01 --app example-job-server --json",
    );
    expect(result.stdout).toContain(VALID_IMAGE_REF);
    const expectedTokenLine =
      "api=unset\taccess=unset\ttoken_file=unset\tconfig_dir=unset";
    expect(readFileSync(fakeFly.tokenLogPath, "utf8").trim().split("\n")).toEqual(
      [expectedTokenLine, expectedTokenLine, expectedTokenLine],
    );
  });

  it.runIf(HAS_ZSH)(
    "executes direct-image rollback cleanly in interactive zsh -f -i -c",
    () => {
      const { rootDir, env, fakeFly } = _setupDirectImageRollback({ tempDirs });
      const result = _runInteractiveZsh({
        cwd: rootDir,
        code: findRunbookBashBlock(IMAGE_ROLLBACK_QUERY).code,
        env,
      });

      expect(result.status).toBe(0);
      const flyCalls = readFileSync(fakeFly.logPath, "utf8");
      expect(flyCalls).toContain(
        `--app example-job-server --image ${VALID_IMAGE_REF}`,
      );
      expect(flyCalls).toContain(
        "image show mach-01 --app example-job-server --json",
      );
      expect(result.stderr.toLowerCase()).not.toContain(
        "no such file or directory",
      );
    },
  );

  it.each([
    { label: "mutable tag", imageRef: "registry.fly.io/example-job-server:deployment-01" },
    { label: "other app repository", imageRef: `registry.fly.io/other-app@${VALID_DIGEST}` },
    { label: "short digest", imageRef: "registry.fly.io/example-job-server@sha256:abc123" },
  ])(
    "rejects direct-image rollback for $label before invoking fly deploy",
    ({ imageRef }) => {
      const { rootDir, fakeFly, env } = _createFakeFlyRollbackEnv({
        tempDirs,
        imageRef,
      });
      writeEnvFile({
        dir: rootDir,
        fileName: ".env.job-server.staging",
        values: FLY_ENV,
      });
      const result = runShellSnippet({
        shell: "bash",
        cwd: rootDir,
        code: findRunbookBashBlock(IMAGE_ROLLBACK_QUERY).code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each(AVAILABLE_SHELLS)(
    "rejects malformed unquoted FLY_API_TOKEN in direct-image rollback under outer set -x in %s without leaking or invoking fly",
    (shell) => {
      const { rootDir, fakeFly, env } = _createFakeFlyRollbackEnv({ tempDirs, imageRef: VALID_IMAGE_REF });
      const rawEnvLines = [
        ...Object.entries(FLY_ENV).map(([name, value]) => {
          return `${name}=${value}`;
        }),
        "FLY_API_TOKEN=FlyV1 synthetic-rollback-leak",
      ];
      writeFileSync(join(rootDir, ".env.job-server.staging"), `${rawEnvLines.join("\n")}\n`);
      const result = runShellSnippet({
        shell,
        cwd: rootDir,
        code: findRunbookBashBlock(IMAGE_ROLLBACK_QUERY).code,
        env,
        traceOuter: true,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(existsSync(fakeFly.logPath)).toBe(false);
      [result.stdout, result.stderr].forEach((output) => {
        expect(output).not.toContain("FlyV1");
        expect(output).not.toContain("synthetic-rollback-leak");
      });
    },
  );
});
