import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const EXPANSION_SENTINEL = "SHOULD_NOT_EXPAND";

const BASE_RECOVERY_ENV = {
  /** Target deployment environment name for snapshot validation. */
  ENVIRONMENT: "staging",
  /** Target Fly organization slug for snapshot validation. */
  FLY_ORG: "example-org",
  /** Target Fly application name for snapshot validation. */
  FLY_APP_NAME: "example-job-server",
  /** Target Supabase project reference for snapshot validation. */
  SUPABASE_PROJECT_REF: "proj-ref-1",
  /** Exported variable checked for unintended shell expansion. */
  WORD: EXPANSION_SENTINEL,
} as const;

/** Metadata selecting one fail-closed recovery bash block in the runbook. */
export type RecoveryBlockSpec = {
  /** Human-readable test label for the recovery section. */
  blockLabel: string;
  /** Runbook lookup query passed to `findRunbookBashBlock`. */
  query: { heading: string; step?: string; contains: string };
  /** Snapshot kind for Step 4/7 restores, or `undefined` for rotation. */
  kind: "fly" | "edge" | undefined;
};

const STEP4_RESTORE_BLOCK: RecoveryBlockSpec = {
  blockLabel: "Step 4 Fly restore",
  query: {
    heading: "Steps per environment",
    step: "4.",
    contains: "job-server-fly-restore",
  },
  kind: "fly",
};

const STEP7_RESTORE_BLOCK: RecoveryBlockSpec = {
  blockLabel: "Step 7 Edge restore",
  query: {
    heading: "Steps per environment",
    step: "7.",
    contains: "job-server-edge-restore",
  },
  kind: "edge",
};

const ROTATE_RECOVERY_BLOCK: RecoveryBlockSpec = {
  blockLabel: "Rotation recovery",
  query: {
    heading: "Rotating the shared secret",
    contains: "Prior AVA_JOB_SERVER_SECRET:",
  },
  kind: undefined,
};

const RECOVERY_BLOCKS: readonly RecoveryBlockSpec[] = [
  STEP4_RESTORE_BLOCK,
  STEP7_RESTORE_BLOCK,
  ROTATE_RECOVERY_BLOCK,
];

function _makeRunbookSnippetFromPriorFile(
  options: Readonly<{
    blockCode: string;
    filePath: string;
    inputMode: "file" | "pipe-fd";
  }>,
): { code: string; stdinLine: string } {
  if (options.inputMode === "pipe-fd") {
    return {
      code: `exec 3< <(cat "${options.filePath}")\n${options.blockCode}`,
      stdinLine: "/dev/fd/3",
    };
  }
  return { code: options.blockCode, stdinLine: options.filePath };
}

/** Options for checking secret leak hygiene across outputs and temp files. */
export type SecretLeakCheckOptions = {
  tokens: readonly string[];
  stdout: string;
  stderr: string;
  argvLog: string;
  tmpDir: string;
  histFile?: string;
  keepSnapshotDir?: boolean;
};

function _writeRecoverySnapshot(
  options: Readonly<{
    tmpDir: string;
    kind: "fly" | "edge";
    secretNames: readonly string[];
  }>,
): void {
  const snapDir = join(options.tmpDir, "job-server-before-staging");
  mkdirSync(snapDir, { recursive: true, mode: 0o700 });
  const fileName =
    options.kind === "fly"
      ? "fly-secrets-before.json"
      : "edge-secrets-before.json";
  const target =
    options.kind === "fly"
      ? {
          org: BASE_RECOVERY_ENV.FLY_ORG,
          app: BASE_RECOVERY_ENV.FLY_APP_NAME,
        }
      : { projectRef: BASE_RECOVERY_ENV.SUPABASE_PROJECT_REF };
  const payload = {
    schemaVersion: 1,
    kind: options.kind,
    environment: BASE_RECOVERY_ENV.ENVIRONMENT,
    target,
    secretNames: options.secretNames,
  };
  writeFileSync(join(snapDir, fileName), JSON.stringify(payload));
}

function _expectZeroSecretLeaks(
  options: Readonly<SecretLeakCheckOptions>,
): void {
  const argvText = existsSync(options.argvLog)
    ? readFileSync(options.argvLog, "utf8")
    : "";
  const histText =
    options.histFile !== undefined && existsSync(options.histFile)
      ? readFileSync(options.histFile, "utf8")
      : "";
  options.tokens.forEach((token) => {
    expect(options.stdout).not.toContain(token);
    expect(options.stderr).not.toContain(token);
    expect(argvText).not.toContain(token);
    expect(histText).not.toContain(token);
  });
  const expected =
    options.keepSnapshotDir === true ? ["job-server-before-staging"] : [];
  expect(readdirSync(options.tmpDir)).toEqual(expected);
}

