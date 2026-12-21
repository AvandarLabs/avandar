/** Refuse unsafe database scripts before starting Supabase or editing files. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { createSupabaseLocalEnvironmentIo } from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/createSupabaseLocalEnvironmentIo/createSupabaseLocalEnvironmentIo";
import { EnvFileLine } from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/EnvFileLine/EnvFileLine";
import { SupabaseConfigOverrides } from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/SupabaseConfigOverrides/SupabaseConfigOverrides";
import {
  DEVELOPMENT_ENV_FILE,
  SHARED_STACK_BRANCH,
} from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/SupabaseLocalEnvironment.constants";
import { SupabaseSwitchState } from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/SupabaseSwitchState";
import { parse } from "dotenv";
import type {
  SupabaseConfigState,
  SupabaseBackupManifest,
  SupabaseSwitchSummary,
} from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/SupabaseLocalEnvironment.types";

function _checkLocalTarget(
  options: Readonly<{
    config: SupabaseConfigState;
    file: Record<string, string>;
  }>,
): void {
  const { config, file } = options;
  // The shell can override the project that status sees on disk. The seed
  // runner also connects by URL, independently of the Docker project ID.
  const overrides = SupabaseConfigOverrides.fromLocalProject(config);
  const conflict = overrides.find(([key, expected]) => {
    return [process.env[key], file[key]].some((value) => {
      return value !== undefined && value !== expected;
    });
  });
  if (conflict) {
    throw new Error(
      `Conflicting ${conflict[0]}. Check the shell and 'ava supabase status'.`,
    );
  }
  const urls = {
    SUPABASE_URL: config.apiPort,
    VITE_SUPABASE_API_URL: config.apiPort,
    SUPABASE_POSTGRES_URL: config.ports["db.port"],
  };
  Object.entries(urls).forEach(([key, port]) => {
    const unsafe = [process.env[key], file[key]].some((value) => {
      return value && EnvFileLine.getLoopbackUrl(value)?.port !== String(port);
    });
    if (unsafe) {
      throw new Error(
        `${key} must point at this local Supabase. Check 'ava supabase status'.`,
      );
    }
  });
}

function _requireBranchProject(
  options: Readonly<{
    root: string;
    manifest: SupabaseBackupManifest | undefined;
    state: SupabaseSwitchSummary;
  }>,
): void {
  const { root, manifest, state } = options;
  const { branch, sharedProjectId } = state;
  if (
    branch === SHARED_STACK_BRANCH ||
    (process.env.GITHUB_ACTIONS === "true" && process.env.CI === "true")
  ) {
    return;
  }
  if (!branch) {
    throw new Error(
      "Detached HEAD. Check out a branch and run 'ava supabase status'.",
    );
  }
  if (
    state.switchKind === "local" &&
    state.projectId !== state.sharedProjectId &&
    manifest?.kind === "local" &&
    manifest.state === "active" &&
    manifest.branch === branch &&
    manifest.worktreePath === root &&
    isDeepStrictEqual(manifest.derivedPorts, state.config.ports)
  ) {
    return;
  }
  if (manifest || state.hasStrayOverride) {
    throw new Error(
      "Cannot verify this branch's switch. Check 'ava supabase status' before running 'ava supabase switch'.",
    );
  }
  if (process.env.AVA_ALLOW_SHARED_SUPABASE !== "1") {
    throw new Error(
      `Branch ${branch} shares the local Supabase project ${sharedProjectId} with other worktrees. Run 'ava supabase switch' first. Only for an intentional shared change, prefix the command with AVA_ALLOW_SHARED_SUPABASE=1.`,
    );
  }
}

function _getDefaultProjectRoot(): string {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  });
  return result.status === 0 ? result.stdout.trim() : process.cwd();
}

async function _main(): Promise<void> {
  const { values, positionals } = parseArgs({
    options: { mutating: { type: "boolean" } },
    allowPositionals: true,
  });
  const root = realpathSync(positionals[0] ?? _getDefaultProjectRoot());
  const envPath = path.join(root, DEVELOPMENT_ENV_FILE);
  const sources = values.mutating
    ? await SupabaseSwitchState.readSources(
        createSupabaseLocalEnvironmentIo(root),
      )
    : undefined;
  const envContents = sources
    ? (sources.envFiles.find(({ filePath }) => {
        return filePath === envPath;
      })?.contents ?? "")
    : existsSync(envPath)
      ? readFileSync(envPath, "utf8")
      : "";
  const file = parse(envContents);
  const remoteId =
    process.env.AVA_SUPABASE_REMOTE_PROJECT_ID ||
    SupabaseConfigOverrides.getRemoteProjectIdFromEnvContents(envContents) ||
    file.AVA_SUPABASE_REMOTE_PROJECT_ID ||
    (sources?.manifest?.kind === "remote"
      ? sources.manifest.remoteProjectId
      : undefined);
  if (remoteId) {
    throw new Error(
      `This worktree is switched to the hosted Supabase project ${remoteId}. Run 'ava supabase restore' to go back to a local Supabase, then retry.`,
    );
  }
  if (sources) {
    const state = SupabaseSwitchState.fromSources(sources);
    _checkLocalTarget({ config: state.config, file });
    _requireBranchProject({ root, manifest: sources.manifest, state });
  }
}

_main().catch((error: unknown) => {
  console.error(
    "Database script blocked.",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
