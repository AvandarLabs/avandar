/** Tests for Step 4 Fly secrets restore machine-entry schema validation. */
import {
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

const FLY_RESTORE_QUERY = {
  heading: "Steps per environment",
  step: "4.",
  contains: "job-server-fly-restore",
};
const BASE_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
};

function _writeFlySnapshot(tmpDir: string): void {
  const snapDir = join(tmpDir, "job-server-before-staging");
  mkdirSync(snapDir, { recursive: true, mode: 0o700 });
  writeFileSync(
    join(snapDir, "fly-secrets-before.json"),
    JSON.stringify({
      schemaVersion: 1,
      kind: "fly",
      environment: BASE_ENV.ENVIRONMENT,
      target: { org: BASE_ENV.FLY_ORG, app: BASE_ENV.FLY_APP_NAME },
      secretNames: ["SUPABASE_URL"],
    }),
  );
}

describe("job-server-fly-runbook.md Step 4 Fly restore machine shape", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  const runRestore = (machineListOut: string) => {
    const block =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(FLY_RESTORE_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
      tempDirs,
      flyMachineListOut: machineListOut,
    });
    const { tmpDir, env } =
      JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });
    _writeFlySnapshot(tmpDir);
    const priorUrl =
      JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
        tempDirs,
        name: "fly-url.secret",
        value: "https://prior.supabase.co",
      });
    const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
      stdin: `${priorUrl}\n`,
    });
    return { cli, result };
  };

  it.each([
    { label: "singleton null entry", machineListOut: "[null]" },
    { label: "singleton empty object", machineListOut: "[{}]" },
    { label: "singleton empty id", machineListOut: '[{"id":""}]' },
    { label: "singleton whitespace id", machineListOut: '[{"id":"   "}]' },
    { label: "singleton string element", machineListOut: '["mach-01"]' },
  ])(
    "fails non-zero on $label before any Fly secret mutation",
    ({ machineListOut }) => {
      const { cli, result } = runRestore(machineListOut);

      expect(result.status).toBeGreaterThan(0);
      const argvText = existsSync(cli.argvLog)
        ? readFileSync(cli.argvLog, "utf8")
        : "";
      expect(argvText).not.toContain("secrets import");
      expect(argvText).not.toContain("secrets unset");
      expect(argvText).not.toContain("secrets deploy");
    },
  );

  it("stages secrets without deploying when machine list is verified empty []", () => {
    const { cli, result } = runRestore("[]");

    expect(result.status).toBe(0);
    const argvText = readFileSync(cli.argvLog, "utf8");
    expect(argvText).toContain(
      "secrets import --app example-job-server --stage",
    );
    expect(argvText).toContain(
      "secrets unset --app example-job-server --stage",
    );
    expect(argvText).not.toContain("secrets deploy");
  });

  it("stages and deploys secrets when machine list is a valid singleton machine object", () => {
    const { cli, result } = runRestore('[{"id":"mach-01"}]');

    expect(result.status).toBe(0);
    const argvText = readFileSync(cli.argvLog, "utf8");
    expect(argvText).toContain(
      "secrets import --app example-job-server --stage",
    );
    expect(argvText).toContain(
      "secrets unset --app example-job-server --stage",
    );
    expect(argvText).toContain("secrets deploy --app example-job-server");
  });
});
