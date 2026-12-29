/**
 * Behavioral tests for stamping the edge-function build identity module and
 * propagating one clean commit SHA through HealthzRoutes, logAnalyticsEvent,
 * and deployment workflows.
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runnerImport } from "vite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getViteBuildIdFromEnv, readBuildId } from "./buildIdentity.mjs";
import { stampFunctions } from "./stampFunctions.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const STAMP_SCRIPT = path.join(
  REPO_ROOT,
  "scripts/build-identity/stampFunctions.mjs",
);
const BUILD_IDENTITY_REL = "supabase/functions/_shared/buildIdentity.ts";
const VALID_CLEAN_SHA = "1234567890abcdef1234567890abcdef12345678";
const FUNCTION_FIXTURE_FILES = [
  BUILD_IDENTITY_REL,
  "supabase/functions/healthz/HealthzRoutes.ts",
  "supabase/functions/healthz/HealthzRoutes.types.ts",
  "supabase/functions/_shared/analytics/logAnalyticsEvent/logAnalyticsEvent.ts",
] as const;
const MINI_SERVER_STUB =
  "export function defineRoutes(n, r) { return { [n]: r }; }\nexport function GET() { const h = { disableJWTVerification() { return h; }, action(fn) { return { state: { action: fn } }; } }; return h; }";

type HealthzResponse = { status: string; buildId?: string };
type HealthzRoutesModule = {
  HealthzRoutes: {
    healthz: { "/": { GET: { state: { action: () => HealthzResponse } } } };
  };
};
type LogAnalyticsEventModule = {
  logAnalyticsEvent: (options: {
    supabaseAdminClient: unknown;
    event: string;
  }) => Promise<void>;
};

const tempDirs: string[] = [];

function _createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "avandar-stamp-fns-"));
  tempDirs.push(dir);
  return dir;
}

function _readBuildIdentity(rootDir: string): string {
  return readFileSync(path.join(rootDir, BUILD_IDENTITY_REL), "utf8");
}

function _makeIsolatedGitEnv(
  options: Readonly<{
    cwd: string;
    extraEnv?: Readonly<Record<string, string | undefined>>;
  }>,
): Record<string, string> {
  const extra = Object.entries(options.extraEnv ?? {}).filter(
    (entry): entry is [string, string] => {
      return entry[1] !== undefined;
    },
  );
  return {
    PATH: process.env.PATH ?? "",
    GIT_CEILING_DIRECTORIES: path.dirname(options.cwd),
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Avandar Test",
    GIT_AUTHOR_EMAIL: "test@avandar.local",
    GIT_COMMITTER_NAME: "Avandar Test",
    GIT_COMMITTER_EMAIL: "test@avandar.local",
    ...Object.fromEntries(extra),
  };
}

function _runIsolatedGit(
  options: Readonly<{ cwd: string; args: readonly string[] }>,
): string {
  return execFileSync(
    "git",
    ["-c", "core.hooksPath=/dev/null", ...options.args],
    {
      cwd: options.cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: _makeIsolatedGitEnv({ cwd: options.cwd }),
    },
  ).trim();
}

function _copyRepoFile(
  options: Readonly<{ targetRoot: string; relativePath: string }>,
): void {
  const destination = path.join(options.targetRoot, options.relativePath);
  mkdirSync(path.dirname(destination), { recursive: true });
  copyFileSync(path.join(REPO_ROOT, options.relativePath), destination);
}

function _createDisposableRepo(): { repoDir: string; headSha: string } {
  const repoDir = _createTempDir();
  _runIsolatedGit({ cwd: repoDir, args: ["init"] });
  _runIsolatedGit({
    cwd: repoDir,
    args: ["config", "core.hooksPath", "/dev/null"],
  });
  FUNCTION_FIXTURE_FILES.forEach((relativePath) => {
    _copyRepoFile({ targetRoot: repoDir, relativePath });
  });
  _runIsolatedGit({ cwd: repoDir, args: ["add", "."] });
  _runIsolatedGit({ cwd: repoDir, args: ["commit", "-m", "initial snapshot"] });
  return {
    repoDir,
    headSha: _runIsolatedGit({ cwd: repoDir, args: ["rev-parse", "HEAD"] }),
  };
}

function _runStampCli(
  options: Readonly<{
    cwd: string;
    extraEnv?: Readonly<Record<string, string | undefined>>;
  }>,
): string {
  return execFileSync(process.execPath, [STAMP_SCRIPT], {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: _makeIsolatedGitEnv({ cwd: options.cwd, extraEnv: options.extraEnv }),
  });
}

async function _invokeHealthzFromRoot(
  rootDir: string,
): Promise<HealthzResponse> {
  const functionsRoot = path.join(rootDir, "supabase/functions");
  const miniServer = path.join(
    functionsRoot,
    "_shared/MiniServer/MiniServer.ts",
  );
  const { module } = await runnerImport<HealthzRoutesModule>(
    path.join(functionsRoot, "healthz/HealthzRoutes.ts"),
    {
      root: functionsRoot,
      logLevel: "silent",
      resolve: { alias: { "@sbfn": functionsRoot } },
      plugins: [
        {
          name: "stub-mini-server",
          enforce: "pre",
          resolveId: (id) => {
            return id === "@sbfn/_shared/MiniServer/MiniServer.ts" ||
              id === miniServer
              ? "\0stub:mini-server"
              : undefined;
          },
          load: (id) => {
            return id === "\0stub:mini-server" ? MINI_SERVER_STUB : undefined;
          },
        },
      ],
    },
  );
  return module.HealthzRoutes.healthz["/"].GET.state.action();
}

async function _invokeServerLoggerFromRoot(
  rootDir: string,
): Promise<Record<string, unknown>> {
  const functionsRoot = path.join(rootDir, "supabase/functions");
  const { module } = await runnerImport<LogAnalyticsEventModule>(
    path.join(
      functionsRoot,
      "_shared/analytics/logAnalyticsEvent/logAnalyticsEvent.ts",
    ),
    {
      root: functionsRoot,
      logLevel: "silent",
      resolve: {
        alias: { "@sbfn": functionsRoot, $: path.join(REPO_ROOT, "shared") },
      },
    },
  );
  const throwOnError = vi.fn(async () => {
    return { error: null };
  });
  const insert = vi.fn((_row: Record<string, unknown>) => {
    return { throwOnError };
  });
  const from = vi.fn(() => {
    return { insert };
  });
  await module.logAnalyticsEvent({
    supabaseAdminClient: { from },
    event: "dashboard.public_viewed",
  });
  return insert.mock.calls[0]?.[0] ?? {};
}

afterEach(() => {
  tempDirs.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("committed edge function build identity", () => {
  it("keeps the literal local-unknown fallback in source", () => {
    expect(_readBuildIdentity(REPO_ROOT)).toContain(
      'export const BUILD_ID: string = "local-unknown";',
    );
  });

  it("returns status ok and unstamped buildId from HealthzRoutes", async () => {
    expect(await _invokeHealthzFromRoot(REPO_ROOT)).toEqual({
      status: "ok",
      buildId: "local-unknown",
    });
  });
});

describe("stampFunctions", () => {
  it("propagates one clean SHA to Vite, healthz, and server logs", async () => {
    const { repoDir, headSha } = _createDisposableRepo();
    const viteBuildId = getViteBuildIdFromEnv({
      cwd: repoDir,
      command: "build",
      env: { CI: "true" },
    });
    stampFunctions(repoDir, headSha);

    const stamped = _readBuildIdentity(repoDir);
    expect(stamped).toContain(`export const BUILD_ID: string = "${headSha}";`);
    expect(stamped).not.toContain("local-unknown");
    expect(viteBuildId).toBe(headSha);
    expect(await _invokeHealthzFromRoot(repoDir)).toEqual({
      status: "ok",
      buildId: headSha,
    });
    expect(await _invokeServerLoggerFromRoot(repoDir)).toMatchObject({
      event_name: "dashboard.public_viewed",
      client: "server",
      app_version: null,
      build_id: headSha,
    });
  });

  it("computes clean Git provenance before stamping in CLI mode", () => {
    const { repoDir, headSha } = _createDisposableRepo();
    _runStampCli({ cwd: repoDir });

    const stamped = _readBuildIdentity(repoDir);
    expect(stamped).toContain(`export const BUILD_ID: string = "${headSha}";`);
    expect(stamped).not.toContain("local-unknown");
    expect(readBuildId(repoDir)).toBe(`${headSha}-dirty`);
  });

  it("accepts a matching GITHUB_SHA in CLI mode", () => {
    const { repoDir, headSha } = _createDisposableRepo();
    _runStampCli({ cwd: repoDir, extraEnv: { GITHUB_SHA: headSha } });

    expect(_readBuildIdentity(repoDir)).toContain(
      `export const BUILD_ID: string = "${headSha}";`,
    );
  });

  it.each([
    {
      label: "a dirty checkout",
      prepare: () => {
        const { repoDir } = _createDisposableRepo();
        writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");
        return { cwd: repoDir, extraEnv: {} };
      },
    },
    {
      label: "local-unknown provenance",
      prepare: () => {
        const nonGitDir = _createTempDir();
        _copyRepoFile({
          targetRoot: nonGitDir,
          relativePath: BUILD_IDENTITY_REL,
        });
        return { cwd: nonGitDir, extraEnv: {} };
      },
    },
    {
      label: "a GITHUB_SHA mismatched against HEAD",
      prepare: () => {
        const { repoDir } = _createDisposableRepo();
        return { cwd: repoDir, extraEnv: { GITHUB_SHA: "0".repeat(40) } };
      },
    },
  ])("fails the CLI without modifying the marker on $label", ({ prepare }) => {
    const { cwd, extraEnv } = prepare();

    expect(() => {
      _runStampCli({ cwd, extraEnv });
    }).toThrow();
    expect(_readBuildIdentity(cwd)).toContain("local-unknown");
  });

  it("throws when stamping an already stamped module", () => {
    const { repoDir, headSha } = _createDisposableRepo();
    stampFunctions(repoDir, headSha);

    expect(() => {
      stampFunctions(repoDir, headSha);
    }).toThrow();
  });

  it.each([
    {
      label: "missing marker",
      content: 'export const BUILD_ID: string = "dev";\n',
    },
    {
      label: "stray local-unknown literal",
      content:
        '// local-unknown\nexport const BUILD_ID: string = "local-unknown";\n',
    },
  ])("throws without stamping on $label", ({ content }) => {
    const { repoDir, headSha } = _createDisposableRepo();
    writeFileSync(path.join(repoDir, BUILD_IDENTITY_REL), content, "utf8");

    expect(() => {
      stampFunctions(repoDir, headSha);
    }).toThrow();
    expect(_readBuildIdentity(repoDir)).toBe(content);
  });

  it.each([
    "local-unknown",
    `${VALID_CLEAN_SHA}-dirty`,
    VALID_CLEAN_SHA.toUpperCase(),
    "29d111c",
    "not-a-sha",
    "",
  ])("rejects non-clean buildId %j without modifying file", (badId) => {
    const { repoDir } = _createDisposableRepo();

    expect(() => {
      stampFunctions(repoDir, badId);
    }).toThrow();
    expect(_readBuildIdentity(repoDir)).toContain("local-unknown");
  });
});
