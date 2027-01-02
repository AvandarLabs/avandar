// @vitest-environment happy-dom
import { makeArrayWithLength } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import { configureApplyOnServer } from "$/RdbCrudClient/applyOnServer/applyOnServer.ts";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";

type SentChange = {
  table: string;
  key: string;
  kind: string;
  data?: Record<string, unknown>;
  from?: Record<string, unknown>;
  onlyIfUnchanged?: boolean;
};
type SentRequest = {
  contract: number;
  operationId: string;
  workspaceId: string | null;
  changes: SentChange[];
};

const { answer, rpc } = vi.hoisted(() => {
  const answerRequest = vi.fn<(request: unknown) => unknown>();
  return {
    answer: answerRequest,
    rpc: vi.fn((_name: string, args: { p_request: unknown }) => {
      return {
        throwOnError: async () => {
          return { data: await answerRequest(args.p_request) };
        },
      };
    }),
  };
});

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

const WIDGET: Widget = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Old name",
};
const getMessage = vi.fn((reason: string) => {
  return `Sentence for ${reason}`;
});
const checkForUpdate = vi.fn();

function _getSentRequests(): SentRequest[] {
  return answer.mock.calls.map(([request]) => {
    return request as SentRequest;
  });
}

/** Accepts a request, and answers with the rows that it describes. */
function _accept(request: unknown): unknown {
  const { operationId, changes } = request as SentRequest;
  const rows = changes.flatMap(({ kind, key, data, from }) => {
    return kind === "delete" ? [] : [{ ...from, ...data, id: key }];
  });
  const table = changes[0]!.table;
  return {
    operationId,
    status: "accepted",
    rows: rows.length > 0 ? { [table]: rows } : {},
  };
}

function _makeWidgets(count: number): Widget[] {
  return makeArrayWithLength(count).map((index) => {
    return {
      id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      name: `Widget ${index}`,
    };
  });
}

function _renameWidget(): Promise<Widget> {
  return createWidgetRdbClient().update({
    from: WIDGET,
    data: { name: "New name" },
  });
}

describe("applyOnServer", () => {
  beforeEach(() => {
    answer.mockImplementation(_accept);
    configureApplyOnServer({ getMessage, checkForUpdate });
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

        await expect(_renameWidget()).rejects.toMatchObject({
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

        await expect(_renameWidget()).rejects.toMatchObject({ reason });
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

      await expect(_renameWidget()).rejects.toMatchObject({
        message: "This workspace has reached its limit",
        hint: "shareable_dashboard_limit",
      });
      expect(getMessage).not.toHaveBeenCalled();
    });

    it("says that the page is too old for the server", async () => {
      answer.mockReturnValue({ status: "update_required" });

      await expect(_renameWidget()).rejects.toMatchObject({
        reason: "update_required",
        message: "Sentence for update_required",
      });
    });

    it.each([
      { what: "holds no record", reply: { status: "accepted", rows: {} } },
      { what: "cannot be read", reply: "<html></html>" },
    ])("does not report success when the answer $what", async ({ reply }) => {
      answer.mockReturnValue(reply);

      await expect(_renameWidget()).rejects.toMatchObject({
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
      const requests = _getSentRequests();
      expect(
        requests.map(({ changes }) => {
          return changes.length;
        }),
      ).toEqual([1_000, 1]);
      expect(requests[0]?.operationId).not.toBe(requests[1]?.operationId);
    });

    it("deletes the rows in two requests", async () => {
      await createWidgetRdbClient().bulkDelete({ from: _makeWidgets(1_001) });

      expect(
        _getSentRequests().map(({ changes }) => {
          return changes.length;
        }),
      ).toEqual([1_000, 1]);
    });

    it("sends nothing after the first refusal", async () => {
      answer
        .mockImplementationOnce(_accept)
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
});
