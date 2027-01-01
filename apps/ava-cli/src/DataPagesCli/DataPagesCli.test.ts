/** Environment selection for explicitly invoked data pages commands. */
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadEnv, spawnScript } = vi.hoisted(() => {
  return {
    loadEnv: vi.fn(),
    spawnScript: vi.fn(),
  };
});

vi.mock("@ava-cli/AvaEnv/AvaEnv", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@ava-cli/AvaEnv/AvaEnv")>();
  return {
    ...original,
    AvaEnv: { ...original.AvaEnv, load: loadEnv },
  };
});

vi.mock("@ava-cli/utils/assertCliIsUpToDate/assertCliIsUpToDate", () => {
  return {
    assertCliIsUpToDate: () => {
      return true;
    },
  };
});

vi.mock("node:child_process", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("node:child_process")>()),
    spawn: spawnScript,
  };
});

describe("data pages CLI startup", () => {
  const originalArgv = process.argv;

  beforeEach(() => {
    vi.resetModules();
    loadEnv.mockReset();
    spawnScript.mockReset();
    loadEnv.mockImplementation(() => {
      throw new Error("Failed to load the requested environment file.");
    });
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("CLI exited");
    });
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it.each(
    [
      ["data-pages", "convert"],
      ["--env", "demo", "data-pages", "convert"],
      ["data-pages", "--env", "demo", "convert"],
    ].map((command) => {
      return { command };
    }),
  )(
    "starts $command without an env file",
    async ({ command }) => {
      process.argv = [
        "node",
        "ava",
        ...command,
        "--dry-run",
        "--from-file",
        "export.json",
      ];
      spawnScript.mockImplementationOnce(() => {
        const child = new EventEmitter();
        queueMicrotask(() => {
          return child.emit("close", 0);
        });
        return child;
      });

      await import("@ava-cli/main");
      await vi.waitFor(() => {
        return expect(spawnScript).toHaveBeenCalledOnce();
      });

      expect(loadEnv).not.toHaveBeenCalled();
    },
    30_000,
  );

  it.each([
    {
      command: ["data-pages", "copy-files", "--dry-run"],
      envName: "development",
    },
    {
      command: ["--env", "convert", "data-pages", "copy-files", "--dry-run"],
      envName: "convert",
    },
  ])("loads $envName for $command", async ({ command, envName }) => {
    process.argv = ["node", "ava", ...command];

    await expect(import("@ava-cli/main")).rejects.toThrow("CLI exited");

    expect(loadEnv).toHaveBeenCalledWith({ envName });
    expect(spawnScript).not.toHaveBeenCalled();
  });
});
