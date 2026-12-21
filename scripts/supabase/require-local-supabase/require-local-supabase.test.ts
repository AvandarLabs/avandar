/** Exercise the guard alone, in temporary projects with their own Git state. */
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { SpawnSyncReturns } from "node:child_process";

const GUARD_PATH = path.join(import.meta.dirname, "require-local-supabase.sh");
const BRANCH = "feat/x";
const SWITCHED_ENV = `SUPABASE_PROJECT_ID="private-x"
SUPABASE_API_PORT=55321
SUPABASE_DB_PORT=55322
SUPABASE_URL=http://127.0.0.1:55321
`;
const OVERRIDE = { AVA_ALLOW_SHARED_SUPABASE: "1" };
const ACTIONS = { CI: "true", GITHUB_ACTIONS: "true" };

let temporaryRoots: string[] = [];

afterEach(() => {
  temporaryRoots.forEach((root) => {
    rmSync(root, { recursive: true, force: true });
  });
  temporaryRoots = [];
});

function _makeProject(branch = BRANCH): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "require-local-")),
  );
  temporaryRoots.push(root);
  mkdirSync(path.join(root, "supabase"));
  writeFileSync(
    path.join(root, "supabase/config.toml"),
    'project_id = "avandar"\n[api]\nport = 54321\n[db]\nport = 54322\n',
  );
  if (branch) {
    execFileSync("git", ["init", "-q", "-b", branch], {
      cwd: root,
      env: { PATH: process.env.PATH, HOME: root },
    });
  }
  return root;
}

function _writeSwitch(
  options: Readonly<{
    root: string;
    branch?: string;
    worktreePath?: string;
    manifest?: Record<string, unknown> | string;
  }>,
): void {
  const { root, branch = BRANCH, worktreePath = root, manifest } = options;
  const directory = path.join(
    root,
    ".ava/backups/supabase",
    Buffer.from(branch).toString("base64url"),
    Buffer.from(worktreePath).toString("base64url"),
  );
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    path.join(directory, "manifest.json"),
    typeof manifest === "string"
      ? manifest
      : JSON.stringify({
          kind: "local",
          state: "active",
          branch,
          worktreePath,
          temporaryProjectId: "private-x",
          basePort: 55321,
          derivedPorts: { "api.port": 55321, "db.port": 55322 },
          files: [
            {
              sourcePath: path.join(root, ".env.development"),
              backupPath: path.join(directory, "files/env"),
            },
          ],
          ...manifest,
        }),
  );
}

function _runGuard(
  options: Readonly<{
    root?: string;
    envContents?: string;
    env?: Record<string, string | undefined>;
    mutating?: boolean;
  }>,
): SpawnSyncReturns<string> {
  const { root = _makeProject(), envContents, env, mutating = true } = options;
  if (envContents !== undefined) {
    writeFileSync(path.join(root, ".env.development"), envContents);
  }
  return spawnSync(
    "bash",
    [GUARD_PATH, ...(mutating ? ["--mutating"] : [root])],
    {
      cwd: root,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: root, ...env },
    },
  );
}

