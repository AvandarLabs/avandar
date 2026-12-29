import {
  expectRefusalWithoutCall,
  runAvaThroughRealParser,
  waitForFirstCall,
} from "@ava-cli/ReleaseCli/__tests__/runAvaThroughRealParser";
import * as publishReleaseNotesModule from "@ava-cli/ReleaseCli/releaseChangelog/publishReleaseNotes/publishReleaseNotes";
import {
  captureStderr,
  getLoggedText,
} from "@ava-cli/ReleaseCli/ReleaseNotesCli/__tests__/ReleaseNotesCli.fixtures";
import * as findRepoRootModule from "@ava-cli/utils/findRepoRoot";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublishReleaseNotesOptions } from "@ava-cli/ReleaseCli/releaseChangelog/publishReleaseNotes/publishReleaseNotes";

vi.mock(
  "@ava-cli/ReleaseCli/releaseChangelog/publishReleaseNotes/publishReleaseNotes",
);
vi.mock("@ava-cli/utils/findRepoRoot");
vi.mock(
  "@ava-cli/ReleaseCli/releaseChangelog/collectReleaseChangelogCommits/collectReleaseChangelogCommits",
);
vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");

/** Run `ava release notes <flags>` through Acclimate's real argument parser. */
function _runAvaReleaseNotes(flags: readonly string[]): void {
  runAvaThroughRealParser(["release", "notes", ...flags]);
}

describe("ava release notes through the real argument parser", () => {
  let originalArgv: string[];
  let originalExitCode: typeof process.exitCode;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalArgv = process.argv;
    originalExitCode = process.exitCode;
    process.exitCode = undefined;
    vi.mocked(findRepoRootModule.findRepoRoot).mockReturnValue("/fake/repo");
    vi.mocked(publishReleaseNotesModule.publishReleaseNotes).mockReset();
    vi.mocked(publishReleaseNotesModule.publishReleaseNotes).mockResolvedValue({
      kind: "previewed",
      notes: "preview",
    });
    logSpy = vi.spyOn(Acclimate, "log").mockImplementation(() => {
      return undefined;
    });
    captureStderr();
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
  });

  /** Wait for the action to refuse, then prove it published nothing. */
  const _expectRefusal = async (expectedText: string): Promise<void> => {
    await expectRefusalWithoutCall({
      expectedText,
      readOutput: () => {
        return getLoggedText(logSpy);
      },
      guardedFunction: vi.mocked(publishReleaseNotesModule.publishReleaseNotes),
    });
  };

  /** Wait for the action to call the publisher, and return what it passed. */
  const _waitForPublishOptions =
    async (): Promise<PublishReleaseNotesOptions> => {
      const [, publishOptions] = await waitForFirstCall(
        vi.mocked(publishReleaseNotesModule.publishReleaseNotes),
      );
      return publishOptions;
    };

  it("parses --dry-run as dryRun: true", async () => {
    _runAvaReleaseNotes(["--version", "0.13.3", "--dry-run"]);

    expect(await _waitForPublishOptions()).toEqual({
      releaseTag: "v0.13.3",
      dryRun: true,
      update: false,
    });
  });

  it("refuses --dry-run=true with exit code 1, publishing nothing", async () => {
    _runAvaReleaseNotes(["--version", "0.13.3", "--dry-run=true"]);

    await _expectRefusal(
      "`--dry-run=true`: `--dry-run` takes no value. Pass it to turn it " +
        "on, or leave it out.",
    );
  });

  it("refuses --update=false, telling the user to leave --update out", async () => {
    _runAvaReleaseNotes(["--version", "0.13.3", "--update=false"]);

    await _expectRefusal(
      "`--update=false`: `--update` takes no value. Pass it to turn it on, " +
        "or leave it out.",
    );
  });

  it("refuses --update dry-run, which would otherwise publish for real", async () => {
    _runAvaReleaseNotes(["--version", "0.13.3", "--update", "dry-run"]);

    await _expectRefusal("Too many positional arguments provided.");
  });

  it("refuses an option typed with a long dash after --update", async () => {
    // An em dash, as an editor's autocorrect turns a pasted `--` into.
    const token = "\u2014dry-run";
    _runAvaReleaseNotes(["--version", "0.13.3", "--update", token]);

    await _expectRefusal("Too many positional arguments provided.");
  });

  it("accepts --version 0.15.0", async () => {
    _runAvaReleaseNotes(["--version", "0.15.0"]);

    expect(await _waitForPublishOptions()).toEqual({
      releaseTag: "v0.15.0",
      dryRun: false,
      update: false,
    });
  });

  it("accepts the global --env staging", async () => {
    _runAvaReleaseNotes(["--version", "0.13.3", "--env", "staging"]);

    expect(await _waitForPublishOptions()).toEqual({
      releaseTag: "v0.13.3",
      dryRun: false,
      update: false,
    });
    expect(process.exitCode).toBeUndefined();
  });
});
