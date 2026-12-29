/** Behavioral tests for mixed edge restore order and Fly cardinality. */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { prop } from "@avandar/utils";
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
const INITIAL_EDGE = {
  AVA_JOB_SERVER_URL: "https://new.fly.dev",
  AVA_JOB_SERVER_SECRET: "NEW_SECRET_12345678",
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

type HistoryRecord = { op: string; state: Record<string, string> };

type BuildStatefulSupabaseSourceOptions = {
  statePath: string;
  historyPath: string;
  callsPath: string;
  unsetRc: number;
  setRc: number;
};

function _buildStatefulSupabaseSource(
  options: Readonly<BuildStatefulSupabaseSourceOptions>,
): string {
  return [
    'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
    `import { parseGodotenvDotenv } from ${JSON.stringify(JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE)};`,
    `const statePath = ${JSON.stringify(options.statePath)};`,
    `const historyPath = ${JSON.stringify(options.historyPath)};`,
    `const callsPath = ${JSON.stringify(options.callsPath)};`,
    `const unsetRc = ${options.unsetRc};`,
    `const setRc = ${options.setRc};`,
    "const args = process.argv.slice(2);",
    'appendFileSync(callsPath, `${args.join(" ")}\\n`);',
    'const state = JSON.parse(readFileSync(statePath, "utf8"));',
    'if (args[0] === "secrets" && args[1] === "unset") {',
    "  if (unsetRc !== 0) { process.exit(unsetRc); }",
    '  args.slice(2).filter((arg, idx, arr) => !arg.startsWith("--") && arr[idx - 1] !== "--project-ref").forEach((key) => { delete state[key]; });',
    "  writeFileSync(statePath, JSON.stringify(state));",
    '  appendFileSync(historyPath, `${JSON.stringify({ op: "unset", state })}\\n`);',
    "  process.exit(0);",
    "}",
    'if (args[0] === "secrets" && args[1] === "set") {',
    "  if (setRc !== 0) { process.exit(setRc); }",
    '  const idx = args.indexOf("--env-file");',
    '  const text = idx >= 0 ? readFileSync(args[idx + 1], "utf8") : "";',
    "  parseGodotenvDotenv({ rawText: text, env: process.env }).forEach(({ key, value }) => { state[key] = value; });",
    "  writeFileSync(statePath, JSON.stringify(state));",
    '  appendFileSync(historyPath, `${JSON.stringify({ op: "set", state })}\\n`);',
    "  process.exit(0);",
    "}",
    "process.exit(0);",
    "",
  ].join("\n");
}

function _installStatefulSupabaseCli(
  options: Readonly<{
    tempDirs: string[];
    initialSecrets: Readonly<Record<string, string>>;
    unsetRc?: number;
    setRc?: number;
  }>,
): { binDir: string; historyPath: string; callsPath: string } {
  const dir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const statePath = join(dir, "state.json");
  const historyPath = join(dir, "history.jsonl");
  const callsPath = join(dir, "calls.log");
  writeFileSync(statePath, JSON.stringify(options.initialSecrets));
  const scriptPath = join(dir, "fake-supabase.mjs");
  writeFileSync(
    scriptPath,
    _buildStatefulSupabaseSource({
      statePath,
      historyPath,
      callsPath,
      unsetRc: options.unsetRc ?? 0,
      setRc: options.setRc ?? 0,
    }),
  );
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: `#!/bin/sh\nexec node "${scriptPath}" "$@"\n`,
  });
  return { binDir, historyPath, callsPath };
}

function _writeSnapshot(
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
      ? { org: BASE_ENV.FLY_ORG, app: BASE_ENV.FLY_APP_NAME }
      : { projectRef: BASE_ENV.SUPABASE_PROJECT_REF };
  const payload = {
    schemaVersion: 1,
    kind: options.kind,
    environment: BASE_ENV.ENVIRONMENT,
    target,
    secretNames: options.secretNames,
  };
  writeFileSync(join(snapDir, fileName), JSON.stringify(payload));
}

function _readHistory(historyPath: string): HistoryRecord[] {
  return readFileSync(historyPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const record: HistoryRecord = JSON.parse(line);
      return record;
    });
}