function _expectNoSecretMutations(
  options: Readonly<{ argvLog: string; expectZeroCalls: boolean }>,
): void {
  const argvText = existsSync(options.argvLog)
    ? readFileSync(options.argvLog, "utf8")
    : "";
  expect(argvText).not.toContain("secrets import");
  expect(argvText).not.toContain("secrets unset");
  expect(argvText).not.toContain("secrets deploy");
  expect(argvText).not.toContain("secrets set");
  if (options.expectZeroCalls) {
    expect(argvText).toBe("");
  }
}

function _buildInvalidPriorInput(
  options: Readonly<{
    tempDirs: string[];
    value?: string | Buffer;
    pathMode?: "blank" | "missing" | "dir";
  }>,
): string {
  if (options.value !== undefined) {
    return JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
      tempDirs: options.tempDirs,
      name: "bad.secret",
      value: options.value,
    });
  }
  if (options.pathMode === "blank") {
    return "";
  }
  if (options.pathMode === "dir") {
    return DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  }
  return join(
    DeployScriptsTestFixtures.createTempDir(options.tempDirs),
    "missing.secret",
  );
}

/** Paths and environment prepared for a recovery runbook test execution. */
export type PreparedRecoveryRun = {
  cwd: string;
  tmpDir: string;
  env: Record<string, string>;
  argvLog: string;
  payloadLog: string;
};

function _prepareRecoveryRun(
  options: Readonly<{
    tempDirs: string[];
    extraEnv: Readonly<Record<string, string>>;
    kind?: "fly" | "edge";
    secretNames: readonly string[];
  }>,
): PreparedRecoveryRun {
  const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
    tempDirs: options.tempDirs,
  });
  const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
    tempDirs: options.tempDirs,
    flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
    flyListOut: JSON.stringify([{ Name: "AVA_JOB_SERVER_SECRET" }]),
  });
  const { tmpDir, env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: cli.binDir,
    extra: options.extraEnv,
  });
  if (options.kind !== undefined) {
    _writeRecoverySnapshot({
      tmpDir,
      kind: options.kind,
      secretNames: options.secretNames,
    });
  }
  return {
    cwd: fixture.rootDir,
    tmpDir,
    env,
    argvLog: cli.argvLog,
    payloadLog: cli.payloadLog,
  };
}

function _installStateMutatorCli(
  options: Readonly<{
    binDir: string;
    name: string;
    argvLog: string;
    statePath: string;
  }>,
): void {
  const scriptBody = [
    "#!/bin/sh",
    `printf "${options.name} %s\\n" "$*" >> "${options.argvLog}"`,
    `if [ "$1" = "secrets" ] && [ "$2" != "list" ]; then printf '{"mutated":true}' > "${options.statePath}"; fi`,
    'if [ "$1" = "secrets" ] && [ "$2" = "list" ]; then printf \'[{"Name":"AVA_JOB_SERVER_SECRET"}]\'; fi',
    "exit 0",
    "",
  ].join("\n");
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir: options.binDir,
    name: options.name,
    scriptBody,
  });
}

function _installStatefulSecretClis(
  options: Readonly<{
    tempDirs: string[];
    flyState: Readonly<Record<string, string>>;
    edgeState: Readonly<Record<string, string>>;
  }>,
): {
  binDir: string;
  flyStatePath: string;
  edgeStatePath: string;
  argvLog: string;
} {
  const dir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const flyStatePath = join(dir, "fly-state.json");
  const edgeStatePath = join(dir, "edge-state.json");
  const argvLog = join(dir, "argv.log");
  writeFileSync(flyStatePath, JSON.stringify(options.flyState));
  writeFileSync(edgeStatePath, JSON.stringify(options.edgeState));
  _installStateMutatorCli({
    binDir,
    name: "fly",
    argvLog,
    statePath: flyStatePath,
  });
  _installStateMutatorCli({
    binDir,
    name: "supabase",
    argvLog,
    statePath: edgeStatePath,
  });
  return { binDir, flyStatePath, edgeStatePath, argvLog };
}

