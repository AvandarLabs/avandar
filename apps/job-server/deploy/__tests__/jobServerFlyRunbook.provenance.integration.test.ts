/** Tests for canonical Fly provenance and direct-image rollback guards. */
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
  createRunbookTestEnv,
  findRunbookBashBlock,
  runShellSnippet,
  writeMockCli,
} from "./jobServerFlyRunbook.fixtures";
import { installAcceptanceClis } from "./jobServerFlyRunbook.recovery.fixtures";

const PROVENANCE_QUERY = {
  heading: "Steps per environment",
  step: "6.",
  contains: "fly image show",
};
const IMAGE_ROLLBACK_QUERY = {
  heading: "Rolling back",
  contains: '--image "$IMAGE_REF"',
};
const CLEAN_SHA = "0123456789abcdef0123456789abcdef01234567";
const VALID_DIGEST = `sha256:${"a".repeat(64)}`;
const CANONICAL_IMAGE_REF = `registry.fly.io/example-job-server@${VALID_DIGEST}`;

function _buildImageEntry(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    MachineID: "mach-01",
    Registry: "registry.fly.io",
    Repository: "example-job-server",
    Tag: "deployment-01",
    Digest: VALID_DIGEST,
    Labels: JSON.stringify({
      "org.opencontainers.image.revision": CLEAN_SHA,
    }),
    ...overrides,
  };
}

