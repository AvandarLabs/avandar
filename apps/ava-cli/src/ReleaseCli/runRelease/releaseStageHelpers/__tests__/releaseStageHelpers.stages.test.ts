import {
  createFakeCommands,
  getLoggedText,
  RELEASE_PLAN,
} from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/__tests__/releaseStageHelpers.fixtures";
import {
  printReleaseSummary,
  reportReleaseNotesOutcome,
} from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/releaseConfirmationStages";
import {
  bumpSourceToNextVersion,
  commitReleaseVersionOnSource,
  publishTargetAndTag,
  updateLocalTargetRef,
} from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/releaseStageHelpers";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeCheckout } from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/__tests__/releaseStageHelpers.fixtures";

vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");

describe("release stages", () => {
  beforeEach(() => {
    vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sets develop to 0.14.2 and pushes it by full ref", () => {
    const { git, mutations } = createFakeCommands({ branch: "develop" });

    const releaseSha = commitReleaseVersionOnSource(git, {
      plan: RELEASE_PLAN,
      originSourceSha: "source-sha",
    });

    expect(mutations).toEqual([
      "pnpm version 0.14.2 --no-git-tag-version",
      "git commit -m Release: v0.14.2 [skip deploy] -- package.json",
      "git push origin HEAD:refs/heads/develop",
    ]);
    expect(releaseSha).toBe("version-commit-sha");
  });

  it("commits nothing when develop is already at 0.14.2", () => {
    const { git, mutations } = createFakeCommands({ branch: "develop" });

    const releaseSha = commitReleaseVersionOnSource(git, {
      plan: {
        ...RELEASE_PLAN,
        sourceVersion: "0.14.2",
      },
      originSourceSha: "source-sha",
    });

    expect(mutations).toEqual([]);
    expect(releaseSha).toBe("source-sha");
  });

  it.each<[string, FakeCheckout]>([
    ["HEAD moved since preflight", { branch: "develop", head: "moved-sha" }],
    ["the checkout is on another branch", { branch: "main" }],
    ["the checkout is a detached HEAD", {}],
    [
      "a tracked file is modified",
      { branch: "develop", trackedChanges: " M src/app.ts" },
    ],
  ])(
    "refuses to commit the release version, running nothing, when %s",
    (_condition, checkout) => {
      const { git, mutations } = createFakeCommands(checkout);

      expect(() => {
        return commitReleaseVersionOnSource(git, {
          plan: RELEASE_PLAN,
          originSourceSha: "source-sha",
        });
      }).toThrow(/Nothing has been released\.$/);
      expect(mutations).toEqual([]);
    },
  );

  it("bumps develop to 0.14.3-dev and pushes it by full ref", () => {
    const { git, mutations } = createFakeCommands();

    bumpSourceToNextVersion(git, RELEASE_PLAN);

    expect(mutations).toEqual([
      "pnpm version 0.14.3-dev --no-git-tag-version",
      "git commit -m Bump version to 0.14.3-dev [skip deploy] -- package.json",
      "git push origin HEAD:refs/heads/develop",
    ]);
  });

  it("publishes refs/heads/main and tag v0.14.2 atomically", () => {
    const { git, mutations } = createFakeCommands();

    const releaseCommitSha = publishTargetAndTag(git, {
      plan: RELEASE_PLAN,
      releaseSha: "release-sha",
      originTargetSha: "target-sha",
    });

    expect(releaseCommitSha).toBe("release-commit-sha");
    expect(mutations.slice(1)).toEqual([
      "git tag -a v0.14.2 -m v0.14.2 release-commit-sha",
      "git push --atomic origin release-commit-sha:refs/heads/main refs/tags/v0.14.2:refs/tags/v0.14.2",
    ]);
  });

  it("titles the release commit Release 0.14.2, carrying develop's tree onto main", () => {
    const { git, mutations } = createFakeCommands();

    publishTargetAndTag(git, {
      plan: RELEASE_PLAN,
      releaseSha: "release-sha",
      originTargetSha: "target-sha",
    });

    expect(mutations[0]).toBe(
      "git commit-tree release-sha-tree -p target-sha -p release-sha -m Release 0.14.2\n\nSets main to develop's tree at release-sha verbatim. Written with git commit-tree, so this is a two-parent merge carrying develop's exact content with no merge resolution. See apps/ava-cli/src/ReleaseCli.",
    );
  });

  it("fast-forwards local main after a release", () => {
    const { git, mutations } = createFakeCommands();

    updateLocalTargetRef(git, {
      releaseCommitSha: "release-commit-sha",
      localTargetSha: "target-sha",
      originTargetSha: "target-sha",
    });

    expect(mutations).toEqual([
      "git update-ref refs/heads/main release-commit-sha",
    ]);
  });

  it("leaves local main alone while a worktree has it checked out", () => {
    const { git, mutations } = createFakeCommands({
      worktreeList: "worktree /tmp/main-checkout\nbranch refs/heads/main",
    });

    updateLocalTargetRef(git, {
      releaseCommitSha: "release-commit-sha",
      localTargetSha: "target-sha",
      originTargetSha: "target-sha",
    });

    expect(mutations).toEqual([]);
  });
});

