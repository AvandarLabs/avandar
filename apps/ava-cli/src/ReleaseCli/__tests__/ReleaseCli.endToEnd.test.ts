import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BRANCH_NAMED_TAGS,
  checkOutFreshSourceBranch,
  END_TO_END_RELEASE_CASES,
  isolateFromUserConfig,
  listRefs,
  readBranchTips,
  readPackageVersion,
  runGit,
} from "@ava-cli/ReleaseCli/__tests__/ReleaseCli.fixtures";
import { runRelease } from "@ava-cli/ReleaseCli/runRelease/runRelease";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi");
vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");
vi.mock("@ava-cli/ReleaseCli/runRelease/runRelease", async (importOriginal) => {
  const actualModule =
    await importOriginal<
      typeof import("@ava-cli/ReleaseCli/runRelease/runRelease")
    >();
  return { ...actualModule, runRelease: vi.fn(actualModule.runRelease) };
});

describe.each(END_TO_END_RELEASE_CASES)(
  "ava release end to end on $sourceBranch",
  (releaseCase) => {
    const { sourceBranch, targetBranch, releaseTag } = releaseCase;
    let directory: string;
    let origin: string;
    let checkout: string;
    let tipsBefore: Record<string, string>;
    let tipsAfter: Record<string, string>;

    beforeAll(async () => {
      directory = mkdtempSync(join(tmpdir(), "ava-release-e2e-"));
      isolateFromUserConfig(directory);
      ({ origin, checkout } = checkOutFreshSourceBranch({
        directory,
        sourceBranch,
      }));
      tipsBefore = readBranchTips(origin);
      await runRelease({
        version: releaseCase.version,
        nextVersion: releaseCase.nextVersion,
        yes: true,
        dryRun: false,
        skipCiCheck: true,
        skipChangelog: true,
      });
      tipsAfter = readBranchTips(origin);
    }, 30_000);

    afterAll(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    });

    /** The `n`th parent of the published target commit, 1-based. */
    const _readTargetParent = (parentNumber: number): string => {
      return runGit({
        cwd: origin,
        args: ["rev-parse", `${tipsAfter[targetBranch]}^${parentNumber}`],
      });
    };

    it(`leaves ${releaseCase.retiredLineBranches.join(" and ")} on origin untouched`, () => {
      releaseCase.retiredLineBranches.forEach((branch) => {
        expect(tipsAfter[branch]).toBe(tipsBefore[branch]);
      });
    });

    it(`gives ${targetBranch} its old tip as the first parent`, () => {
      expect(_readTargetParent(1)).toBe(tipsBefore[targetBranch]);
    });

    it(`gives ${targetBranch} a second parent that is the version commit on the old ${sourceBranch}`, () => {
      const versionCommit = _readTargetParent(2);
      expect(
        runGit({
          cwd: origin,
          args: ["log", "-1", "--format=%s", versionCommit],
        }),
      ).toBe(`Release: ${releaseTag} [skip deploy]`);
      expect(
        runGit({ cwd: origin, args: ["rev-parse", `${versionCommit}^`] }),
      ).toBe(tipsBefore[sourceBranch]);
    });

    it(`gives ${targetBranch} exactly the version commit's tree`, () => {
      expect(
        runGit({
          cwd: origin,
          args: ["rev-parse", `${tipsAfter[targetBranch]}^{tree}`],
        }),
      ).toBe(
        runGit({
          cwd: origin,
          args: ["rev-parse", `${_readTargetParent(2)}^{tree}`],
        }),
      );
    });

    it(`publishes package.json at ${releaseCase.releaseVersion} on ${targetBranch}`, () => {
      expect(
        readPackageVersion({
          repoRoot: origin,
          revision: tipsAfter[targetBranch] ?? "",
        }),
      ).toBe(releaseCase.releaseVersion);
    });

    it(`tags ${targetBranch} with the annotated tag ${releaseTag}`, () => {
      expect(
        runGit({
          cwd: origin,
          args: ["cat-file", "-t", `refs/tags/${releaseTag}`],
        }),
      ).toBe("tag");
      expect(
        runGit({
          cwd: origin,
          args: ["rev-parse", `refs/tags/${releaseTag}^{commit}`],
        }),
      ).toBe(tipsAfter[targetBranch]);
    });

    it(`creates no ${releaseCase.retiredLineTag} tag`, () => {
      expect(
        runGit({
          cwd: origin,
          args: ["tag", "--list", releaseCase.retiredLineTag],
        }),
      ).toBe("");
    });

    it(`moves ${sourceBranch} to a bump commit at ${releaseCase.nextDevVersion} on top of the version commit`, () => {
      const sourceTip = tipsAfter[sourceBranch] ?? "";
      expect(
        runGit({ cwd: origin, args: ["log", "-1", "--format=%s", sourceTip] }),
      ).toBe(`Bump version to ${releaseCase.nextDevVersion} [skip deploy]`);
      expect(
        runGit({ cwd: origin, args: ["rev-parse", `${sourceTip}^`] }),
      ).toBe(_readTargetParent(2));
      expect(
        readPackageVersion({ repoRoot: origin, revision: sourceTip }),
      ).toBe(releaseCase.nextDevVersion);
    });

    it(`moves the local ${targetBranch} branch to the release`, () => {
      expect(
        runGit({
          cwd: checkout,
          args: ["rev-parse", `refs/heads/${targetBranch}`],
        }),
      ).toBe(tipsAfter[targetBranch]);
    });

    it(`leaves the local ${sourceBranch} at origin's bump commit`, () => {
      expect(
        runGit({
          cwd: checkout,
          args: ["rev-parse", `refs/heads/${sourceBranch}`],
        }),
      ).toBe(tipsAfter[sourceBranch]);
    });

    it("leaves the tags named like the branches on main", () => {
      BRANCH_NAMED_TAGS.forEach((tag) => {
        expect(
          runGit({ cwd: origin, args: ["rev-parse", `refs/tags/${tag}`] }),
        ).toBe(tipsBefore.main);
      });
    });

    it("leaves the checkout clean", () => {
      expect(runGit({ cwd: checkout, args: ["status", "--short"] })).toBe("");
    });
  },
);

