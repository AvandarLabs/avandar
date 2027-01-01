/** The argv and exit behavior of the offline data pages subcommand. */
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { join, resolve } from "node:path";
import {
  DATA_PAGES_COMMAND_HELP_SPECS,
  DataPagesCli,
} from "@ava-cli/DataPagesCli/DataPagesCli";
import { CommandHelp } from "@ava-cli/utils/CommandHelp/CommandHelp";
import { findRepoRoot } from "@ava-cli/utils/findRepoRoot";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("node:child_process", () => {
  return { spawn: vi.fn() };
});

const ROOT_CLI = Acclimate.createCli("ava").addCommand(
  "data-pages",
  DataPagesCli,
);

describe("ava data-pages convert", () => {
  afterEach(() => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
    vi.mocked(spawn).mockReset();
  });

  it("requires --dry-run before starting the script", async () => {
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    await Acclimate.execute(ROOT_CLI, {
      args: ["data-pages", "convert", "--from-file", "export.json"],
    });

    expect(stderr).toHaveBeenCalledWith(
      expect.stringContaining("Only a dry run is available. Add --dry-run."),
    );
    expect(vi.mocked(spawn)).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it("passes absolute paths to the script from the repo root and keeps its exit code", async () => {
    vi.mocked(spawn).mockImplementationOnce(() => {
      const child = new EventEmitter();
      queueMicrotask(() => {
        return child.emit("close", 3);
      });
      return child as ReturnType<typeof spawn>;
    });

    await Acclimate.execute(ROOT_CLI, {
      args: [
        "data-pages",
        "convert",
        "--dry-run",
        "--from-file",
        "export with spaces.json",
        "--out",
        join("private", "output"),
      ],
    });

    expect(vi.mocked(spawn)).toHaveBeenCalledWith(
      "pnpm",
      [
        "vite-script",
        "scripts/dataPages/convertDataPagesDryRun.ts",
        "--from-file",
        resolve("export with spaces.json"),
        "--out",
        resolve("private", "output"),
      ],
      { cwd: findRepoRoot(), stdio: "inherit" },
    );
    expect(process.exitCode).toBe(3);
  });

  it("refuses a mistyped flag before starting the script", () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);

    const outcome = CommandHelp.processArgv({
      argv: ["data-pages", "convert", "--dryrun", "--from-file", "export.json"],
      specs: DATA_PAGES_COMMAND_HELP_SPECS,
      rootCli: ROOT_CLI,
    });

    expect(outcome).toBe("refusedFlag");
    expect(vi.mocked(spawn)).not.toHaveBeenCalled();
  });
});