describe("require-local-supabase", () => {
  it("allows test:db on a local Supabase", () => {
    const result = _runGuard({
      mutating: false,
      envContents: "SUPABASE_PROJECT_ID=feat-x\n",
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
  });

  it("allows test:db on an unswitched branch without .env.development", () => {
    expect(_runGuard({ mutating: false }).status).toBe(0);
  });

  it("refuses test:db on a hosted project", () => {
    const result = _runGuard({
      mutating: false,
      envContents: "AVA_SUPABASE_REMOTE_PROJECT_ID=abcdefghij\n",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("abcdefghij");
    expect(result.stderr).toContain("ava supabase restore");
  });

  it.each([
    { location: "from a nested directory", explicitRoot: false },
    { location: "with an explicit root", explicitRoot: true },
  ])("refuses a hosted project when invoked $location", ({ explicitRoot }) => {
    const root = _makeProject();
    writeFileSync(
      path.join(root, ".env.development"),
      "AVA_SUPABASE_REMOTE_PROJECT_ID=hosted\n",
    );
    const result = spawnSync(
      "bash",
      [GUARD_PATH, ...(explicitRoot ? [root] : [])],
      {
        cwd: explicitRoot ? _makeProject() : path.join(root, "supabase"),
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: root },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ava supabase restore");
  });

  it("blocks shared mutations and explains the switch and explicit override", () => {
    const result = _runGuard({});
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ava supabase switch");
    expect(result.stderr).toContain("AVA_ALLOW_SHARED_SUPABASE=1");
  });

  it("allows shared mutations on develop", () => {
    expect(_runGuard({ root: _makeProject("develop") }).status).toBe(0);
  });

  it("allows an explicit shared local override", () => {
    expect(_runGuard({ env: OVERRIDE }).status).toBe(0);
  });

  it("ignores ambiguous overrides and generic CI flags", () => {
    expect(
      _runGuard({ env: { CI: "true", AVA_ALLOW_SHARED_SUPABASE: "0" } }).status,
    ).toBe(1);
  });

  it("blocks local mutations outside Git", () => {
    expect(_runGuard({ root: _makeProject("") }).status).toBe(1);
  });

  it("blocks a detached HEAD locally but allows the GitHub Actions checkout", () => {
    const root = _makeProject();
    const gitOptions = {
      cwd: root,
      env: { PATH: process.env.PATH, HOME: root },
    };
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "commit",
        "-qm",
        "fixture",
        "--allow-empty",
      ],
      gitOptions,
    );
    execFileSync("git", ["checkout", "-q", "--detach"], gitOptions);
    expect(_runGuard({ root }).status).toBe(1);
    expect(_runGuard({ root, env: ACTIONS }).status).toBe(0);
  });

  it("never lets develop, Actions or the local override bypass a hosted switch", () => {
    const result = _runGuard({
      root: _makeProject("develop"),
      env: { ...ACTIONS, ...OVERRIDE },
      envContents: '  AVA_SUPABASE_REMOTE_PROJECT_ID = "hosted"\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ava supabase restore");
  });

  it("blocks an inherited hosted project even with a valid local switch", () => {
    const root = _makeProject();
    _writeSwitch({ root });
    const result = _runGuard({
      root,
      envContents: SWITCHED_ENV,
      env: { AVA_SUPABASE_REMOTE_PROJECT_ID: "hosted", ...OVERRIDE },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ava supabase restore");
  });

  it.each(["local", undefined])(
    "allows a matching active switch with kind %s",
    (kind) => {
      const root = _makeProject();
      _writeSwitch({ root, manifest: { kind } });
      const result = _runGuard({ root, envContents: SWITCHED_ENV });
      expect(result.status, result.stderr).toBe(0);
    },
  );

  it.each([
    { reason: "no backup", backup: undefined },
    { reason: "different branch", backup: { branch: "feat/y" } },
    { reason: "different worktree", backup: { worktreePath: "/another" } },
    { reason: "broken JSON", backup: { manifest: "{" } },
    { reason: "incomplete manifest", backup: { manifest: { files: [] } } },
    { reason: "copied manifest", backup: { manifest: { branch: "feat/y" } } },
    {
      reason: "unfinished switch",
      backup: { manifest: { state: "switching" } },
    },
    {
      reason: "wrong project",
      backup: { manifest: { temporaryProjectId: "old" } },
    },
    {
      reason: "remote switch",
      backup: {
        manifest: {
          kind: "remote",
          remoteProjectId: "hosted",
          remoteApiUrl: "https://hosted.example",
        },
      },
    },
  ])("rejects a stray project ID with $reason", ({ backup }) => {
    const root = _makeProject();
    if (backup) {
      _writeSwitch({ root, ...backup });
    }
    expect(_runGuard({ root, envContents: SWITCHED_ENV }).status).toBe(1);
  });

  it("never accepts the shared ID as a branch project", () => {
    const root = _makeProject();
    _writeSwitch({ root, manifest: { temporaryProjectId: "avandar" } });
    const result = _runGuard({
      root,
      envContents: SWITCHED_ENV.replace("private-x", "avandar"),
    });
    expect(result.status).toBe(1);
  });

  it("uses the last assignment even if the shell matches the manifest", () => {
    const root = _makeProject();
    _writeSwitch({ root });
    expect(
      _runGuard({
        root,
        envContents: `${SWITCHED_ENV}SUPABASE_PROJECT_ID=avandar\n`,
        env: { SUPABASE_PROJECT_ID: "private-x" },
      }).status,
    ).toBe(1);
  });

  it.each([
    { SUPABASE_PROJECT_ID: "avandar" },
    { SUPABASE_DB_PORT: "54322" },
    { SUPABASE_URL: "http://localhost:54321" },
  ])(
    "blocks inherited settings that redirect the switched project %o",
    (env) => {
      const root = _makeProject();
      _writeSwitch({ root });
      expect(_runGuard({ root, envContents: SWITCHED_ENV, env }).status).toBe(
        1,
      );
    },
  );

  it("refuses a hosted seed URL even with the shared override", () => {
    expect(
      _runGuard({
        env: { ...OVERRIDE, SUPABASE_URL: "https://hosted.example" },
      }).status,
    ).toBe(1);
  });

  it("blocks a shared stack even when Git variables point at develop", () => {
    const develop = _makeProject("develop");
    const result = _runGuard({
      env: { GIT_DIR: path.join(develop, ".git"), GIT_WORK_TREE: develop },
    });
    expect(result.status).toBe(1);
  });

  it("rejects missing port overrides that leave seeding on the shared stack", () => {
    const root = _makeProject();
    _writeSwitch({ root });
    const result = _runGuard({
      root,
      envContents:
        "SUPABASE_PROJECT_ID=private-x\nSUPABASE_URL=http://localhost:54321\n",
    });
    expect(result.status).toBe(1);
  });

  it.each([
    {
      reason: "no ports",
      derivedPorts: {},
      envContents: "SUPABASE_URL=http://127.0.0.1:54321\n",
    },
    {
      reason: "missing API port",
      derivedPorts: { "db.port": 55322 },
      envContents:
        "SUPABASE_DB_PORT=55322\nSUPABASE_URL=http://127.0.0.1:54321\n",
    },
    {
      reason: "missing DB port",
      derivedPorts: { "api.port": 55321 },
      envContents:
        "SUPABASE_API_PORT=55321\nSUPABASE_URL=http://127.0.0.1:55321\nSUPABASE_POSTGRES_URL=postgresql://127.0.0.1:54322/postgres\n",
    },
  ])(
    "rejects a switch manifest with $reason",
    ({ derivedPorts, envContents }) => {
      const root = _makeProject();
      _writeSwitch({ root, manifest: { derivedPorts } });
      const result = _runGuard({
        root,
        envContents: `SUPABASE_PROJECT_ID=private-x\n${envContents}`,
      });
      expect(result.status).toBe(1);
    },
  );

  it("refuses the shared override for a stray override in the worktree", () => {
    expect(_runGuard({ env: OVERRIDE, envContents: SWITCHED_ENV }).status).toBe(
      1,
    );
  });
});