describe("job-server-fly-runbook.md restore order and Fly cardinality", () => {
  const tempDirs: string[] = [];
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

  const runEdgeRestore = (
    options: Readonly<{
      priorKeys: readonly string[];
      priorValues: readonly string[];
      unsetRc?: number;
      setRc?: number;
    }>,
  ) => {
    const block =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(EDGE_RESTORE_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = _installStatefulSupabaseCli({
      tempDirs,
      initialSecrets: INITIAL_EDGE,
      unsetRc: options.unsetRc,
      setRc: options.setRc,
    });
    const { tmpDir, env } =
      JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: BASE_ENV,
      });
    _writeSnapshot({ tmpDir, kind: "edge", secretNames: options.priorKeys });
    const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
      stdin: priorStdin(options.priorValues),
    });
    return { cli, result };
  };

  describe("safe mixed edge restore ordering", () => {
    it.each([
      {
        label: "neither",
        priorKeys: ["OTHER_KEY"],
        priorValues: [],
        expectedOps: ["unset"],
        expectedFinal: {},
      },
      {
        label: "both",
        priorKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        priorValues: ["https://old.fly.dev", "OLD_SECRET_12345678"],
        expectedOps: ["set"],
        expectedFinal: {
          AVA_JOB_SERVER_URL: "https://old.fly.dev",
          AVA_JOB_SERVER_SECRET: "OLD_SECRET_12345678",
        },
      },
      {
        label: "url-only",
        priorKeys: ["AVA_JOB_SERVER_URL"],
        priorValues: ["https://old.fly.dev"],
        expectedOps: ["unset", "set"],
        expectedFinal: { AVA_JOB_SERVER_URL: "https://old.fly.dev" },
      },
      {
        label: "secret-only",
        priorKeys: ["AVA_JOB_SERVER_SECRET"],
        priorValues: ["OLD_SECRET_12345678"],
        expectedOps: ["unset", "set"],
        expectedFinal: { AVA_JOB_SERVER_SECRET: "OLD_SECRET_12345678" },
      },
    ])(
      "never exposes a mismatched URL/secret pair across steps for $label",
      ({ label, priorKeys, priorValues, expectedOps, expectedFinal }) => {
        const { cli, result } = runEdgeRestore({ priorKeys, priorValues });

        expect(result.status).toBe(0);
        const history = _readHistory(cli.historyPath);
        expect(history.map(prop("op"))).toEqual(expectedOps);
        if (label === "url-only" || label === "secret-only") {
          history.forEach((step) => {
            const hasBoth =
              "AVA_JOB_SERVER_URL" in step.state &&
              "AVA_JOB_SERVER_SECRET" in step.state;
            expect(hasBoth).toBe(false);
          });
        }
        expect(history.at(-1)?.state).toEqual(expectedFinal);
      },
    );

    it.each([
      {
        label: "unset fails in url-only",
        priorKeys: ["AVA_JOB_SERVER_URL"],
        priorValues: ["https://old.fly.dev"],
        unsetRc: 1,
        setRc: 0,
      },
      {
        label: "set fails in both",
        priorKeys: ["AVA_JOB_SERVER_URL", "AVA_JOB_SERVER_SECRET"],
        priorValues: ["https://old.fly.dev", "OLD_SECRET_12345678"],
        unsetRc: 0,
        setRc: 1,
      },
    ])(
      "stops immediately on first call failure ($label)",
      ({ priorKeys, priorValues, unsetRc, setRc }) => {
        const { cli, result } = runEdgeRestore({
          priorKeys,
          priorValues,
          unsetRc,
          setRc,
        });

        expect(result.status).toBeGreaterThan(0);
        expect(
          readFileSync(cli.callsPath, "utf8").trim().split("\n"),
        ).toHaveLength(1);
      },
    );

    it("leaves a safe 503 state when set fails after unset in a mixed restore", () => {
      const { cli, result } = runEdgeRestore({
        priorKeys: ["AVA_JOB_SERVER_URL"],
        priorValues: ["https://old.fly.dev"],
        setRc: 1,
      });

      expect(result.status).toBeGreaterThan(0);
      const history = _readHistory(cli.historyPath);
      expect(history).toHaveLength(1);
      expect(history[0]?.state.AVA_JOB_SERVER_SECRET).toBeUndefined();
    });
  });

  describe("Fly restore machine cardinality", () => {
    it.each([
      { label: "fly machine list exits 7", machineOut: "", machineRc: 7 },
      {
        label: "unexpected 2 machines",
        machineOut: JSON.stringify([{ id: "m1" }, { id: "m2" }]),
        machineRc: 0,
      },
      { label: "malformed JSON", machineOut: "{not-json", machineRc: 0 },
    ])(
      "halts non-zero before writing secrets on $label",
      ({ machineOut, machineRc }) => {
        const block =
          JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
            FLY_RESTORE_QUERY,
          );
        const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
          tempDirs,
        });
        const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis(
          {
            tempDirs,
            flyMachineListOut: machineOut,
            flyMachineListRc: machineRc,
          },
        );
        const { tmpDir, env } =
          JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
            tempDirs,
            binDir: cli.binDir,
            extra: BASE_ENV,
          });
        _writeSnapshot({ tmpDir, kind: "fly", secretNames: ["SUPABASE_URL"] });

        const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
          shell: "bash",
          cwd: fixture.rootDir,
          code: block.code,
          env,
          stdin: priorStdin(["https://prior.supabase.co"]),
        });

        expect(result.status).toBeGreaterThan(0);
        const argvText = existsSync(cli.argvLog)
          ? readFileSync(cli.argvLog, "utf8")
          : "";
        expect(argvText).not.toContain("secrets import");
        expect(argvText).not.toContain("secrets unset");
        expect(argvText).not.toContain("secrets deploy");
      },
    );

    it("stages restore and skips fly secrets deploy when machine list is verified empty []", () => {
      const block =
        JobServerFlyRunbookTestFixtures.findRunbookBashBlock(FLY_RESTORE_QUERY);
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
      });
      const cli = JobServerFlyRunbookRecoveryTestFixtures.installRecoveryClis({
        tempDirs,
        flyMachineListOut: "[]",
      });
      const { tmpDir, env } =
        JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
          tempDirs,
          binDir: cli.binDir,
          extra: BASE_ENV,
        });
      _writeSnapshot({ tmpDir, kind: "fly", secretNames: ["SUPABASE_URL"] });

      const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: block.code,
        env,
        stdin: priorStdin(["https://prior.supabase.co"]),
      });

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
  });
});
