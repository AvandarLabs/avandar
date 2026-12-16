import { UserDeletion } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";
import { describe, expect, it } from "vitest";
import type { UserDeletionStep } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";

function _createStep(
  options: Readonly<{ label: string; ranLabels: string[]; error?: Error }>,
): UserDeletionStep {
  return {
    kind: "deleteShareGrants",
    label: options.label,
    run: async () => {
      if (options.error !== undefined) {
        throw options.error;
      }
      options.ranLabels.push(options.label);
    },
  };
}

describe("UserDeletion.runSteps", () => {
  it("runs every step in order and reports the user deleted", async () => {
    const ranLabels: string[] = [];

    const result = await UserDeletion.runSteps([
      _createStep({ label: "first", ranLabels }),
      _createStep({ label: "second", ranLabels }),
    ]);

    expect(ranLabels).toEqual(["first", "second"]);
    expect(result).toEqual({
      status: "deleted",
      completedStepLabels: ["first", "second"],
    });
  });

  it("stops at the first failed step and reports the steps that finished", async () => {
    const ranLabels: string[] = [];

    const result = await UserDeletion.runSteps([
      _createStep({ label: "first", ranLabels }),
      _createStep({ label: "second", ranLabels, error: new Error("boom") }),
      _createStep({ label: "third", ranLabels }),
    ]);

    expect(ranLabels).toEqual(["first"]);
    expect(result).toEqual({
      status: "failed",
      completedStepLabels: ["first"],
      failedStep: { kind: "deleteShareGrants", label: "second" },
      errorMessage: "boom",
    });
  });

  it("reads the message off a thrown object that is not an Error", async () => {
    const result = await UserDeletion.runSteps([
      {
        kind: "deleteAuthUser",
        label: "auth",
        run: () => {
          return Promise.reject({ message: "Database error deleting user" });
        },
      },
    ]);

    expect(result).toMatchObject({
      errorMessage: "Database error deleting user",
    });
  });
});
