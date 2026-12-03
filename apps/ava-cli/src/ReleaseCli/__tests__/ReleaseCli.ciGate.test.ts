import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkOutFreshSourceBranch,
  CI_RUN_URL,
  getStdoutText,
  invokeReleaseAction,
  isolateFromUserConfig,
  listRefs,
  readBranchTips,
  runGit,
} from "@ava-cli/ReleaseCli/__tests__/ReleaseCli.fixtures";
import { checkSourceBranchCi } from "@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi";
import { promptToConfirm } from "@ava-cli/ReleaseCli/releasePromptHelpers";
import { runRelease } from "@ava-cli/ReleaseCli/runRelease/runRelease";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CiStatus } from "@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi";

vi.mock("@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi");
vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");
vi.mock("@ava-cli/ReleaseCli/runRelease/runRelease", async (importOriginal) => {
  const actualModule =
    await importOriginal<
      typeof import("@ava-cli/ReleaseCli/runRelease/runRelease")
    >();
  return { ...actualModule, runRelease: vi.fn(actualModule.runRelease) };
});

/** One release the CI gate must let through, and the verdict it sees. */
type CiGateProceedCase = {
  name: string;
  sourceBranch: string;
  targetBranch: string;
  version: string;
  nextVersion: string;
  releaseTag: string;
  ciStatus: CiStatus;
  skipCiCheck: boolean;
};

const CI_GATE_PROCEED_CASES: readonly CiGateProceedCase[] = [
  {
    name: "develop with a failed verdict, --skip-ci-check and --yes",
    sourceBranch: "develop",
    targetBranch: "main",
    version: "0.14.2",
    nextVersion: "0.14.3",
    releaseTag: "v0.14.2",
    ciStatus: { kind: "failed", conclusion: "failure", url: CI_RUN_URL },
    skipCiCheck: true,
  },
  {
    name: "develop with a passed verdict and --yes",
    sourceBranch: "develop",
    targetBranch: "main",
    version: "0.14.2",
    nextVersion: "0.14.3",
    releaseTag: "v0.14.2",
    ciStatus: { kind: "passed", url: CI_RUN_URL },
    skipCiCheck: false,
  },
];

describe.each(CI_GATE_PROCEED_CASES)("ava release on $name", (proceedCase) => {
  let directory: string;
  let origin: string;
  let tipsBefore: Record<string, string>;

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "ava-release-ci-proceed-"));
    isolateFromUserConfig(directory);
    ({ origin } = checkOutFreshSourceBranch({
      directory,
      sourceBranch: proceedCase.sourceBranch,
    }));
    tipsBefore = readBranchTips(origin);
    vi.mocked(checkSourceBranchCi).mockClear();
    vi.mocked(checkSourceBranchCi).mockReturnValue(proceedCase.ciStatus);
  });

  afterAll(() => {
    vi.mocked(checkSourceBranchCi).mockReset();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it(`publishes ${proceedCase.targetBranch} and tags ${proceedCase.releaseTag}`, async () => {
    await runRelease({
      version: proceedCase.version,
      nextVersion: proceedCase.nextVersion,
      yes: true,
      dryRun: false,
      skipCiCheck: proceedCase.skipCiCheck,
      skipChangelog: true,
    });

    const tipsAfter = readBranchTips(origin);
    expect(tipsAfter[proceedCase.targetBranch]).not.toBe(
      tipsBefore[proceedCase.targetBranch],
    );
    expect(
      runGit({
        cwd: origin,
        args: ["rev-parse", `refs/tags/${proceedCase.releaseTag}^{commit}`],
      }),
    ).toBe(tipsAfter[proceedCase.targetBranch]);
    expect(promptToConfirm).not.toHaveBeenCalled();
    // --skip-ci-check must not read the verdict at all, and every other case
    // must read it, so the release really went through the CI gate.
    expect(checkSourceBranchCi).toHaveBeenCalledTimes(
      proceedCase.skipCiCheck ? 0 : 1,
    );
  }, 30_000);
});

/** One `ava release --yes` the CI gate must stop on a failed verdict. */
type CiGateStopCase = {
  name: string;
  dryRun: boolean;
  /** The flags on the command line, which the action checks before it runs. */
  flags: readonly string[];
};

const CI_GATE_STOP_CASES: readonly CiGateStopCase[] = [
  { name: "--yes", dryRun: false, flags: ["--yes"] },
  { name: "--dry-run --yes", dryRun: true, flags: ["--dry-run", "--yes"] },
];

describe.each(CI_GATE_STOP_CASES)(
  "ava release $name on develop with a failed verdict",
  (stopCase) => {
    let directory: string;
    let origin: string;
    let checkout: string;
    let originRefsBefore: string;
    let checkoutRefsBefore: string;
    let originalArgv: string[];
    let originalExitCode: typeof process.exitCode;
    let exitCode: typeof process.exitCode;

    beforeAll(async () => {
      directory = mkdtempSync(join(tmpdir(), "ava-release-ci-stop-"));
      isolateFromUserConfig(directory);
      ({ origin, checkout } = checkOutFreshSourceBranch({
        directory,
        sourceBranch: "develop",
      }));
      // Fetched first, so the release's own fetch has nothing left to move.
      runGit({ cwd: checkout, args: ["fetch", "--prune", "--tags", "origin"] });
      originRefsBefore = listRefs(origin);
      checkoutRefsBefore = listRefs(checkout);
      vi.mocked(checkSourceBranchCi).mockReturnValue({
        kind: "failed",
        conclusion: "failure",
        url: CI_RUN_URL,
      });
      vi.mocked(promptToConfirm).mockClear();
      originalArgv = process.argv;
      originalExitCode = process.exitCode;
      process.argv = [
        process.execPath,
        "ava",
        "release",
        ...stopCase.flags,
        "--skip-changelog",
      ];
      process.exitCode = undefined;

      await invokeReleaseAction({
        version: "0.14.2",
        nextVersion: "0.14.3",
        yes: true,
        dryRun: stopCase.dryRun,
        skipCiCheck: false,
        skipChangelog: true,
      });
      exitCode = process.exitCode;
    }, 30_000);

    afterAll(() => {
      process.argv = originalArgv;
      process.exitCode = originalExitCode;
      vi.mocked(checkSourceBranchCi).mockReset();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    });

    it("exits with code 1", () => {
      expect(exitCode).toBe(1);
    });

    it("says nothing was released and that --skip-ci-check overrides it", () => {
      const stdout = getStdoutText();
      expect(stdout).toContain(CI_RUN_URL);
      expect(stdout).toContain("Nothing has been released.");
      expect(stdout).toContain("--skip-ci-check");
    });

    it("echoes no command that would change state", () => {
      // Every mutating command is echoed as `$ <command>` before it runs, on
      // a dry run too, so no echo means the stop came before any of them.
      expect(getStdoutText()).not.toContain("$ ");
    });

    it("moves no ref on origin and creates no v0.14.2 tag", () => {
      expect(listRefs(origin)).toBe(originRefsBefore);
      expect(runGit({ cwd: origin, args: ["tag", "--list", "v0.14.2"] })).toBe(
        "",
      );
    });

    it("moves no ref in the checkout and leaves it clean", () => {
      expect(listRefs(checkout)).toBe(checkoutRefsBefore);
      expect(runGit({ cwd: checkout, args: ["status", "--short"] })).toBe("");
    });

    it("asks nothing", () => {
      expect(promptToConfirm).not.toHaveBeenCalled();
    });
  },
);
