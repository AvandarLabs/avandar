import {
  createOwnedWorkspaceFixture,
  createUserFootprintFixture,
} from "@ava-cli/UserCli/UserDeleteCli/__tests__/UserFootprint.fixtures";
import { runUserDelete } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import { describe, expect, it, vi } from "vitest";
import type { RunUserDeleteDependencies } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import type { UserDeletionResult } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";

const BLOCKED_FOOTPRINT = createUserFootprintFixture({
  ownedWorkspaces: [createOwnedWorkspaceFixture({ otherMemberCount: 1 })],
});

function _createDependencies(
  overrides: Partial<RunUserDeleteDependencies> = {},
) {
  const runDeletion = vi.fn(async (): Promise<UserDeletionResult> => {
    return { status: "deleted", completedStepLabels: ["Delete the auth user"] };
  });
  const confirm = vi.fn(async () => {
    return true;
  });
  const printedLines: string[] = [];
  const dependencies: RunUserDeleteDependencies = {
    getUserIdFromTarget: async () => {
      return "user-1";
    },
    readFootprint: async () => {
      return createUserFootprintFixture();
    },
    hasPolarCredentials: () => {
      return true;
    },
    runDeletion,
    isInteractive: () => {
      return true;
    },
    confirm,
    writeLines: (lines) => {
      printedLines.push(...lines);
    },
    envName: "development",
    apiUrl: "http://127.0.0.1:54321",
    ...overrides,
  };
  return { dependencies, runDeletion, confirm, printedLines };
}

const EMAIL_TARGET = { kind: "email", email: "someone@example.com" } as const;

describe("runUserDelete", () => {
  it("exits 1 and deletes nothing when no user has that email", async () => {
    const { dependencies, runDeletion, printedLines } = _createDependencies({
      getUserIdFromTarget: async () => {
        return undefined;
      },
    });

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: true,
      dependencies,
    });

    expect(exitCode).toBe(1);
    expect(runDeletion).not.toHaveBeenCalled();
    expect(printedLines).toContain('No user with email "someone@example.com".');
  });

  it("exits 1 and deletes nothing when something blocks", async () => {
    const { dependencies, runDeletion } = _createDependencies({
      readFootprint: async () => {
        return BLOCKED_FOOTPRINT;
      },
    });

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: true,
      dependencies,
    });

    expect(exitCode).toBe(1);
    expect(runDeletion).not.toHaveBeenCalled();
  });

  it("exits 1 on a dry run when something blocks", async () => {
    const { dependencies } = _createDependencies({
      readFootprint: async () => {
        return BLOCKED_FOOTPRINT;
      },
    });

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: true,
      isYes: false,
      dependencies,
    });

    expect(exitCode).toBe(1);
  });

  it("exits 0 on a dry run without prompting or deleting", async () => {
    const { dependencies, runDeletion, confirm } = _createDependencies();

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: true,
      isYes: false,
      dependencies,
    });

    expect(exitCode).toBe(0);
    expect(confirm).not.toHaveBeenCalled();
    expect(runDeletion).not.toHaveBeenCalled();
  });

  it("exits 1 without deleting when there is no terminal and no --yes", async () => {
    const { dependencies, runDeletion, printedLines } = _createDependencies({
      isInteractive: () => {
        return false;
      },
    });

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: false,
      dependencies,
    });

    expect(exitCode).toBe(1);
    expect(runDeletion).not.toHaveBeenCalled();
    expect(printedLines).toContain("Pass --yes to delete without a prompt.");
  });

  it("exits 0 and deletes nothing when the prompt is declined", async () => {
    const { dependencies, runDeletion, confirm } = _createDependencies();
    confirm.mockResolvedValue(false);

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: false,
      dependencies,
    });

    expect(exitCode).toBe(0);
    expect(runDeletion).not.toHaveBeenCalled();
  });

  it("deletes without prompting when --yes is passed", async () => {
    const { dependencies, runDeletion, confirm } = _createDependencies();

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: true,
      dependencies,
    });

    expect(exitCode).toBe(0);
    expect(confirm).not.toHaveBeenCalled();
    expect(runDeletion).toHaveBeenCalledTimes(1);
  });

  it("exits 1 when a deletion step fails", async () => {
    const { dependencies, runDeletion } = _createDependencies();
    runDeletion.mockResolvedValue({
      status: "failed",
      completedStepLabels: [],
      failedStep: { kind: "deleteAuthUser", label: "Delete the auth user" },
      errorMessage: "boom",
    });

    const exitCode = await runUserDelete({
      target: EMAIL_TARGET,
      isDryRun: false,
      isYes: true,
      dependencies,
    });

    expect(exitCode).toBe(1);
  });
});