/** Paths, environment, and baseline states for stateful invariance tests. */
export type PreparedStatefulInvarianceRun = {
  cwd: string;
  tmpDir: string;
  env: Record<string, string>;
  flyBefore: Record<string, string>;
  edgeBefore: Record<string, string>;
  flyStatePath: string;
  edgeStatePath: string;
  argvLog: string;
};

const DEFAULT_FLY_STATE = { AVA_JOB_SERVER_SECRET: "CURRENT_FLY_SECRET" };
const DEFAULT_EDGE_STATE = {
  AVA_JOB_SERVER_URL: "https://current.fly.dev",
  AVA_JOB_SERVER_SECRET: "CURRENT_EDGE_SECRET",
};

function _prepareStatefulInvarianceRun(
  options: Readonly<{
    tempDirs: string[];
    extraEnv: Readonly<Record<string, string>>;
    snapshotKeys: readonly string[];
  }>,
): PreparedStatefulInvarianceRun {
  const { tempDirs, extraEnv, snapshotKeys } = options;
  const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
    tempDirs,
  });
  const flyBefore = { ...DEFAULT_FLY_STATE };
  const edgeBefore = { ...DEFAULT_EDGE_STATE };
  const cli = _installStatefulSecretClis({
    tempDirs,
    flyState: flyBefore,
    edgeState: edgeBefore,
  });
  const { tmpDir, env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
    tempDirs,
    binDir: cli.binDir,
    extra: extraEnv,
  });
  if (snapshotKeys.length > 0) {
    _writeRecoverySnapshot({ tmpDir, kind: "edge", secretNames: snapshotKeys });
  }
  return {
    cwd: fixture.rootDir,
    tmpDir,
    env,
    flyBefore,
    edgeBefore,
    flyStatePath: cli.flyStatePath,
    edgeStatePath: cli.edgeStatePath,
    argvLog: cli.argvLog,
  };
}

/**
 * Prepares recovery scenarios and checks that dotenv encoding preserves literal
 * values without exposing them.
 */
export const JobServerFlyRunbookDotenvEncodingTestFixtures = {
  /** Sentinel exported as `WORD` to detect unintended variable expansion. */
  EXPANSION_SENTINEL,
  /** Shared environment variables for dotenv recovery integration tests. */
  BASE_RECOVERY_ENV,
  /** Runbook block metadata for Step 4 Fly restore recovery tests. */
  STEP4_RESTORE_BLOCK,
  /** Runbook block metadata for Step 7 Edge restore recovery tests. */
  STEP7_RESTORE_BLOCK,
  /** Runbook block metadata for secret rotation recovery tests. */
  ROTATE_RECOVERY_BLOCK,
  /** All three fail-closed recovery bash blocks covered by dotenv tests. */
  RECOVERY_BLOCKS,
  /**
   * Prepares a shell snippet and stdin line for a prior-secret file or
   * pipe-backed `/dev/fd/3` descriptor. Used by dotenv recovery test suites.
   */
  makeRunbookSnippetFromPriorFile: _makeRunbookSnippetFromPriorFile,
  /** Writes an identity-bound staging snapshot JSON for Fly or Edge restore. */
  writeRecoverySnapshot: _writeRecoverySnapshot,
  /** Asserts no secret tokens leaked to outputs, argv, HISTFILE, or TMPDIR. */
  expectZeroSecretLeaks: _expectZeroSecretLeaks,
  /**
   * Asserts no mutating `fly` or `supabase` secret commands ran in `argvLog`.
   */
  expectNoSecretMutations: _expectNoSecretMutations,
  /** Builds a stdin line pointing to an invalid secret file or invalid path. */
  buildInvalidPriorInput: _buildInvalidPriorInput,
  /**
   * Sets up a temp deploy checkout, recording recovery CLIs, test env, and
   * optional snapshot file for recovery runbook integration tests.
   */
  prepareRecoveryRun: _prepareRecoveryRun,
  /**
   * Installs stateful fake `fly` and `supabase` CLIs that mark their state JSON
   * mutated if any non-list `secrets` command runs. Used for invariance tests.
   */
  installStatefulSecretClis: _installStatefulSecretClis,
  /**
   * Prepares a checkout, stateful fake `fly`/`supabase` CLIs, baseline state
   * payloads, and optional edge snapshot for stateful invariance tests.
   */
  prepareStatefulInvarianceRun: _prepareStatefulInvarianceRun,
};
