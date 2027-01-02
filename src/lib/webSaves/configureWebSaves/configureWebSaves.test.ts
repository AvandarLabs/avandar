import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentClient } from "@/clients/comments/CommentClient";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { configureWebSaves } from "@/lib/webSaves/configureWebSaves/configureWebSaves";
import type { Comment } from "$/models/comments/Comment/Comment";

const { answer } = vi.hoisted(() => {
  return { answer: vi.fn<() => unknown>() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          rpc: () => {
            return {
              throwOnError: async () => {
                return { data: answer() };
              },
            };
          },
        };
      },
    },
  };
});

const SEEN_COMMENT = {
  id: "11111111-1111-4111-8111-111111111111",
  workspaceId: "22222222-2222-4222-8222-222222222222",
  bodyText: "Called the clinic",
} as Comment.T;

/** Makes the server refuse an edit, and returns what the person reads. */
async function _getMessageOfRefusal(reason: string): Promise<string> {
  answer.mockReturnValue({ status: "refused", reason });
  const error: unknown = await CommentClient.update({
    from: SEEN_COMMENT,
    data: { bodyText: "Called the school" },
  }).catch((refusal: unknown) => {
    return refusal;
  });
  return error instanceof Error ? error.message : "";
}

describe("configureWebSaves", () => {
  beforeEach(() => {
    vi.spyOn(AppUpdateWait, "checkForUpdate").mockResolvedValue(undefined);
    configureWebSaves();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    answer.mockReset();
  });

  it.each([
    ["unavailable", /no longer available/, /Reload the page/],
    ["deleted", /was deleted/, /Reload the page/],
    ["forbidden", /do not have permission/, /Ask a workspace admin/],
    ["table_not_writable", /cannot be edited here/, /contact support/],
    ["changed", /Someone else changed/, /make your change again/],
    ["conflict", /already exists/, /Reload the page/],
    ["invalid_reference", /was deleted or is no longer/, /Reload the page/],
    ["oversized_input", /too large/, /smaller/],
    ["unknown_field", /out of date/, /reload the page/],
    ["invalid_data", /out of date/, /reload the page/],
    ["unsupported_table", /out of date/, /reload the page/],
    ["id_reused", /may already have saved/, /check before you try again/],
    ["a_reason_of_a_newer_server", /was not saved/, /Reload the page/],
  ])(
    "explains the refusal %s and what to do next",
    async (reason, cause, nextStep) => {
      const message = await _getMessageOfRefusal(reason);

      expect(message).toMatch(cause);
      expect(message).toMatch(nextStep);
      // No reason is shown as a code.
      expect(message).not.toContain("_");
    },
  );

  it("does not say that an unconfirmed change was lost", async () => {
    answer.mockReturnValue({ status: "accepted", rows: {} });

    await expect(
      CommentClient.update({ from: SEEN_COMMENT, data: { bodyText: "x" } }),
    ).rejects.toThrow(/could not confirm .* Reload the page and check/);
  });

  it("looks for a newer version of the app when the page is out of date", async () => {
    await _getMessageOfRefusal("unknown_field");
    expect(AppUpdateWait.checkForUpdate).toHaveBeenCalledTimes(1);

    await _getMessageOfRefusal("forbidden");
    expect(AppUpdateWait.checkForUpdate).toHaveBeenCalledTimes(1);
  });
});
