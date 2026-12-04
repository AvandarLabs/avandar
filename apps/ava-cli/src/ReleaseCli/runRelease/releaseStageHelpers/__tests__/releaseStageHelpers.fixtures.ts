import { Acclimate } from "@avandar/acclimate";
import { expect, vi } from "vitest";
import type {
  CommandResult,
  ReleaseCommands,
} from "@ava-cli/ReleaseCli/createReleaseCommands";
import type { ReleasePlan } from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/releaseStageHelpers";

const OK: CommandResult = { ok: true, stdout: "", stderr: "" };

/** The checkout a fake `ReleaseCommands` describes. */
export type FakeCheckout = {
  /** The checked-out branch, or undefined for a detached HEAD. */
  branch?: string;
  /** The commit HEAD starts at. Defaults to `source-sha`. */
  head?: string;
  /** `git status --short` output. Empty or omitted means a clean tree. */
  trackedChanges?: string;
  /** `git worktree list --porcelain` output. */
  worktreeList?: string;
  /** The origin URL. */
  remoteUrl?: string;
};

const TREE_SUFFIX = "^{tree}";

function _readFakeGit(
  options: Readonly<{
    checkout: FakeCheckout;
    head: string;
    args: readonly string[];
  }>,
): string | undefined {
  const { checkout, head, args } = options;
  const lastArg = args.at(-1) ?? "";
  switch (args[0]) {
    case "worktree":
      return checkout.worktreeList ?? "";
    case "remote":
      return checkout.remoteUrl;
    case "status":
      return checkout.trackedChanges ?? "";
    case "symbolic-ref":
      return checkout.branch === undefined
        ? undefined
        : `refs/heads/${checkout.branch}`;
    default:
      return lastArg.endsWith(TREE_SUFFIX)
        ? `${lastArg.slice(0, -TREE_SUFFIX.length)}-tree`
        : lastArg === "HEAD"
          ? head
          : undefined;
  }
}

/**
 * A `ReleaseCommands` that runs nothing and records every mutation as one
 * space-joined string, so a test can assert the exact commands a stage would
 * run. `commit-tree` answers with `release-commit-sha`, and a `git commit`
 * moves HEAD to `version-commit-sha`.
 */
export function createFakeCommands(checkout: Readonly<FakeCheckout> = {}): {
  git: ReleaseCommands;
  mutations: string[];
} {
  const mutations: string[] = [];
  let head = checkout.head ?? "source-sha";
  const recordMutation = (
    command: string,
    args: readonly string[],
  ): CommandResult => {
    mutations.push([command, ...args].join(" "));
    if (command === "git" && args[0] === "commit") {
      head = "version-commit-sha";
    }
    return args[0] === "commit-tree"
      ? { ok: true, stdout: "release-commit-sha", stderr: "" }
      : OK;
  };
  const git: ReleaseCommands = {
    repoRoot: "/tmp/fake-repo",
    dryRun: false,
    readGit: (args: readonly string[]) => {
      return _readFakeGit({ checkout, head, args });
    },
    tryGit: () => {
      return OK;
    },
    readCommand: () => {
      return OK;
    },
    mutate: recordMutation,
    mutateQuietly: recordMutation,
  };
  return { git, mutations };
}

/** The plan the tests release: 0.14.2, with develop moving to 0.14.3-dev. */
export const RELEASE_PLAN: Readonly<ReleasePlan> = {
  sourceVersion: "0.14.2-dev",
  releaseVersion: "0.14.2",
  nextVersion: "0.14.3",
  releaseTag: "v0.14.2",
};

/** Everything a spied `Acclimate.log` printed, one call per line. */
export function getLoggedText(): string {
  return vi
    .mocked(Acclimate.log)
    .mock.calls.map((call) => {
      return call
        .map((arg) => {
          return typeof arg === "string" ? arg : JSON.stringify(arg);
        })
        .join(" ");
    })
    .join("\n");
}

/** A run URL the fake `gh run list` reports, so a test can find it. */
export const CI_RUN_URL =
  "https://github.com/AvandarLabs/avandar/actions/runs/1";

const GH_RESULT_BY_VERDICT: Readonly<Record<string, CommandResult>> = {
  passed: {
    ok: true,
    stdout: JSON.stringify([
      {
        headSha: "source-sha",
        status: "completed",
        conclusion: "success",
        url: CI_RUN_URL,
      },
    ]),
    stderr: "",
  },
  failed: {
    ok: true,
    stdout: JSON.stringify([
      {
        headSha: "source-sha",
        status: "completed",
        conclusion: "failure",
        url: CI_RUN_URL,
      },
    ]),
    stderr: "",
  },
  pending: {
    ok: true,
    stdout: JSON.stringify([
      {
        headSha: "source-sha",
        status: "in_progress",
        conclusion: "",
        url: CI_RUN_URL,
      },
    ]),
    stderr: "",
  },
  missing: { ok: true, stdout: "[]", stderr: "" },
  unknown: { ok: false, stdout: "", stderr: "gh: not logged in" },
};

/**
 * Fake commands whose `gh run list` reports `verdict` for `source-sha`, plus
 * every non-git command they were asked to read.
 */
export function createFakeCommandsWithCi(verdict: string): {
  git: ReleaseCommands;
  mutations: string[];
  readCommands: string[];
} {
  const { git, mutations } = createFakeCommands();
  const readCommands: string[] = [];
  const ghResult = GH_RESULT_BY_VERDICT[verdict] ?? OK;
  return {
    git: {
      ...git,
      readCommand: (command: string, args: readonly string[]) => {
        readCommands.push([command, ...args].join(" "));
        return ghResult;
      },
    },
    mutations,
    readCommands,
  };
}

/**
 * Each non-passing verdict with the words that name it, which the `--yes` stop
 * must repeat so the reader knows why nothing was released.
 */
export const NON_PASSING_VERDICT_TEXT: ReadonlyArray<[string, string]> = [
  ["failed", `Staging CI did not pass (failure): ${CI_RUN_URL}`],
  ["pending", `Staging CI has not finished (in_progress): ${CI_RUN_URL}`],
  ["missing", "No staging CI run was found for this commit."],
  ["unknown", "Could not check staging CI: "],
];

/**
 * Every verdict other than a pass, which asks before releasing, or stops the
 * release under `--yes`.
 */
export const NON_PASSING_VERDICTS = NON_PASSING_VERDICT_TEXT.map(
  ([verdict]) => {
    return verdict;
  },
);

/** The rejection message of a `confirmCiVerdict` call that must stop. */
export async function readStopMessage(
  confirmation: Promise<void>,
): Promise<string> {
  const error = await confirmation.then(
    () => {
      return undefined;
    },
    (rejection: unknown) => {
      return rejection;
    },
  );
  expect(error).toBeInstanceOf(Error);
  return error instanceof Error ? error.message : "";
}
