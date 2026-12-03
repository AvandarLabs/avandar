import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  commitPackage,
  createRepos,
  runGit,
} from "@ava-cli/ReleaseCli/__tests__/ReleaseCli.fixtures";
import { ReleaseCli } from "@ava-cli/ReleaseCli/ReleaseCli";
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

describe("ava release get-prod-version", () => {
  let directory: string;
  let origin: string;
  let repoRoot: string;
  let originalArgv: string[];
  let originalExitCode: typeof process.exitCode;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "ava-prod-version-"));
    ({ origin, repoRoot } = createRepos(directory));
    originalArgv = process.argv;
    originalExitCode = process.exitCode;
    process.argv = [process.execPath, "ava", "release", "get-prod-version"];
    process.exitCode = undefined;
    vi.spyOn(process, "cwd").mockReturnValue(join(repoRoot, "apps/ava-cli"));
    vi.spyOn(console, "log").mockImplementation(noop);
    vi.spyOn(console, "error").mockImplementation(noop);
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true, force: true });
  });

  it("prints only the latest origin/main version from a dirty feature checkout", async () => {
    const LOCAL_PACKAGE = '{"version":"99.0.0-dev"}\n';
    writeFileSync(join(repoRoot, "package.json"), LOCAL_PACKAGE);
    // A narrowed fetch configuration must not leave the main lookup stale.
    runGit({
      cwd: repoRoot,
      args: ["remote", "set-branches", "origin", "develop"],
    });

    await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

    expect(console.log).toHaveBeenCalledExactlyOnceWith("0.13.2");
    expect(console.error).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
    expect(runGit({ cwd: repoRoot, args: ["branch", "--show-current"] })).toBe(
      "feat/local-work",
    );
    expect(readFileSync(join(repoRoot, "package.json"), "utf8")).toBe(
      LOCAL_PACKAGE,
    );
    expect(runGit({ cwd: repoRoot, args: ["show", "main:package.json"] })).toBe(
      '{"version":"0.12.0"}',
    );
  });

  it("fails on stderr instead of printing a cached version when origin is unavailable", async () => {
    runGit({
      cwd: repoRoot,
      args: ["remote", "set-url", "origin", join(directory, "missing")],
    });

    await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("Could not fetch"),
    );
    expect(process.exitCode).toBe(1);
  });

  it("fails instead of printing a cached version when main no longer exists on origin", async () => {
    runGit({ cwd: origin, args: ["branch", "-m", "archived"] });

    await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("Could not fetch"),
    );
    expect(process.exitCode).toBe(1);
  });

  it.each([
    "invalid JSON",
    "{}",
    '{"version":42}',
    '{"version":""}',
    '{"version":"  "}',
  ])(
    "fails on stderr when main has no usable package version: %s",
    async (contents) => {
      commitPackage({ repoRoot: origin, contents });

      await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

      expect(console.log).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("version"),
      );
      expect(process.exitCode).toBe(1);
    },
  );

  it("explains the repository requirement on stderr when invoked outside Avandar", async () => {
    vi.mocked(process.cwd).mockReturnValue(directory);

    await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("repository"),
    );
    expect(process.exitCode).toBe(1);
  });

  it("prints help without needing a repository", async () => {
    vi.mocked(process.cwd).mockReturnValue(directory);
    process.argv.push("--help");

    await ReleaseCli.getCommandCli("get-prod-version").state.action?.({});

    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining("ava release get-prod-version"),
    );
    expect(console.error).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });
});