describe.each(END_TO_END_RELEASE_CASES)(
  "ava release --dry-run end to end on $sourceBranch",
  (releaseCase) => {
    let directory: string;
    let origin: string;
    let checkout: string;
    let originRefsBefore: string;
    let checkoutRefsBefore: string;
    let headBefore: string;

    beforeAll(async () => {
      directory = mkdtempSync(join(tmpdir(), "ava-release-e2e-dry-"));
      isolateFromUserConfig(directory);
      ({ origin, checkout } = checkOutFreshSourceBranch({
        directory,
        sourceBranch: releaseCase.sourceBranch,
      }));
      // Fetched first, so the release's own fetch has nothing left to move.
      runGit({ cwd: checkout, args: ["fetch", "--prune", "--tags", "origin"] });
      originRefsBefore = listRefs(origin);
      checkoutRefsBefore = listRefs(checkout);
      headBefore = runGit({ cwd: checkout, args: ["rev-parse", "HEAD"] });
      await runRelease({
        version: releaseCase.version,
        nextVersion: releaseCase.nextVersion,
        yes: true,
        dryRun: true,
        skipCiCheck: true,
        skipChangelog: true,
      });
    }, 30_000);

    afterAll(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    });

    it("moves no ref on origin", () => {
      expect(listRefs(origin)).toBe(originRefsBefore);
    });

    it("moves no ref in the checkout", () => {
      expect(listRefs(checkout)).toBe(checkoutRefsBefore);
    });

    it("leaves HEAD where it was", () => {
      expect(runGit({ cwd: checkout, args: ["rev-parse", "HEAD"] })).toBe(
        headBefore,
      );
    });

    it("leaves the checkout clean", () => {
      expect(runGit({ cwd: checkout, args: ["status", "--short"] })).toBe("");
    });
  },
);
