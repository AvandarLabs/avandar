import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  captureStderr,
  createRepos,
  getStdoutText,
  invokeReleaseAction,
  listRefs,
  runGit,
} from "@ava-cli/ReleaseCli/__tests__/ReleaseCli.fixtures";
import { runRelease } from "@ava-cli/ReleaseCli/runRelease/runRelease";
import { noop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@ava-cli/ReleaseCli/checkSourceBranchCi/checkSourceBranchCi");
vi.mock("@ava-cli/ReleaseCli/releasePromptHelpers");
vi.mock("@ava-cli/ReleaseCli/runRelease/runRelease", async (importOriginal) => {
  const actualModule =
    await importOriginal<
      typeof import("@ava-cli/ReleaseCli/runRelease/runRelease")
    >();
  return { ...actualModule, runRelease: vi.fn(actualModule.runRelease) };
});

describe("ava release on a branch that is not a source branch", () => {
  let directory: string;
  let repoRoot: string;
  let originalArgv: string[];
  let originalExitCode: typeof process.exitCode;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "ava-release-refusal-"));
    ({ repoRoot } = createRepos(directory));
    runGit({ cwd: repoRoot, args: ["switch", "main"] });
    originalArgv = process.argv;
    originalExitCode = process.exitCode;
    process.argv = [process.execPath, "ava", "release"];
    process.exitCode = undefined;
    vi.spyOn(process, "cwd").mockReturnValue(join(repoRoot, "apps/ava-cli"));
    vi.spyOn(console, "log").mockImplementation(noop);
    vi.spyOn(console, "error").mockImplementation(noop);
    captureStderr();
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true, force: true });
  });

  it.each(["main", "alpha-dev"])(
    "refuses %s with exit code 1, naming develop",
    async (branch) => {
      runGit({ cwd: repoRoot, args: ["switch", "-C", branch] });

      await invokeReleaseAction({ dryRun: false });

      expect(process.exitCode).toBe(1);
      expect(getStdoutText()).toContain(
        `Releases are cut from "develop" (currently on "${branch}").`,
      );
    },
  );

  it("refuses main before fetching, committing, or pushing anything", async () => {
    const origin = join(directory, "origin");
    const refsBefore = listRefs(repoRoot);
    const originRefsBefore = listRefs(origin);

    await invokeReleaseAction({ dryRun: false });

    // A fetch would move origin/main to origin's newer commit.
    expect(listRefs(repoRoot)).toBe(refsBefore);
    expect(listRefs(origin)).toBe(originRefsBefore);
    expect(runGit({ cwd: repoRoot, args: ["status", "--short"] })).toBe("");
    // Every mutating command is echoed as `$ <command>` before it runs.
    expect(getStdoutText()).not.toContain("$ ");
  });

  it("accepts the global --env option and reaches the branch check", async () => {
    process.argv.push("--env", "staging");

    await invokeReleaseAction({ dryRun: false });

    const stdout = getStdoutText();
    expect(stdout).not.toContain("Unknown option");
    expect(stdout).toContain(
      'Releases are cut from "develop" (currently on "main").',
    );
  });

  it("names the branch, not heads/main, when a tag is also named main", async () => {
    runGit({ cwd: repoRoot, args: ["tag", "main"] });

    await invokeReleaseAction({ dryRun: false });

    expect(getStdoutText()).toContain('(currently on "main")');
  });

  it("refuses a detached HEAD, naming it", async () => {
    runGit({ cwd: repoRoot, args: ["switch", "--detach"] });

    await invokeReleaseAction({ dryRun: false });

    expect(process.exitCode).toBe(1);
    expect(getStdoutText()).toContain('(currently on "a detached HEAD")');
  });
});

describe("ava release on develop", () => {
  let directory: string;
  let repoRoot: string;
  let originalArgv: string[];
  let originalExitCode: typeof process.exitCode;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "ava-release-source-"));
    ({ repoRoot } = createRepos(directory));
    vi.mocked(runRelease).mockClear();
    originalArgv = process.argv;
    originalExitCode = process.exitCode;
    process.argv = [process.execPath, "ava", "release", "--dry-run"];
    process.exitCode = undefined;
    vi.spyOn(process, "cwd").mockReturnValue(join(repoRoot, "apps/ava-cli"));
    vi.spyOn(console, "log").mockImplementation(noop);
    captureStderr();
    vi.spyOn(console, "error").mockImplementation(noop);
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true, force: true });
  });

  it("refuses a dirty develop in preflight", async () => {
    runGit({ cwd: repoRoot, args: ["switch", "-c", "develop"] });
    // A tracked change makes preflight refuse locally, before any fetch.
    writeFileSync(join(repoRoot, "package.json"), '{"version":"dirty"}\n');

    await invokeReleaseAction({ dryRun: true });

    const stdout = getStdoutText();
    expect(stdout).toContain("The working tree has tracked changes");
    expect(process.exitCode).toBe(1);
  });

  it("refuses --dry-run=true --yes before the release starts, with exit code 1", async () => {
    runGit({ cwd: repoRoot, args: ["switch", "-c", "develop"] });
    const origin = join(directory, "origin");
    const refsBefore = listRefs(repoRoot);
    const originRefsBefore = listRefs(origin);
    process.argv = [
      process.execPath,
      "ava",
      "release",
      "--dry-run=true",
      "--yes",
    ];

    // Acclimate reads `--dry-run=true` as an unknown option named
    // `--dry-run=true`, so the action sees a real, unconfirmed release.
    await invokeReleaseAction({ dryRun: false, yes: true });

    expect(getStdoutText()).toContain("--dry-run=true");
    expect(runRelease).not.toHaveBeenCalled();
    // On develop a release that started would fetch, moving origin/main to
    // origin's newer commit, so unmoved refs also prove it never ran.
    expect(listRefs(repoRoot)).toBe(refsBefore);
    expect(listRefs(origin)).toBe(originRefsBefore);
    expect(process.exitCode).toBe(1);
  });
});

describe("ava release --help", () => {
  let originalArgv: string[];

  beforeEach(() => {
    originalArgv = process.argv;
    process.argv = [process.execPath, "ava", "release", "--help"];
    vi.spyOn(console, "log").mockImplementation(noop);
    captureStderr();
  });

  afterEach(() => {
    process.argv = originalArgv;
    vi.restoreAllMocks();
  });

  it("says main becomes an exact copy of develop, with no other line", async () => {
    await invokeReleaseAction({ version: "", nextVersion: "" });

    // Collapsed so the assertions survive re-wrapping the help text.
    const stdout = getStdoutText().replace(/\s+/g, " ");
    expect(stdout).toContain("main becomes an exact copy of develop");
    expect(stdout).toContain(
      "--skip-ci-check Do not check develop's staging CI.",
    );
    expect(stdout).not.toMatch(/alpha/i);
  });
});
