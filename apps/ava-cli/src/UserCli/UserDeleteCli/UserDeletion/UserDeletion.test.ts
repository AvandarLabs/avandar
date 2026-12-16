import { createUserFootprintFixture } from "@ava-cli/UserCli/UserDeleteCli/__tests__/UserFootprint.fixtures";
import { UserDeletion } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";
import { describe, expect, it } from "vitest";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { UserDeletionStep } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";

/**
 * A row delete whose filters are added to its description, which it records
 * in `calls` when it runs.
 */
function _createRecordingDelete(
  options: Readonly<{ description: string; calls: string[] }>,
) {
  const { description, calls } = options;
  return {
    eq: (column: string, value: string) => {
      return _createRecordingDelete({
        description: `${description} ${column}=${value}`,
        calls,
      });
    },
    throwOnError: async () => {
      calls.push(description);
      return { error: null };
    },
  };
}

/** A client that records each row delete and auth user delete it runs. */
function _createRecordingClient(calls: string[]): AvaSupabaseDBClient {
  // A fake of only the calls the account steps make. SupabaseClient is far
  // too large to implement in a test, so this one cast is unavoidable.
  return {
    from: (table: string) => {
      return {
        delete: () => {
          return _createRecordingDelete({
            description: `delete ${table}`,
            calls,
          });
        },
      };
    },
    auth: {
      admin: {
        deleteUser: async (userId: string) => {
          calls.push(`delete auth user ${userId}`);
          return { error: null };
        },
      },
    },
  } as unknown as AvaSupabaseDBClient;
}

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

describe("UserDeletion.makeStepsFromPlan", () => {
  it("deletes the user's analytics events by user id before the auth user", async () => {
    const calls: string[] = [];
    const footprint = createUserFootprintFixture();

    await UserDeletion.runSteps(
      UserDeletion.makeStepsFromPlan({
        supabaseAdminClient: _createRecordingClient(calls),
        plan: { footprint, blockers: [] },
        revokePolarSubscription: async () => {},
      }),
    );

    const analyticsDelete = `delete usage_analytics_events user_id=${footprint.user.id}`;
    expect(calls).toContain(analyticsDelete);
    expect(calls.indexOf(analyticsDelete)).toBeLessThan(
      calls.indexOf(`delete auth user ${footprint.user.id}`),
    );
  });
});
