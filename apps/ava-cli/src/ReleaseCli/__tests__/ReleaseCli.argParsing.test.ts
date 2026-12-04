import {
  captureStderr,
  createReleaseOptions,
  getStdoutText,
} from "@ava-cli/ReleaseCli/__tests__/ReleaseCli.fixtures";
import {
  expectRefusalWithoutCall,
  runAvaThroughRealParser,
  waitForFirstCall,
} from "@ava-cli/ReleaseCli/__tests__/runAvaThroughRealParser";
import { runRelease } from "@ava-cli/ReleaseCli/runRelease/runRelease";
import { noop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReleaseOptions } from "@ava-cli/ReleaseCli/runRelease/runRelease";

vi.mock("@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi");
vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");
vi.mock("@ava-cli/ReleaseCli/runRelease/runRelease", async (importOriginal) => {
  const actualModule =
    await importOriginal<
      typeof import("@ava-cli/ReleaseCli/runRelease/runRelease")
    >();
  return { ...actualModule, runRelease: vi.fn(actualModule.runRelease) };
});

/** Run `ava release <flags>` through Acclimate's real argument parser. */
function _runAvaRelease(flags: readonly string[]): void {
  runAvaThroughRealParser(["release", ...flags]);
}

describe("ava release through the real argument parser", () => {
  let originalArgv: string[];
  let originalExitCode: typeof process.exitCode;

  beforeEach(() => {
    originalArgv = process.argv;
    originalExitCode = process.exitCode;
    process.exitCode = undefined;
    vi.mocked(runRelease).mockReset();
    vi.mocked(runRelease).mockResolvedValue(undefined);
    vi.spyOn(console, "log").mockImplementation(noop);
    captureStderr();
    vi.spyOn(console, "error").mockImplementation(noop);
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    // Puts back the real release for the tests that run it.
    vi.mocked(runRelease).mockReset();
    vi.restoreAllMocks();
  });

  /** Wait for the action to refuse, then prove no release started. */
  const _expectRefusal = async (expectedText: string): Promise<void> => {
    await expectRefusalWithoutCall({
      expectedText,
      readOutput: getStdoutText,
      guardedFunction: vi.mocked(runRelease),
    });
  };

  /** Wait for the action to start the release, and return its options. */
  const _waitForReleaseOptions = async (): Promise<ReleaseOptions> => {
    const [releaseOptions] = await waitForFirstCall(vi.mocked(runRelease));
    return releaseOptions;
  };

  it("parses --dry-run as dryRun: true", async () => {
    _runAvaRelease(["--dry-run"]);

    expect(await _waitForReleaseOptions()).toEqual(
      createReleaseOptions({ dryRun: true }),
    );
  });

  it("refuses --dry-run=true --yes with exit code 1, starting no release", async () => {
    _runAvaRelease(["--dry-run=true", "--yes"]);

    await _expectRefusal(
      "`--dry-run=true`: `--dry-run` takes no value. Pass it to turn it on, " +
        "or leave it out.",
    );
  });

  it("refuses --yes=false, telling the user to leave --yes out", async () => {
    _runAvaRelease(["--yes=false"]);

    await _expectRefusal(
      "`--yes=false`: `--yes` takes no value. Pass it to turn it on, or " +
        "leave it out.",
    );
  });

  it("refuses --dry-run=false, telling the user to leave --dry-run out", async () => {
    _runAvaRelease(["--dry-run=false"]);

    await _expectRefusal(
      "`--dry-run=false`: `--dry-run` takes no value. Pass it to turn it " +
        "on, or leave it out.",
    );
  });

  it("refuses --yes dry-run, which would otherwise release for real", async () => {
    _runAvaRelease(["--yes", "dry-run"]);

    await _expectRefusal("Too many positional arguments provided.");
  });

  it("refuses a mistyped --verison 0.11.0 with only the unknown option", async () => {
    _runAvaRelease(["--verison", "0.11.0"]);

    await _expectRefusal('Unknown option "--verison"');
  });

  it("refuses an option typed with a long dash after --yes", async () => {
    // An en dash, as an editor's autocorrect turns a pasted `--` into.
    const token = "\u2013dry-run";
    _runAvaRelease(["--yes", token]);

    await _expectRefusal("Too many positional arguments provided.");
  });

  it("accepts --version 0.15.0", async () => {
    _runAvaRelease(["--version", "0.15.0"]);

    expect(await _waitForReleaseOptions()).toEqual(
      createReleaseOptions({ version: "0.15.0" }),
    );
  });

  it("accepts the global --env staging", async () => {
    _runAvaRelease(["--env", "staging", "--dry-run"]);

    expect(await _waitForReleaseOptions()).toEqual(
      createReleaseOptions({ dryRun: true }),
    );
    expect(process.exitCode).toBeUndefined();
  });
});
