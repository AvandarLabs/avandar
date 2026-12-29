import {
  RELEASE_SOURCE_BRANCH,
  RELEASE_TARGET_BRANCH,
} from "@ava-cli/ReleaseCli/releaseBranches/releaseBranches";
import type {
  CommandResult,
  ReleaseCommands,
} from "@ava-cli/ReleaseCli/createReleaseCommands";

/** What a test wants the fake repository to look like. */
export type FakeRepoState = {
  /** The checked-out branch, or `"HEAD"` for a detached HEAD. */
  branch?: string;
  /** `git status --short` output; empty means a clean tree. */
  trackedChanges?: string;
  /** What `gh api repos/... .permissions.push` answers. */
  pushPermission?: CommandResult;
  /** Whether `git fetch` succeeds. */
  fetchOk?: boolean;
  /** Whether a local target branch exists to fast-forward later. */
  localTargetExists?: boolean;
  /** Tip of `origin/<branch>`. */
  originSource?: string;
  /** Tip of the origin target branch, or `undefined` when it does not exist. */
  originTarget?: string | undefined;
  /** Tip of the local checked-out branch (`refs/heads/<branch>`). */
  localSource?: string;
  /**
   * A tag named like the checked-out branch, or `undefined` for none. As in
   * git, a bare `develop` then resolves to the tag.
   */
  sourceTag?: string | undefined;
  /** Tip of the local target branch (`refs/heads/<target>`). */
  localTarget?: string;
  /**
   * A tag named like the target branch, or `undefined` for none. As in git, a
   * bare `main` then resolves to the tag, not the branch.
   */
  targetTag?: string | undefined;
  /** The `origin` URL, which decides whether the permission check applies. */
  remoteUrl?: string;
  /** Mirrors `createReleaseCommands`' `--dry-run` mode. */
  dryRun?: boolean;
};

const OK: CommandResult = { ok: true, stdout: "", stderr: "" };

/**
 * Branches preflight must refuse. Besides the target branch, a feature
 * branch, and the retired source and target branches, these are near-misses
 * of `develop`, so a prefix, suffix, or substring match on it turns these
 * tests red.
 */
export const REFUSED_BRANCHES: readonly string[] = [
  "main",
  "alpha-dev",
  "alpha",
  "feat/something",
  "demo/measles",
  "develop-old",
  "develop/x",
  "develop2",
  "heads/develop",
  "origin/develop",
];

type FilledRepoState = Required<
  Omit<FakeRepoState, "originTarget" | "sourceTag" | "targetTag">
> & {
  originTarget: string | undefined;
  sourceTag: string | undefined;
  targetTag: string | undefined;
};

function _fillRepoStateDefaults(
  state: Readonly<FakeRepoState>,
): FilledRepoState {
  return {
    branch: RELEASE_SOURCE_BRANCH,
    trackedChanges: "",
    pushPermission: { ok: true, stdout: "true", stderr: "" },
    fetchOk: true,
    localTargetExists: true,
    originSource: "source-sha",
    originTarget: "target-sha",
    localSource: "source-sha",
    sourceTag: undefined,
    localTarget: "local-target-sha",
    targetTag: undefined,
    remoteUrl: "git@github.com:AvandarLabs/avandar.git",
    dryRun: false,
    ...state,
  };
}

function _getShaFromRevision({
  state,
  revision,
}: Readonly<{
  state: FilledRepoState;
  revision: string;
}>): string | undefined {
  if (state.branch !== RELEASE_SOURCE_BRANCH) {
    return undefined;
  }
  const tipByRevision: Record<string, string | undefined> = {
    [`refs/remotes/origin/${state.branch}`]: state.originSource,
    [`refs/remotes/origin/${RELEASE_TARGET_BRANCH}`]: state.originTarget,
    [`refs/heads/${state.branch}`]: state.localSource,
    [state.branch]: state.sourceTag ?? state.localSource,
    [`refs/heads/${RELEASE_TARGET_BRANCH}`]: state.localTarget,
    [RELEASE_TARGET_BRANCH]: state.targetTag ?? state.localTarget,
  };
  return tipByRevision[revision];
}

function _readHeadRef(state: Readonly<FilledRepoState>): string | undefined {
  return state.branch === "HEAD" ? undefined : `refs/heads/${state.branch}`;
}

function _createReadGit({
  state,
  executedCommands,
}: Readonly<{
  state: FilledRepoState;
  executedCommands: string[];
}>): (args: readonly string[]) => string | undefined {
  return (args: readonly string[]): string | undefined => {
    executedCommands.push(`git ${args.join(" ")}`);
    const [verb] = args;
    return verb === "status"
      ? state.trackedChanges
      : verb === "remote"
        ? state.remoteUrl
        : verb === "symbolic-ref"
          ? _readHeadRef(state)
          : verb === "rev-parse"
            ? _getShaFromRevision({ state, revision: args.at(-1) ?? "" })
            : undefined;
  };
}

function _createTryGit({
  state,
  executedCommands,
}: Readonly<{
  state: FilledRepoState;
  executedCommands: string[];
}>): (args: readonly string[]) => CommandResult {
  return (args: readonly string[]): CommandResult => {
    executedCommands.push(`git ${args.join(" ")}`);
    if (args[0] === "fetch") {
      return state.fetchOk
        ? OK
        : { ok: false, stdout: "", stderr: "permission denied" };
    }
    // `refExists` runs `rev-parse --verify --quiet <ref>` through here.
    const looksUpLocalTarget = args.some((arg) => {
      return arg === `refs/heads/${RELEASE_TARGET_BRANCH}`;
    });
    return looksUpLocalTarget && !state.localTargetExists
      ? { ok: false, stdout: "", stderr: "" }
      : OK;
  };
}

/**
 * A `ReleaseCommands` that answers from canned state instead of running
 * anything, so preflight's refusals are testable without a repo, a remote, or
 * `gh`.
 */
export function createFakeCommands(state: Readonly<FakeRepoState> = {}): {
  git: ReleaseCommands;
  executedCommands: string[];
} {
  const filledState = _fillRepoStateDefaults(state);
  const executedCommands: string[] = [];
  const recordMutation = (
    command: string,
    args: readonly string[],
  ): CommandResult => {
    if (filledState.dryRun) {
      return OK;
    }
    executedCommands.push(`MUTATE ${command} ${args.join(" ")}`);
    return OK;
  };

  const git: ReleaseCommands = {
    repoRoot: "/tmp/fake-repo",
    dryRun: filledState.dryRun,
    readGit: _createReadGit({ state: filledState, executedCommands }),
    tryGit: _createTryGit({ state: filledState, executedCommands }),
    readCommand: (command: string, args: readonly string[]): CommandResult => {
      executedCommands.push(`${command} ${args.join(" ")}`);
      return filledState.pushPermission;
    },
    mutate: recordMutation,
    mutateQuietly: recordMutation,
  };
  return { git, executedCommands };
}

/** Whether any executed command contained `fragment`. */
export function hasRunCommand(
  executedCommands: readonly string[],
  fragment: string,
): boolean {
  return executedCommands.some((command) => {
    return command.includes(fragment);
  });
}
