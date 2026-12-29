/** Behavioral tests for Fly runbook snapshots, restore, and rotation. */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { createDeployCheckoutFixture } = DeployScriptsTestFixtures;

const RECOVERY_ENV = {
  ENVIRONMENT: "staging",
  FLY_ORG: "example-org",
  FLY_APP_NAME: "example-job-server",
  SUPABASE_PROJECT_REF: "proj-ref-1",
};

function _writeJsonSnapshot(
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
      ? { org: RECOVERY_ENV.FLY_ORG, app: RECOVERY_ENV.FLY_APP_NAME }
      : { projectRef: RECOVERY_ENV.SUPABASE_PROJECT_REF };
  writeFileSync(
    join(snapDir, fileName),
    `${JSON.stringify({
      schemaVersion: 1,
      kind: options.kind,
      environment: RECOVERY_ENV.ENVIRONMENT,
      target,
      secretNames: options.secretNames,
    })}\n`,
  );
}

describe("job-server-fly-runbook.md snapshots, restore, and rotation", () => {
  const tempDirs: string[] = [];
  const makeEnv = (binDir: string) => {
    return JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir,
      extra: RECOVERY_ENV,
    });
  };
  const priorStdin = (values: readonly string[]) => {
    return values
      .map((value, idx) => {
        return `${JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({ tempDirs, name: `p-${idx}.secret`, value })}\n`;
      })
      .join("");
  };

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe.each([
    {
      name: "Step 4 Fly secrets snapshot",
      query: {
        heading: "Steps per environment",
        step: "4.",
        contains: "secrets-snapshot.mjs save",
      },
      fileName: "fly-secrets-before.json",
      firstOut: JSON.stringify([{ Name: "EXISTING_KEY" }]),
      secondOut: JSON.stringify([{ Name: "CHANGED_KEY" }]),
      cliKey: "fly" as const,
    },
    {
      name: "Step 7 edge secrets snapshot",
      query: {
        heading: "Steps per environment",
        step: "7.",
        contains: "secrets-snapshot.mjs save",
      },
      fileName: "edge-secrets-before.json",
      firstOut: JSON.stringify([{ name: "EXISTING_EDGE" }]),
      secondOut: JSON.stringify([{ name: "CHANGED_EDGE" }]),
      cliKey: "supabase" as const,
    },
  ])(
    "atomic no-clobber $name",
    ({ query, fileName, firstOut, secondOut, cliKey }) => {
      it.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
        "creates 0700 dir and 0600 file once and preserves it on rerun in %s",
        (shell) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const fixture = createDeployCheckoutFixture({ tempDirs });
          const firstCli =
            JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
              tempDirs,
              flyListOut: cliKey === "fly" ? firstOut : "[]",
              supabaseListOut: cliKey === "supabase" ? firstOut : "[]",
            });
          const { tmpDir, env } = makeEnv(firstCli.binDir);

          const firstRun = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: fixture.rootDir,
            code: block.code,
            env,
          });
          expect(firstRun.status).toBe(0);

          const snapDir = join(tmpDir, "job-server-before-staging");
          const snapFile = join(snapDir, fileName);
          expect(statSync(snapDir).mode & 0o777).toBe(0o700);
          expect(statSync(snapFile).mode & 0o777).toBe(0o600);
          const original = readFileSync(snapFile, "utf8");
          expect(original).toContain("EXISTING_");

          const secondCli =
            JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
              tempDirs,
              flyListOut: cliKey === "fly" ? secondOut : "[]",
              supabaseListOut: cliKey === "supabase" ? secondOut : "[]",
            });
          const secondRun = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: fixture.rootDir,
            code: block.code,
            env: {
              ...env,
              PATH: `${secondCli.binDir}:${process.env.PATH ?? ""}`,
            },
          });
          expect(secondRun.status).toBe(0);
          expect(readFileSync(snapFile, "utf8")).toBe(original);
        },
      );

      it.each([
        { label: "failed listing", rc: 1, out: '[{"Name":"KEY"}]' },
        { label: "empty stdout", rc: 0, out: "" },
      ])(
        "exits non-zero on $label and leaves no snapshot file",
        ({ rc, out }) => {
          const block =
            JobServerFlyRunbookTestFixtures.findRunbookBashBlock(query);
          const fixture = createDeployCheckoutFixture({ tempDirs });
          const cli =
            JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
              tempDirs,
              flyListOut: cliKey === "fly" ? out : "[]",
              flyListRc: cliKey === "fly" ? rc : 0,
              supabaseListOut: cliKey === "supabase" ? out : "[]",
              supabaseListRc: cliKey === "supabase" ? rc : 0,
            });
          const { tmpDir, env } = makeEnv(cli.binDir);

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
    },
  );

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "Step 7 edge 4-case undo/restore in %s",
    (shell) => {
      it.each([
        {
          label: "neither key pre-existed",
          secretNames: ["OTHER_KEY"],
          priorValues: [],
          restoredKeys: [],
          unsetKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        },
        {
          label: "both keys pre-existed",
          secretNames: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
          priorValues: ["https://prior.fly.dev", "PRIOR_EDGE_SECRET_77"],
          restoredKeys: [
            "AVA_JOB_SERVER_URL=https://prior.fly.dev",
            "AVA_JOB_SERVER_SECRET=PRIOR_EDGE_SECRET_77",
          ],
          unsetKeys: [],
        },
        {
          label: "url-only pre-existed",
          secretNames: ["AVA_JOB_SERVER_URL"],
          priorValues: ["https://prior.fly.dev"],
          restoredKeys: ["AVA_JOB_SERVER_URL=https://prior.fly.dev"],
          unsetKeys: ["AVA_JOB_SERVER_SECRET"],
        },
        {
          label: "secret-only pre-existed",
          secretNames: ["AVA_JOB_SERVER_SECRET"],
          priorValues: ["PRIOR_EDGE_SECRET_77"],
          restoredKeys: ["AVA_JOB_SERVER_SECRET=PRIOR_EDGE_SECRET_77"],
          unsetKeys: ["AVA_JOB_SERVER_URL"],
        },
      ])(
        "restores pre-existing keys via --env-file and unsets added keys when $label",
        ({ secretNames, priorValues, restoredKeys, unsetKeys }) => {
          const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
            heading: "Steps per environment",
            step: "7.",
            contains: "job-server-edge-restore",
          });
          const fixture = createDeployCheckoutFixture({ tempDirs });
          const cli =
            JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
              tempDirs,
            });
          const { tmpDir, env } = makeEnv(cli.binDir);
          _writeJsonSnapshot({ tmpDir, kind: "edge", secretNames });

          const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
            shell,
            cwd: fixture.rootDir,
            code: block.code,
            env,
            stdin: priorStdin(priorValues),
          });

          expect(result.status).toBe(0);
          const argvText = readFileSync(cli.argvLog, "utf8");
          expect(argvText).not.toContain("PRIOR_EDGE_SECRET_77");
          if (restoredKeys.length > 0) {
            const payload = readFileSync(cli.payloadLog, "utf8");
            restoredKeys.forEach((line) => {
              expect(payload).toContain(line);
            });
          } else {
            expect(argvText).not.toContain("supabase secrets set");
          }
          if (unsetKeys.length > 0) {
            expect(argvText).toContain(
              `supabase secrets unset --project-ref proj-ref-1 ${unsetKeys.join(" ")}`,
            );
          } else {
            expect(argvText).not.toContain("supabase secrets unset");
          }
        },
      );
    },
  );

  it.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "restores pre-existing Fly keys via stdin, unsets added keys, and deploys when a machine exists in %s",
    (shell) => {
      const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
        heading: "Steps per environment",
        step: "4.",
        contains: "job-server-fly-restore",
      });
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
        flyMachineListOut: JSON.stringify([{ id: "machine-123" }]),
      });
      const { tmpDir, env } = makeEnv(cli.binDir);
      _writeJsonSnapshot({
        tmpDir,
        kind: "fly",
        secretNames: ["SUPABASE_URL"],
      });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell,
        cwd: fixture.rootDir,
        code: block.code,
        env,
        stdin: priorStdin(["https://prior.supabase.co"]),
      });

      expect(result.status).toBe(0);
      const argvText = readFileSync(cli.argvLog, "utf8");
      expect(argvText).toContain(
        "fly secrets import --app example-job-server --stage",
      );
      expect(argvText).toContain(
        "fly secrets unset --app example-job-server --stage SB_SECRET_KEY AVA_JOB_SERVER_SECRET",
      );
      expect(argvText).toContain("fly secrets deploy --app example-job-server");
      expect(argvText).not.toContain("https://prior.supabase.co");
      expect(readFileSync(cli.payloadLog, "utf8")).toContain(
        "SUPABASE_URL=https://prior.supabase.co",
      );
    },
  );

  describe("guarded secret rotation", () => {
    it("stops before invoking supabase when fly secrets import fails", () => {
      const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
        heading: "Rotating the shared secret",
        contains: "New AVA_JOB_SERVER_SECRET:",
      });
      const fixture = createDeployCheckoutFixture({ tempDirs });
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
        flyImportRc: 1,
      });
      const { env } = makeEnv(cli.binDir);
      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
        stdin: "NEW_SECRET_111\n",
      });

      expect(result.status).toBeGreaterThan(0);
      expect(readFileSync(cli.argvLog, "utf8")).not.toContain("supabase");
    });

    it.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
      "fails when supabase fails after Fly import, and restore block restores prior Fly secret via stdin in %s",
      (shell) => {
        const rotateBlock =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
            heading: "Rotating the shared secret",
            contains: "New AVA_JOB_SERVER_SECRET:",
          });
        const restoreBlock =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
            heading: "Rotating the shared secret",
            contains: "Prior AVA_JOB_SERVER_SECRET:",
          });
        const fixture = createDeployCheckoutFixture({ tempDirs });
        const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis(
          { tempDirs, supabaseSetRc: 1 },
        );
        const { env } = makeEnv(cli.binDir);
        const rotateResult = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code: rotateBlock.code,
          env,
          stdin: "NEW_SECRET_111\n",
        });
        expect(rotateResult.status).toBeGreaterThan(0);

        const restoreCli =
          JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
            tempDirs,
            flyListOut: JSON.stringify([{ Name: "AVA_JOB_SERVER_SECRET" }]),
          });
        const restoreEnv = makeEnv(restoreCli.binDir);
        const restoreResult = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          cwd: fixture.rootDir,
          code: restoreBlock.code,
          env: restoreEnv.env,
          stdin: priorStdin(["PRIOR_ROTATE_SECRET_999"]),
          traceOuter: true,
        });
        expect(restoreResult.status).toBe(0);
        expect(readFileSync(restoreCli.payloadLog, "utf8")).toContain(
          "AVA_JOB_SERVER_SECRET=PRIOR_ROTATE_SECRET_999",
        );
        expect(readFileSync(restoreCli.argvLog, "utf8")).not.toContain(
          "PRIOR_ROTATE_SECRET_999",
        );
        expect(restoreResult.stderr).not.toContain("PRIOR_ROTATE_SECRET_999");
      },
    );
  });
});
