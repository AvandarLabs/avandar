import { promptToConfirm } from "@ava-cli/ReleaseCli/releasePromptHelpers";
import {
  CI_RUN_URL,
  createFakeCommands,
  createFakeCommandsWithCi,
  getLoggedText,
  NON_PASSING_VERDICTS,
  NON_PASSING_VERDICT_TEXT,
  readStopMessage,
  RELEASE_PLAN,
} from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/__tests__/releaseStageHelpers.fixtures";
import {
  confirmCiVerdict,
  confirmReleasePlan,
} from "@ava-cli/ReleaseCli/runRelease/releaseStageHelpers/releaseConfirmationStages";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");

describe("confirmCiVerdict", () => {
  beforeEach(() => {
    vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
    vi.mocked(promptToConfirm).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(promptToConfirm).mockReset();
  });

  it.each(["failed", "pending"])(
    "names the run URL when a %s run exists",
    async (verdict) => {
      const { git } = createFakeCommandsWithCi(verdict);

      await confirmCiVerdict(git, {
        commitSha: "source-sha",
        assumeYes: false,
        skip: false,
      });

      expect(getLoggedText()).toContain(CI_RUN_URL);
    },
  );

  it.each([false, true])(
    "proceeds on a passed staging run without asking (assumeYes: %s)",
    async (assumeYes) => {
      const { git, mutations } = createFakeCommandsWithCi("passed");

      await expect(
        confirmCiVerdict(git, {
          commitSha: "source-sha",
          assumeYes,
          skip: false,
        }),
      ).resolves.toBeUndefined();

      expect(promptToConfirm).not.toHaveBeenCalled();
      expect(mutations).toEqual([]);
    },
  );

  it.each(NON_PASSING_VERDICT_TEXT)(
    "stops a release on a %s verdict under --yes, naming it, without asking or changing anything",
    async (verdict, verdictText) => {
      const { git, mutations } = createFakeCommandsWithCi(verdict);

      const message = await readStopMessage(
        confirmCiVerdict(git, {
          commitSha: "source-sha",
          assumeYes: true,
          skip: false,
        }),
      );

      expect(message.startsWith(verdictText)).toBe(true);
      expect(message).toContain(
        "--yes does not release unless develop's staging CI passed.",
      );
      expect(message).toContain("Nothing has been released.");
      expect(message).toContain("--skip-ci-check");
      expect(promptToConfirm).not.toHaveBeenCalled();
      expect(mutations).toEqual([]);
    },
  );

  it("stops a dry run under --yes on a failed verdict, as the real release would", async () => {
    const { git, mutations } = createFakeCommandsWithCi("failed");

    const message = await readStopMessage(
      confirmCiVerdict(
        { ...git, dryRun: true },
        { commitSha: "source-sha", assumeYes: true, skip: false },
      ),
    );

    expect(message).toContain("Nothing has been released.");
    expect(promptToConfirm).not.toHaveBeenCalled();
    expect(mutations).toEqual([]);
  });

  it.each(NON_PASSING_VERDICTS)(
    "asks before a release on a %s verdict",
    async (verdict) => {
      const { git } = createFakeCommandsWithCi(verdict);

      await confirmCiVerdict(git, {
        commitSha: "source-sha",
        assumeYes: false,
        skip: false,
      });

      expect(promptToConfirm).toHaveBeenCalledExactlyOnceWith(
        "Release anyway?",
      );
    },
  );

  it("refuses a failed verdict with no terminal to ask on, changing nothing", async () => {
    const actualPromptHelpers = await vi.importActual<
      typeof import("@ava-cli/ReleaseCli/releasePromptHelpers")
    >("@ava-cli/ReleaseCli/releasePromptHelpers");
    vi.mocked(promptToConfirm).mockImplementation(
      actualPromptHelpers.promptToConfirm,
    );
    const requestInput = vi.spyOn(Acclimate, "requestInput");
    const originalIsTTY = process.stdin.isTTY;
    process.stdin.isTTY = false;
    const { git, mutations } = createFakeCommandsWithCi("failed");

    try {
      await expect(
        confirmCiVerdict(git, {
          commitSha: "source-sha",
          assumeYes: false,
          skip: false,
        }),
      ).rejects.toThrow(
        "A confirmation was not provided and there is no terminal to ask on.",
      );
    } finally {
      process.stdin.isTTY = originalIsTTY;
    }
    expect(requestInput).not.toHaveBeenCalled();
    expect(mutations).toEqual([]);
  });

  it("aborts a release when the reviewer declines a failed verdict", async () => {
    vi.mocked(promptToConfirm).mockResolvedValue(false);
    const { git } = createFakeCommandsWithCi("failed");

    await expect(
      confirmCiVerdict(git, {
        commitSha: "source-sha",
        assumeYes: false,
        skip: false,
      }),
    ).rejects.toThrow("Aborted.");
  });

  it("warns that --skip-ci-check skips develop's CI check, without checking it", async () => {
    const { git, readCommands } = createFakeCommandsWithCi("failed");

    await confirmCiVerdict(git, {
      commitSha: "source-sha",
      assumeYes: true,
      skip: true,
    });

    expect(readCommands).toEqual([]);
    expect(getLoggedText()).toContain("Skipping develop's CI check.");
  });
});

describe("confirmReleasePlan", () => {
  beforeEach(() => {
    vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
    vi.mocked(promptToConfirm).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks to release 0.14.2", async () => {
    const { git } = createFakeCommands();

    await confirmReleasePlan(git, {
      plan: RELEASE_PLAN,
      originSourceSha: "source-sha",
      originTargetSha: "target-sha",
      assumeYes: false,
    });

    expect(promptToConfirm).toHaveBeenCalledExactlyOnceWith("Release 0.14.2?");
  });

  it("warns that pushing main deploys production before asking", async () => {
    const { git } = createFakeCommands();

    await confirmReleasePlan(git, {
      plan: RELEASE_PLAN,
      originSourceSha: "source-sha",
      originTargetSha: "target-sha",
      assumeYes: false,
    });

    expect(getLoggedText()).toContain(
      "Pushing main deploys production and migrates the production database.",
    );
  });

  it("aborts when the reviewer declines", async () => {
    vi.mocked(promptToConfirm).mockResolvedValue(false);
    const { git } = createFakeCommands();

    await expect(
      confirmReleasePlan(git, {
        plan: RELEASE_PLAN,
        originSourceSha: "source-sha",
        originTargetSha: "target-sha",
        assumeYes: false,
      }),
    ).rejects.toThrow("Aborted.");
  });
});