function _buildStrictFlyScript(
  options: Readonly<{
    argvLog: string;
    machineListPath: string;
    imagePath: string;
  }>,
): string {
  return [
    "#!/bin/sh",
    `printf "fly %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "machine" ] && [ "$2" = "list" ]; then',
    `  cat "${options.machineListPath}"`,
    "  exit 0",
    "fi",
    'if [ "$1" = "image" ] && [ "$2" = "show" ]; then',
    '  case "${3:-}" in',
    '    "" | --*)',
    "      printf 'Error: GetLatestImageDetails requires an image tag\\n' >&2",
    "      exit 1",
    "      ;;",
    "  esac",
    `  cat "${options.imagePath}"`,
    "  exit 0",
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

function _installStrictRollbackFly(
  options: Readonly<{
    tempDirs: string[];
    imageShowJson: string;
    machineListJson?: string;
  }>,
): { binDir: string; argvLog: string } {
  const dir = createTempDir(options.tempDirs);
  const binDir = createTempDir(options.tempDirs);
  const argvLog = join(dir, "fly.log");
  const machineListPath = join(dir, "machines.json");
  const imagePath = join(dir, "image.json");
  writeFileSync(
    machineListPath,
    options.machineListJson ?? JSON.stringify([{ id: "mach-01" }]),
  );
  writeFileSync(imagePath, options.imageShowJson);
  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildStrictFlyScript({ argvLog, machineListPath, imagePath }),
  });
  return { binDir, argvLog };
}

describe("job-server-fly-runbook.md canonical provenance and rollback guards", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("canonical Fly provenance identity", () => {
    it.each([
      {
        label: "alternate registry",
        entry: _buildImageEntry({ Registry: "other.registry.example" }),
      },
      {
        label: "prefixed repository",
        entry: _buildImageEntry({ Repository: "other-org/example-job-server" }),
      },
      {
        label: "empty MachineID",
        entry: _buildImageEntry({ MachineID: "" }),
      },
      {
        label: "whitespace MachineID",
        entry: _buildImageEntry({ MachineID: "   " }),
      },
      {
        label: "omitted MachineID",
        entry: Object.fromEntries(
          Object.entries(_buildImageEntry()).filter(([key]) => {
            return key !== "MachineID";
          }),
        ),
      },
    ])("rejects $label with non-zero exit", ({ entry }) => {
      const block = findRunbookBashBlock(PROVENANCE_QUERY);
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const cli = installAcceptanceClis({
        tempDirs,
        imageShowJson: JSON.stringify([entry]),
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: {
          FLY_APP_NAME: "example-job-server",
          EXPECTED_COMMIT: CLEAN_SHA,
        },
      });

      const result = runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
    });

    it("passes canonical Fly identity and prints exact machine, commit, and digest reference", () => {
      const block = findRunbookBashBlock(PROVENANCE_QUERY);
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const entry = _buildImageEntry();
      const cli = installAcceptanceClis({
        tempDirs,
        imageShowJson: JSON.stringify(entry),
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: {
          FLY_APP_NAME: "example-job-server",
          EXPECTED_COMMIT: CLEAN_SHA,
          MACHINE_ID: "mach-01",
        },
      });

      const result = runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
      });

      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(
        `mach-01 ${CLEAN_SHA} ${CANONICAL_IMAGE_REF}`,
      );
      expect(readFileSync(cli.argvLog, "utf8")).toContain(
        "fly image show mach-01 --app example-job-server --json",
      );
    });
  });

  describe("direct-image rollback SHA pre-validation and round-trip", () => {
    it.each([
      { label: "non-hex string", expectedCommit: "not-a-sha" },
      { label: "dirty commit suffix", expectedCommit: `${CLEAN_SHA}-dirty` },
    ])(
      "rejects malformed EXPECTED_COMMIT ($label) before invoking fly deploy",
      ({ expectedCommit }) => {
        const block = findRunbookBashBlock(IMAGE_ROLLBACK_QUERY);
        const { rootDir } = createDeployCheckoutFixture({
          tempDirs,
          gitCommit: true,
        });
        writeEnvFile({
          dir: rootDir,
          fileName: ".env.job-server.staging",
          values: FLY_ENV,
        });
        const fakeFly = createFakeFly({ tempDirs });
        const { env } = createRunbookTestEnv({
          tempDirs,
          binDir: fakeFly.fakeBin,
          extra: {
            ENVIRONMENT: "staging",
            IMAGE_REF: CANONICAL_IMAGE_REF,
            EXPECTED_COMMIT: expectedCommit,
            FAKE_FLY_LOG: fakeFly.logPath,
            FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
            FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
          },
        });

        const result = runShellSnippet({
          shell: "bash",
          cwd: rootDir,
          code: block.code,
          env,
        });

        expect(result.status).toBeGreaterThan(0);
        expect(existsSync(fakeFly.logPath)).toBe(false);
      },
    );

    it.each([
      { label: "with explicit MACHINE_ID", passMachineId: true },
      {
        label: "resolving singleton MACHINE_ID from machine list",
        passMachineId: false,
      },
    ])(
      "round-trips Step 6 provenance output into digest-only direct-image rollback $label",
      ({ passMachineId }) => {
        const step6Block = findRunbookBashBlock(PROVENANCE_QUERY);
        const rollbackBlock = findRunbookBashBlock(IMAGE_ROLLBACK_QUERY);
        const { rootDir } = createDeployCheckoutFixture({
          tempDirs,
          gitCommit: true,
        });
        writeEnvFile({
          dir: rootDir,
          fileName: ".env.job-server.staging",
          values: FLY_ENV,
        });
        const step6Cli = installAcceptanceClis({
          tempDirs,
          imageShowJson: JSON.stringify(_buildImageEntry()),
        });
        const step6Env = createRunbookTestEnv({
          tempDirs,
          binDir: step6Cli.binDir,
          extra: {
            FLY_APP_NAME: "example-job-server",
            EXPECTED_COMMIT: CLEAN_SHA,
            MACHINE_ID: "mach-01",
          },
        });
        const step6Result = runShellSnippet({
          shell: "bash",
          cwd: rootDir,
          code: step6Block.code,
          env: step6Env.env,
        });
        expect(step6Result.status).toBe(0);
        const [printedMachine, printedCommit, printedRef] = step6Result.stdout
          .trim()
          .split(/\s+/);
        expect(printedMachine).toBe("mach-01");
        expect(printedCommit).toBe(CLEAN_SHA);
        expect(printedRef).toBe(CANONICAL_IMAGE_REF);

        const digestOnlyEntry = _buildImageEntry({ Tag: "" });
        const rollbackCli = _installStrictRollbackFly({
          tempDirs,
          imageShowJson: JSON.stringify(digestOnlyEntry),
        });
        const rollbackEnv = createRunbookTestEnv({
          tempDirs,
          binDir: rollbackCli.binDir,
          extra: {
            ENVIRONMENT: "staging",
            IMAGE_REF: printedRef ?? "",
            EXPECTED_COMMIT: printedCommit ?? "",
            ...(passMachineId ? { MACHINE_ID: printedMachine ?? "" } : {}),
          },
        });

        const rollbackResult = runShellSnippet({
          shell: "bash",
          cwd: rootDir,
          code: rollbackBlock.code,
          env: rollbackEnv.env,
        });

        expect(rollbackResult.status).toBe(0);
        const flyCalls = readFileSync(rollbackCli.argvLog, "utf8");
        expect(flyCalls).toContain(
          `--app example-job-server --image ${CANONICAL_IMAGE_REF}`,
        );
        expect(flyCalls).toContain(
          "fly image show mach-01 --app example-job-server --json",
        );
        expect(rollbackResult.stdout.trim()).toBe(
          `mach-01 ${CLEAN_SHA} ${CANONICAL_IMAGE_REF}`,
        );
      },
    );
  });
});
