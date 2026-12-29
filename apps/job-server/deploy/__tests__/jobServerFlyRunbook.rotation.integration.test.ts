/** Behavioral tests for ambiguous secret rotation failures and 204 checks. */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const ROTATION_HEADING = "Rotating the shared secret";
const BASE_ENV = {
  FLY_APP_NAME: "example-job-server",
  SUPABASE_PROJECT_REF: "proj-ref-1",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};
const PRIOR_SECRET = "PRIOR_ROTATION_SECRET_1111";
const NEW_SECRET = "NEW_ROTATION_SECRET_2222";
const USER_JWT = "SYNTHETIC_ROTATE_JWT_3333";

function _buildStatefulFlySource(
  options: Readonly<{
    statePath: string;
    argvLog: string;
    importRc: number;
  }>,
): string {
  return [
    'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
    `import { parseFlyDotenv } from ${JSON.stringify(JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE)};`,
    `const statePath = ${JSON.stringify(options.statePath)};`,
    `const argvLog = ${JSON.stringify(options.argvLog)};`,
    `const importRc = ${options.importRc};`,
    "const args = process.argv.slice(2);",
    'appendFileSync(argvLog, `fly ${args.join(" ")}\\n`);',
    'const state = JSON.parse(readFileSync(statePath, "utf8"));',
    'if (args[0] === "secrets" && args[1] === "list") {',
    "  const items = Object.keys(state).map((Name) => ({ Name }));",
    "  console.log(JSON.stringify(items));",
    "  process.exit(0);",
    "}",
    'if (args[0] === "secrets" && args[1] === "import") {',
    '  parseFlyDotenv(readFileSync(0, "utf8")).forEach(({ key, value }) => { state[key] = value; });',
    "  writeFileSync(statePath, JSON.stringify(state));",
    "  process.exit(importRc);",
    "}",
    "process.exit(0);",
    "",
  ].join("\n");
}

function _buildStatefulSupabaseSource(
  options: Readonly<{
    statePath: string;
    argvLog: string;
    setRc: number;
  }>,
): string {
  return [
    'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
    `import { parseGodotenvDotenv } from ${JSON.stringify(JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE)};`,
    `const statePath = ${JSON.stringify(options.statePath)};`,
    `const argvLog = ${JSON.stringify(options.argvLog)};`,
    `const setRc = ${options.setRc};`,
    "const args = process.argv.slice(2);",
    'appendFileSync(argvLog, `supabase ${args.join(" ")}\\n`);',
    'const state = JSON.parse(readFileSync(statePath, "utf8"));',
    'if (args[0] === "secrets" && args[1] === "set") {',
    '  const idx = args.indexOf("--env-file");',
    '  const raw = idx >= 0 ? readFileSync(args[idx + 1], "utf8") : "";',
    "  parseGodotenvDotenv({ rawText: raw, env: process.env }).forEach(({ key, value }) => { state[key] = value; });",
    "  writeFileSync(statePath, JSON.stringify(state));",
    "  process.exit(setRc);",
    "}",
    "process.exit(0);",
    "",
  ].join("\n");
}

type StatefulRotationCliOptions = {
  tempDirs: string[];
  flyStatePath: string;
  supabaseStatePath: string;
  argvLog: string;
  flyImportRc?: number;
  supabaseSetRc?: number;
};

function _installStatefulRotationClis(
  options: Readonly<StatefulRotationCliOptions>,
): string {
  const scriptDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const flyScript = join(scriptDir, "fake-fly.mjs");
  const sbScript = join(scriptDir, "fake-supabase.mjs");
  writeFileSync(
    flyScript,
    _buildStatefulFlySource({
      statePath: options.flyStatePath,
      argvLog: options.argvLog,
      importRc: options.flyImportRc ?? 0,
    }),
  );
  writeFileSync(
    sbScript,
    _buildStatefulSupabaseSource({
      statePath: options.supabaseStatePath,
      argvLog: options.argvLog,
      setRc: options.supabaseSetRc ?? 0,
    }),
  );
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "fly",
    scriptBody: `#!/bin/sh\nexec node "${flyScript}" "$@"\n`,
  });
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: `#!/bin/sh\nexec node "${sbScript}" "$@"\n`,
  });
  return binDir;
}

