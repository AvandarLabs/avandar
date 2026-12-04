import { RELEASE_SOURCE_BRANCH } from "@ava-cli/ReleaseCli/releaseBranches/releaseBranches";
import {
  createFakeCommands,
  hasRunCommand,
  REFUSED_BRANCHES,
} from "@ava-cli/ReleaseCli/runPreflight/__tests__/runPreflight.fixtures";
import { runPreflight } from "@ava-cli/ReleaseCli/runPreflight/runPreflight";
import { describe, expect, it } from "vitest";

describe("runPreflight", () => {
  it("passes when the repo is on develop, clean, writable, and in sync", () => {
    const { git } = createFakeCommands();

    const result = runPreflight(git);

    expect(result.ok).toBe(true);
    expect(result.ok === true && result.originSourceSha).toBe("source-sha");
    expect(result.ok === true && result.originTargetSha).toBe("target-sha");
    // Downstream, `updateLocalTargetRef` branches on this.
    expect(result.ok === true && result.localTargetSha).toBe(
      "local-target-sha",
    );
  });

  it("reads the local target branch, not a tag with the same name", () => {
    const { git } = createFakeCommands({ targetTag: "tag-sha" });

    const result = runPreflight(git);

    expect(result.ok === true && result.localTargetSha).toBe(
      "local-target-sha",
    );
  });

  it("reports no local target branch on a fresh clone", () => {
    const { git } = createFakeCommands({ localTargetExists: false });

    const result = runPreflight(git);

    expect(result.ok).toBe(true);
    expect(result.ok === true && result.localTargetSha).toBeUndefined();
  });

  it.each([...REFUSED_BRANCHES, "HEAD"])(
    "refuses %s as the wrong branch",
    (branch) => {
      const { git } = createFakeCommands({ branch });

      const result = runPreflight(git);

      expect(result.ok === false && result.reason).toBe("wrong-branch");
    },
  );

  it.each(REFUSED_BRANCHES)("names %s and develop in the refusal", (branch) => {
    const { git } = createFakeCommands({ branch });

    const result = runPreflight(git);

    expect(result.ok === false && result.message).toBe(
      `Releases are cut from "develop" (currently on "${branch}").`,
    );
  });

  it("names a detached HEAD and develop in the refusal", () => {
    const { git } = createFakeCommands({ branch: "HEAD" });

    const result = runPreflight(git);

    expect(result.ok === false && result.message).toBe(
      'Releases are cut from "develop" (currently on "a detached HEAD").',
    );
  });

  it.each([...REFUSED_BRANCHES, "HEAD"])(
    "runs only the branch lookup on %s",
    (branch) => {
      const { git, executedCommands } = createFakeCommands({ branch });

      runPreflight(git);

      // No status, gh, fetch, or push follows a refused branch.
      expect(executedCommands).toHaveLength(1);
    },
  );

  it("refuses a dirty tree and shows what is dirty", () => {
    const { git } = createFakeCommands({ trackedChanges: " M package.json" });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("dirty-tree");
    expect(result.ok === false && result.message).toContain(" M package.json");
    expect(result.ok === false && result.message).toContain(
      "this checkout is not the commit being released",
    );
  });

  it("refuses when gh reports no push access, before fetching", () => {
    const { git, executedCommands } = createFakeCommands({
      pushPermission: { ok: true, stdout: "false", stderr: "" },
    });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("no-push-permission");
    expect(result.ok === false && result.message).toContain(
      "AvandarLabs/avandar",
    );
    // The point of the check is to refuse before anything is pushed.
    expect(hasRunCommand(executedCommands, "fetch")).toBe(false);
  });

  it("checks push permission on a dry run too, and still lets it pass", () => {
    // A dry run must reach the same verdict as the real thing. Wiring this
    // check to a mutation instead of a read would make every dry run refuse,
    // because mutations short-circuit to empty output under `dryRun`.
    const { git, executedCommands } = createFakeCommands({ dryRun: true });

    const result = runPreflight(git);

    expect(result.ok).toBe(true);
    expect(hasRunCommand(executedCommands, "gh api")).toBe(true);
  });

  it("refuses when gh cannot answer, rather than assuming access", () => {
    const { git } = createFakeCommands({
      pushPermission: {
        ok: false,
        stdout: "",
        stderr: "gh: not logged in\nTry: gh auth login",
      },
    });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe(
      "unverified-push-permission",
    );
    // The first stderr line reaches the message; the hint block does not.
    expect(result.ok === false && result.message).toContain("not logged in");
    expect(result.ok === false && result.message).not.toContain("Try:");
    // ...and the message still says how to fix it.
    expect(result.ok === false && result.message).toContain("gh auth login");
  });

  it("still explains itself when gh fails silently", () => {
    const { git } = createFakeCommands({
      pushPermission: { ok: false, stdout: "", stderr: "" },
    });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe(
      "unverified-push-permission",
    );
    expect(result.ok === false && result.message).toContain(
      "the gh CLI could not answer",
    );
  });

  it("skips the permission check when origin is not a GitHub remote", () => {
    const { git, executedCommands } = createFakeCommands({
      remoteUrl: "/tmp/some/local/bare/repo",
    });

    const result = runPreflight(git);

    expect(result.ok).toBe(true);
    expect(hasRunCommand(executedCommands, "gh")).toBe(false);
  });

  it("refuses when develop is out of sync with origin/develop", () => {
    const { git } = createFakeCommands({ localSource: "some-other-sha" });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("out-of-sync");
    expect(result.ok === false && result.message).toContain(
      `origin/${RELEASE_SOURCE_BRANCH}`,
    );
  });

  it("refuses unpushed develop commits even when a same-named tag matches origin", () => {
    const { git } = createFakeCommands({
      localSource: "unpushed-sha",
      sourceTag: "source-sha",
    });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("out-of-sync");
  });

  it("refuses when origin/main is missing", () => {
    const { git } = createFakeCommands({ originTarget: undefined });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("missing-ref");
    expect(result.ok === false && result.message).toBe(
      "origin/main does not exist.",
    );
  });

  it("refuses when origin cannot be fetched", () => {
    const { git } = createFakeCommands({ fetchOk: false });

    const result = runPreflight(git);

    expect(result.ok === false && result.reason).toBe("fetch-failed");
    // git's own reason has to survive into the message.
    expect(result.ok === false && result.message).toContain(
      "permission denied",
    );
  });
});
