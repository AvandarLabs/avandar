/** Behavioral tests for structured secret snapshots and target identity. */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const BASE_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
  SUPABASE_PROJECT_REF: "proj-ref-1",
};
const FLY_SNAP_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "secrets-snapshot.mjs save",
};
const EDGE_SNAP_QUERY = {
  heading: "Steps per environment",
  step: "7.",
  contains: "secrets-snapshot.mjs save",
};
const FLY_RESTORE_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "job-server-fly-restore",
};
const EDGE_RESTORE_QUERY = {
  heading: "Steps per environment",
  step: "7.",
  contains: "job-server-edge-restore",
};

describe("job-server-fly-runbook.md structured secret snapshots", () => {
  const tempDirs: string[] = [];
  const lockedDirs: string[] = [];

  afterEach(() => {
    lockedDirs.splice(0).forEach((dir) => {
      if (existsSync(dir)) {
        chmodSync(dir, 0o700);
      }
    });
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it("classifies and restores pre-existing Fly secrets when FLY_JSON=1 is set", () => {
    const snapBlock =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(FLY_SNAP_QUERY);
    const restoreBlock =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(FLY_RESTORE_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
      tempDirs,
      flyListOut: JSON.stringify([{ Name: "SUPABASE_URL" }]),
      flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
    });
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: { ...BASE_ENV, FLY_JSON: "1" },
    });

    const snapRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: snapBlock.code,
      env,
    });
    expect(snapRes.status).toBe(0);

    const priorUrl =
      JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
        tempDirs,
        name: "fly-url.secret",
        value: "https://prior.supabase.co",
      });
    const restoreRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: restoreBlock.code,
      env,
      stdin: `${priorUrl}\n`,
    });
    expect(restoreRes.status).toBe(0);
    expect(readFileSync(cli.payloadLog, "utf8")).toContain(
      "SUPABASE_URL=https://prior.supabase.co",
    );
    expect(readFileSync(cli.argvLog, "utf8")).not.toContain(
      "unset --app example-job-server --stage SUPABASE_URL",
    );
  });

  it.each([
    {
      label: "Fly snapshot malformed stdout",
      query: FLY_SNAP_QUERY,
      fileName: "fly-secrets-before.json",
      flyListOut: "NAME DIGEST\nSUPABASE_URL abc\n",
      supabaseListOut: "[]",
    },
    {
      label: "edge snapshot malformed stdout",
      query: EDGE_SNAP_QUERY,
      fileName: "edge-secrets-before.json",
      flyListOut: "[]",
      supabaseListOut: "NAME | DIGEST\nAVA_JOB_SERVER_URL | abc\n",
    },
  ])(
    "fails non-zero and writes no file on $label",
    ({ query, fileName, flyListOut, supabaseListOut }) => {
      const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
      });
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
        flyListOut,
        supabaseListOut,
      });
      const { tmpDir, env } =
        JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: BASE_ENV,
        });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(
        existsSync(join(tmpDir, "job-server-before-staging", fileName)),
      ).toBe(false);
    },
  );

  it("fails non-zero on corrupt snapshot during restore before invoking mutating CLIs", () => {
    const restoreBlock =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(EDGE_RESTORE_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
      tempDirs,
    });
    const { tmpDir, env } =
      JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });
    const snapDir = join(tmpDir, "job-server-before-staging");
    mkdirSync(snapDir, { recursive: true, mode: 0o700 });
    writeFileSync(join(snapDir, "edge-secrets-before.json"), "{corrupt");

    const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: restoreBlock.code,
      env,
    });

    expect(result.status).toBeGreaterThan(0);
    expect(existsSync(cli.argvLog)).toBe(false);
  });

  it("exits non-zero when snapshot directory is read-only (0500)", () => {
    const snapBlock =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(FLY_SNAP_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
      tempDirs,
      flyListOut: JSON.stringify([{ Name: "SUPABASE_URL" }]),
    });
    const { tmpDir, env } =
      JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });
    const snapDir = join(tmpDir, "job-server-before-staging");
    mkdirSync(snapDir, { recursive: true, mode: 0o700 });
    chmodSync(snapDir, 0o500);
    lockedDirs.push(snapDir);

    const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: snapBlock.code,
      env,
    });

    expect(result.status).toBeGreaterThan(0);
    expect(result.stderr).not.toContain("Keeping existing snapshot");
  });

  it.each([
    {
      label: "different FLY_APP_NAME",
      snapQuery: FLY_SNAP_QUERY,
      restoreQuery: FLY_RESTORE_QUERY,
      conflictEnv: { ...BASE_ENV, FLY_APP_NAME: "other-app" },
    },
    {
      label: "different FLY_ORG",
      snapQuery: FLY_SNAP_QUERY,
      restoreQuery: FLY_RESTORE_QUERY,
      conflictEnv: { ...BASE_ENV, FLY_ORG: "other-org" },
    },
    {
      label: "different SUPABASE_PROJECT_REF",
      snapQuery: EDGE_SNAP_QUERY,
      restoreQuery: EDGE_RESTORE_QUERY,
      conflictEnv: { ...BASE_ENV, SUPABASE_PROJECT_REF: "other-ref" },
    },
  ])(
    "rejects conflicting target identity ($label) on snapshot rerun and restore",
    ({ snapQuery, restoreQuery, conflictEnv }) => {
      const snapBlock =
        JobServerFlyRunbookTestFixtures.findRunbookBashBlock(snapQuery);
      const restoreBlock =
        JobServerFlyRunbookTestFixtures.findRunbookBashBlock(restoreQuery);
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
      });
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
        flyListOut: JSON.stringify([{ Name: "SUPABASE_URL" }]),
        flyMachineListOut: JSON.stringify([{ id: "mach-01" }]),
        supabaseListOut: JSON.stringify([{ name: "AVA_JOB_SERVER_URL" }]),
      });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });
      expect(
        JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: snapBlock.code,
          env,
        }).status,
      ).toBe(0);

      const conflictRunEnv = { ...env, ...conflictEnv };
      expect(
        JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: snapBlock.code,
          env: conflictRunEnv,
        }).status,
      ).toBeGreaterThan(0);

      const priorExample =
        JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
          tempDirs,
          name: "prior-example.secret",
          value: "https://prior.example",
        });
      expect(
        JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: restoreBlock.code,
          env: conflictRunEnv,
          stdin: `${priorExample}\n`,
        }).status,
      ).toBeGreaterThan(0);
    },
  );
});