describe("job-server-fly-runbook.md ambiguous rotation recovery and 204 check", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it("stops before supabase on Fly write-then-fail and restores prior Fly secret cleanly", () => {
    const rotateBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
      heading: ROTATION_HEADING,
      contains: "New AVA_JOB_SERVER_SECRET:",
    });
    const restoreBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
      heading: ROTATION_HEADING,
      contains: "Prior AVA_JOB_SERVER_SECRET:",
    });
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const flyStatePath = join(dir, "fly-state.json");
    const sbStatePath = join(dir, "sb-state.json");
    const argvLog = join(dir, "argv.log");
    const initial = JSON.stringify({ AVA_JOB_SERVER_SECRET: PRIOR_SECRET });
    writeFileSync(flyStatePath, initial);
    writeFileSync(sbStatePath, initial);

    const failBin = _installStatefulRotationClis({
      tempDirs,
      flyStatePath,
      supabaseStatePath: sbStatePath,
      argvLog,
      flyImportRc: 1,
    });
    const failEnv = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: failBin,
      extra: BASE_ENV,
    });
    const rotateRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: rotateBlock.code,
      env: failEnv.env,
      stdin: `${NEW_SECRET}\n`,
      traceOuter: true,
    });

    expect(rotateRes.status).toBeGreaterThan(0);
    expect(readFileSync(argvLog, "utf8")).not.toContain("supabase");
    expect(
      JSON.parse(readFileSync(flyStatePath, "utf8")).AVA_JOB_SERVER_SECRET,
    ).toBe(NEW_SECRET);

    const recoverBin = _installStatefulRotationClis({
      tempDirs,
      flyStatePath,
      supabaseStatePath: sbStatePath,
      argvLog,
    });
    const recoverEnv = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: recoverBin,
      extra: BASE_ENV,
    });
    const priorFile =
      JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
        tempDirs,
        name: "prior-rotation.secret",
        value: PRIOR_SECRET,
      });
    const restoreRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: restoreBlock.code,
      env: recoverEnv.env,
      stdin: `${priorFile}\n`,
      traceOuter: true,
    });

    expect(restoreRes.status).toBe(0);
    expect(
      JSON.parse(readFileSync(flyStatePath, "utf8")).AVA_JOB_SERVER_SECRET,
    ).toBe(PRIOR_SECRET);
    expect(readFileSync(argvLog, "utf8")).toContain(
      "fly secrets list --app example-job-server --json",
    );
    expect(readFileSync(argvLog, "utf8")).not.toContain(PRIOR_SECRET);
    expect(restoreRes.stderr).not.toContain(PRIOR_SECRET);
    expect(readdirSync(recoverEnv.tmpDir)).toEqual([]);
  });

  it("restores both Fly and Supabase after Supabase write-then-fail without leaks", () => {
    const rotateBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
      heading: ROTATION_HEADING,
      contains: "New AVA_JOB_SERVER_SECRET:",
    });
    const restoreBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
      heading: ROTATION_HEADING,
      contains: "Prior AVA_JOB_SERVER_SECRET:",
    });
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const dir = DeployScriptsTestFixtures.createTempDir(tempDirs);
    const flyStatePath = join(dir, "fly-state.json");
    const sbStatePath = join(dir, "sb-state.json");
    const argvLog = join(dir, "argv.log");
    const initial = JSON.stringify({ AVA_JOB_SERVER_SECRET: PRIOR_SECRET });
    writeFileSync(flyStatePath, initial);
    writeFileSync(sbStatePath, initial);

    const failBin = _installStatefulRotationClis({
      tempDirs,
      flyStatePath,
      supabaseStatePath: sbStatePath,
      argvLog,
      supabaseSetRc: 1,
    });
    const failEnv = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: failBin,
      extra: BASE_ENV,
    });
    const rotateRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: rotateBlock.code,
      env: failEnv.env,
      stdin: `${NEW_SECRET}\n`,
      traceOuter: true,
    });
    expect(rotateRes.status).toBeGreaterThan(0);
    expect(
      JSON.parse(readFileSync(sbStatePath, "utf8")).AVA_JOB_SERVER_SECRET,
    ).toBe(NEW_SECRET);

    const recoverBin = _installStatefulRotationClis({
      tempDirs,
      flyStatePath,
      supabaseStatePath: sbStatePath,
      argvLog,
    });
    const recoverEnv = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: recoverBin,
      extra: BASE_ENV,
    });
    const priorFile =
      JobServerFlyRunbookRecoveryTestFixtures.writePriorSecretFile({
        tempDirs,
        name: "prior-rotation.secret",
        value: PRIOR_SECRET,
      });
    const restoreRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: restoreBlock.code,
      env: recoverEnv.env,
      stdin: `${priorFile}\n`,
      traceOuter: true,
    });

    expect(restoreRes.status).toBe(0);
    expect(
      JSON.parse(readFileSync(flyStatePath, "utf8")).AVA_JOB_SERVER_SECRET,
    ).toBe(PRIOR_SECRET);
    expect(
      JSON.parse(readFileSync(sbStatePath, "utf8")).AVA_JOB_SERVER_SECRET,
    ).toBe(PRIOR_SECRET);
    expect(readFileSync(argvLog, "utf8")).not.toContain(PRIOR_SECRET);
    expect(restoreRes.stderr).not.toContain(PRIOR_SECRET);
    expect(readdirSync(recoverEnv.tmpDir)).toEqual([]);
  });

  describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
    "post-rotation authenticated 204 verification in %s",
    (shell) => {
      it("fails non-zero when /healthz is 200 but signed-in wake answers 502", () => {
        const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
          heading: ROTATION_HEADING,
          contains: "/functions/v1/jobs/wake",
        });
        const cli =
          JobServerFlyRunbookRecoveryTestFixtures.installAcceptanceClis({
            tempDirs,
            curlWakeStatus: 502,
          });
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          code: block.code,
          env,
          stdin: `${USER_JWT}\n`,
          traceOuter: true,
        });

        expect(result.status).toBeGreaterThan(0);
        expect(readFileSync(cli.argvLog, "utf8")).not.toContain(USER_JWT);
        expect(result.stderr).not.toContain(USER_JWT);
        expect(readdirSync(tmpDir)).toEqual([]);
      });

      it("passes when /healthz is 200 and signed-in wake answers 204 without leaking JWT", () => {
        const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock({
          heading: ROTATION_HEADING,
          contains: "/functions/v1/jobs/wake",
        });
        const cli =
          JobServerFlyRunbookRecoveryTestFixtures.installAcceptanceClis({
            tempDirs,
            curlWakeStatus: 204,
          });
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell,
          code: block.code,
          env,
          stdin: `${USER_JWT}\n`,
          traceOuter: true,
        });

        expect(result.status).toBe(0);
        const argvText = readFileSync(cli.argvLog, "utf8");
        expect(argvText).toContain("/healthz");
        expect(argvText).toContain("/functions/v1/jobs/wake");
        expect(argvText).not.toContain(USER_JWT);
        expect(result.stdout).not.toContain(USER_JWT);
        expect(result.stderr).not.toContain(USER_JWT);
        expect(readdirSync(tmpDir)).toEqual([]);
      });
    },
  );
});
