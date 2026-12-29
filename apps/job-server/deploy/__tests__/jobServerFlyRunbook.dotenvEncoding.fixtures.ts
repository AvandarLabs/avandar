/** Shared fixture helpers for dotenv recovery and stateful invariance tests. */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import {
  createDeployCheckoutFixture,
  createTempDir,
} from "./deployScripts.fixtures";
import {
  createRunbookTestEnv,
  writeMockCli,
} from "./jobServerFlyRunbook.fixtures";
import {
  installRecoveryClis,
  writePriorSecretFile,
} from "./jobServerFlyRunbook.recovery.fixtures";

const SNAPSHOT_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
  SUPABASE_PROJECT_REF: "proj-ref-1",
};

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

/** Writes an identity-bound staging snapshot JSON for Fly or Edge restore. */
export function writeRecoverySnapshot(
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
      ? { org: SNAPSHOT_ENV.FLY_ORG, app: SNAPSHOT_ENV.FLY_APP_NAME }
      : { projectRef: SNAPSHOT_ENV.SUPABASE_PROJECT_REF };
  const payload = {
    schemaVersion: 1,
    kind: options.kind,
    environment: SNAPSHOT_ENV.ENVIRONMENT,
    target,
    secretNames: options.secretNames,
  };
  writeFileSync(join(snapDir, fileName), JSON.stringify(payload));
}

/** Asserts no secret tokens leaked to outputs, argv, HISTFILE, or TMPDIR. */
export function expectZeroSecretLeaks(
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

/** Builds a stdin line pointing to an invalid secret file or invalid path. */
export function buildInvalidPriorInput(
  options: Readonly<{
    tempDirs: string[];
    value?: string;
    pathMode?: "blank" | "missing" | "dir";
  }>,
): string {
  if (options.value !== undefined) {
    return writePriorSecretFile({
      tempDirs: options.tempDirs,
      name: "bad.secret",
      value: options.value,
    });
  }
  if (options.pathMode === "blank") {
    return "";
  }
  if (options.pathMode === "dir") {
    return createTempDir(options.tempDirs);
  }
  return join(createTempDir(options.tempDirs), "missing.secret");
}

/** Paths and environment prepared for a recovery runbook test execution. */
export type PreparedRecoveryRun = {
  cwd: string;
  tmpDir: string;
  env: Record<string, string>;
  argvLog: string;
  payloadLog: string;
};

/**
 * Sets up a temp deploy checkout, recording recovery CLIs, test env, and
 * optional snapshot file for recovery runbook integration tests.
 */
export function prepareRecoveryRun(
  options: Readonly<{
    tempDirs: string[];
    extraEnv: Readonly<Record<string, string>>;
    kind?: "fly" | "edge";
    secretNames: readonly string[];
  }>,
): PreparedRecoveryRun {
  const fixture = createDeployCheckoutFixture({ tempDirs: options.tempDirs });
  const cli = installRecoveryClis({
    tempDirs: options.tempDirs,
    flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
    flyListOut: JSON.stringify([{ Name: "AVA_JOB_SERVER_SECRET" }]),
  });
  const { tmpDir, env } = createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: cli.binDir,
    extra: options.extraEnv,
  });
  if (options.kind !== undefined) {
    writeRecoverySnapshot({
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
  writeMockCli({ binDir: options.binDir, name: options.name, scriptBody });
}

/**
 * Installs stateful fake `fly` and `supabase` CLIs that mark their state JSON
 * mutated if any non-list `secrets` command runs. Used for invariance tests.
 */
export function installStatefulSecretClis(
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
  const dir = createTempDir(options.tempDirs);
  const binDir = createTempDir(options.tempDirs);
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
