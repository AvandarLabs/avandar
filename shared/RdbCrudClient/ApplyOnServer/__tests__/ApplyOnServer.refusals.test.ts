// @vitest-environment happy-dom
import { makeArrayWithLength } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import {
  accept,
  answer,
  checkForUpdate,
  getMessage,
  getSentRequests,
  renameWidget,
  rpc,
  WIDGET,
} from "$/RdbCrudClient/ApplyOnServer/__tests__/ApplyOnServer.fixtures.ts";
import { ApplyOnServer } from "$/RdbCrudClient/ApplyOnServer/ApplyOnServer.ts";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          rpc,
          from: () => {
            throw new Error("This save went to REST");
          },
        };
      },
    },
  };
});

/** Counts the changes of each request. */
function _getChangeCounts(
  requests: ReturnType<typeof getSentRequests>,
): number[] {
  return requests.map(({ changes }) => {
    return changes.length;
  });
}

function _makeWidgets(count: number): Widget[] {
  return makeArrayWithLength(count).map((index) => {
    return {
      id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      name: `Widget ${index}`,
    };
  });
}

describe("ApplyOnServer refusals", () => {
  beforeEach(() => {
    answer.mockImplementation(accept);
    ApplyOnServer.configure({ getMessage, checkForUpdate });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    answer.mockReset();
    rpc.mockClear();
    getMessage.mockClear();
    checkForUpdate.mockClear();
  });

  describe("when the server refuses a save", () => {
    it.each(["unsupported_table", "unknown_field", "invalid_data"])(
      "looks for a newer version of the app once after %s",
      async (reason) => {
        answer.mockReturnValue({ status: "refused", reason });

        await expect(renameWidget()).rejects.toMatchObject({
          name: "SyncApplyError",
          reason,
          code: "operation_refused",
          message: `Sentence for ${reason}`,
        });
        expect(checkForUpdate).toHaveBeenCalledTimes(1);
      },
    );

    it.each(["unavailable", "forbidden", "constraint_violation"])(
      "looks for no newer version after %s",
      async (reason) => {
        answer.mockReturnValue({ status: "refused", reason });

        await expect(renameWidget()).rejects.toMatchObject({ reason });
        expect(checkForUpdate).not.toHaveBeenCalled();
      },
    );

    it.each([
      {
        what: "one record",
        remove: () => {
          return createWidgetRdbClient().delete({ from: WIDGET });
        },
      },
      {
        what: "several records",
        remove: () => {
          return createWidgetRdbClient().bulkDelete({ from: _makeWidgets(2) });
        },
      },
    ])(
      "does not report a refused delete of $what as done",
      async (testCase) => {
        answer.mockReturnValue({ status: "refused", reason: "unavailable" });

        await expect(testCase.remove()).rejects.toMatchObject({
          name: "SyncApplyError",
          reason: "unavailable",
          code: "operation_refused",
          message: "Sentence for unavailable",
        });
      },
    );

    it("keeps the message and the hint of a database rule", async () => {
      answer.mockReturnValue({
        status: "refused",
        reason: "constraint_violation",
        message: "This workspace has reached its limit",
        hint: "shareable_dashboard_limit",
      });

      await expect(renameWidget()).rejects.toMatchObject({
        message: "This workspace has reached its limit",
        hint: "shareable_dashboard_limit",
      });
      expect(getMessage).not.toHaveBeenCalled();
    });

    it("says that the page is too old for the server", async () => {
      answer.mockReturnValue({ status: "update_required" });

      await expect(renameWidget()).rejects.toMatchObject({
        reason: "update_required",
        message: "Sentence for update_required",
      });
    });

    it.each([
      { what: "holds no record", reply: { status: "accepted", rows: {} } },
      { what: "cannot be read", reply: "<html></html>" },
    ])("does not report success when the answer $what", async ({ reply }) => {
      answer.mockReturnValue(reply);

      await expect(renameWidget()).rejects.toMatchObject({
        reason: "unconfirmed",
        code: "host_protocol_error",
        message: "Sentence for unconfirmed",
      });
    });
  });

  describe("when a save has more changes than the server accepts", () => {
    it("inserts the rows in two requests and returns them in order", async () => {
      const widgets = _makeWidgets(1_001);

      await expect(
        createWidgetRdbClient().bulkInsert({ data: widgets }),
      ).resolves.toEqual(widgets);
      const requests = getSentRequests();
      expect(_getChangeCounts(requests)).toEqual([1_000, 1]);
      expect(requests[0]?.operationId).not.toBe(requests[1]?.operationId);
    });

    it("deletes the rows in two requests", async () => {
      await createWidgetRdbClient().bulkDelete({ from: _makeWidgets(1_001) });

      expect(_getChangeCounts(getSentRequests())).toEqual([1_000, 1]);
    });

    it("sends nothing after the first refusal", async () => {
      answer
        .mockImplementationOnce(accept)
        .mockReturnValueOnce({ status: "refused", reason: "forbidden" });

      await expect(
        createWidgetRdbClient().bulkInsert({ data: _makeWidgets(2_001) }),
      ).rejects.toMatchObject({ reason: "forbidden" });
      expect(answer).toHaveBeenCalledTimes(2);
    });

    it("sends nothing for an empty list", async () => {
      const client = createWidgetRdbClient();

      await expect(client.bulkInsert({ data: [] })).resolves.toEqual([]);
      await client.bulkDelete({ from: [] });
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  it("names the reason when the page gave no sentences", async () => {
    vi.resetModules();
    const { createWidgetRdbClient: createUnconfiguredClient } =
      await import("$/RdbCrudClient/__tests__/createWidgetRdbClient.ts");
    answer.mockReturnValue({ status: "refused", reason: "forbidden" });

    await expect(
      createUnconfiguredClient().update({
        from: WIDGET,
        data: { name: "New name" },
      }),
    ).rejects.toMatchObject({
      message: "sync_apply did not save the change: forbidden",
    });
  });
});