describe("reportReleaseNotesOutcome", () => {
  beforeEach(() => {
    vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints nothing when notes were published", () => {
    reportReleaseNotesOutcome(
      { kind: "published", url: "https://github.com/x/y/releases/tag/v0.14.2" },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(Acclimate.log).not.toHaveBeenCalled();
  });

  it("prints the preview notes on a dry run without a retry hint", () => {
    reportReleaseNotesOutcome(
      { kind: "previewed", notes: "- Did a thing" },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(getLoggedText()).toContain("Did a thing");
    expect(getLoggedText()).not.toContain("ava release notes");
  });

  it("prints an informational line for no-changes", () => {
    reportReleaseNotesOutcome(
      { kind: "no-changes" },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(getLoggedText()).toContain("No commits found");
  });

  it("warns and prints the retry command when publishing failed", () => {
    reportReleaseNotesOutcome(
      { kind: "failed", reason: "network error" },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(getLoggedText()).toContain("network error");
    expect(getLoggedText()).toContain("ava release notes --version 0.14.2");
  });

  it("warns when a release already exists, without a retry hint", () => {
    reportReleaseNotesOutcome(
      {
        kind: "already-exists",
        url: "https://github.com/x/y/releases/tag/v0.14.2",
      },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(getLoggedText()).toContain(
      "Release notes already exist for v0.14.2",
    );
    expect(getLoggedText()).not.toContain("ava release notes");
  });

  it("warns and prints the retry command when the tag can't be found", () => {
    reportReleaseNotesOutcome(
      { kind: "tag-not-found" },
      { plan: RELEASE_PLAN, dryRun: false },
    );
    expect(getLoggedText()).toContain("Could not find tag v0.14.2");
    expect(getLoggedText()).toContain("ava release notes --version 0.14.2");
  });

  it("suppresses the retry hint for a failed outcome on a dry run", () => {
    reportReleaseNotesOutcome(
      { kind: "failed", reason: "network error" },
      { plan: RELEASE_PLAN, dryRun: true },
    );
    expect(getLoggedText()).toContain("network error");
    expect(getLoggedText()).not.toContain("ava release notes");
  });

  it("suppresses the retry hint for tag-not-found on a dry run", () => {
    reportReleaseNotesOutcome(
      { kind: "tag-not-found" },
      { plan: RELEASE_PLAN, dryRun: true },
    );
    expect(getLoggedText()).not.toContain("ava release notes");
  });
});

describe("printReleaseSummary", () => {
  beforeEach(() => {
    vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("links the production.yaml deploy run", () => {
    const { git } = createFakeCommands({
      remoteUrl: "git@github.com:AvandarLabs/avandar.git",
    });

    printReleaseSummary(git, {
      plan: RELEASE_PLAN,
      releaseSha: "release-sha",
    });

    expect(getLoggedText()).toContain(
      "Deploy run: https://github.com/AvandarLabs/avandar/actions/workflows/production.yaml",
    );
    expect(getLoggedText()).toContain(
      "https://github.com/AvandarLabs/avandar/releases/tag/v0.14.2",
    );
  });
});
