// @vitest-environment happy-dom
import { makeArrayWithLength } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CsvFileDatasetParsers } from "$/models/datasets/CsvFileDataset/CsvFileDatasetParsers.ts";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import {
  configureApplyOnServer,
  NUMBER_COLUMNS_BY_TABLE,
} from "$/RdbCrudClient/applyOnServer/applyOnServer.ts";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import catalogJson from "$/sync/catalog.gen.json";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { Catalog } from "@avandar/sync";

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
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const CSV_ROW = {
  id: "33333333-3333-4333-8333-333333333333",
  dataset_id: "44444444-4444-4444-8444-444444444444",
  workspace_id: WORKSPACE_ID,
  created_at: "2026-12-01T08:00:00+00:00",
  updated_at: "2026-12-02T08:00:00+00:00",
  is_in_cloud_storage: false,
  size_in_bytes: 2048,
  rows_to_skip: 1,
  quote_char: null,
  escape_char: null,
  delimiter: ",",
  newline_delimiter: "\n",
  comment_char: null,
  has_header: true,
  date_format: null,
  timestamp_format: null,
};

const getMessage = vi.fn((reason: string) => {
  return `Sentence for ${reason}`;
});
const checkForUpdate = vi.fn();

function _createCsvClient() {
  return createRdbCrudClient({
    modelName: "CsvFileDataset",
    tableName: "datasets__csv_file",
    dbTablePrimaryKey: "id",
    parsers: CsvFileDatasetParsers,
  });
}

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

function _makeDatabaseError(code: string): Error {
  return Object.assign(new Error("The transaction was cancelled"), { code });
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

  describe("what a save sends", () => {
    it("sends an insert under a new ID when the record has none", async () => {
      const saved = await createWidgetRdbClient().insert({
        data: { name: "New" } as Widget,
      });

      expect(rpc).toHaveBeenCalledWith("sync_apply", expect.anything());
      expect(_getSentRequests()).toEqual([
        {
          contract: 1,
          operationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
          workspaceId: null,
          changes: [
            {
              table: "widgets",
              key: saved.id,
              kind: "insert",
              data: { id: saved.id, name: "New" },
            },
          ],
        },
      ]);
    });

    it("names the seen values of the columns that an update changes", async () => {
      await expect(_renameWidget()).resolves.toEqual({
        ...WIDGET,
        name: "New name",
      });

      expect(_getSentRequests()[0]?.changes).toEqual([
        {
          table: "widgets",
          key: WIDGET.id,
          kind: "update",
          data: { name: "New name" },
          from: { name: "Old name" },
        },
      ]);
    });

    it("names every seen value when an update must find the record unchanged", async () => {
      const client = _createCsvClient();
      const from = CsvFileDatasetParsers.fromDBReadToModelRead(CSV_ROW);
      await client.update({
        from,
        data: { isInCloudStorage: true },
        onlyIfUnchanged: true,
      });

      expect(_getSentRequests()[0]).toMatchObject({
        workspaceId: WORKSPACE_ID,
        changes: [
          {
            data: { is_in_cloud_storage: true },
            from: CSV_ROW,
            onlyIfUnchanged: true,
          },
        ],
      });
    });

    it("leaves the change time out of a delete", async () => {
      await _createCsvClient().delete({
        from: CsvFileDatasetParsers.fromDBReadToModelRead(CSV_ROW),
      });

      const { updated_at: _changeTime, ...seenValues } = CSV_ROW;
      expect(_getSentRequests()[0]).toMatchObject({
        workspaceId: WORKSPACE_ID,
      });
      expect(_getSentRequests()[0]?.changes).toEqual([
        {
          table: "datasets__csv_file",
          key: CSV_ROW.id,
          kind: "delete",
          from: seenValues,
        },
      ]);
    });

    it("sends nothing for an update without a value", async () => {
      await expect(
        createWidgetRdbClient().update({
          from: WIDGET,
          data: {} as { name: string },
        }),
      ).rejects.toMatchObject({ code: "invalid_input" });
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  describe("when another save was faster", () => {
    /** When each request was sent, in ms since the first one. */
    let sendTimes: number[] = [];

    async function _settleAndGetSendTimes(
      save: Promise<unknown>,
    ): Promise<number[]> {
      const settled = save.catch(() => {});
      await vi.runAllTimersAsync();
      await settled;
      return sendTimes;
    }

    beforeEach(() => {
      sendTimes = [];
      vi.useFakeTimers({ now: 0 });
      vi.spyOn(Math, "random").mockReturnValue(0.5);
    });

    it("repeats the same request until the server accepts it", async () => {
      const requestTexts: string[] = [];
      answer.mockImplementation((request) => {
        sendTimes.push(Date.now());
        requestTexts.push(JSON.stringify(request));
        if (requestTexts.length < 3) {
          throw _makeDatabaseError("40001");
        }
        return _accept(request);
      });
      const save = _renameWidget();

      expect(await _settleAndGetSendTimes(save)).toEqual([0, 50, 150]);
      await expect(save).resolves.toMatchObject({ name: "New name" });
      expect(new Set(requestTexts).size).toBe(1);
    });

    it("throws the server's error after five attempts", async () => {
      const error = _makeDatabaseError("40001");
      answer.mockImplementation(() => {
        sendTimes.push(Date.now());
        throw error;
      });
      const save = _renameWidget();
      const rejection = expect(save).rejects.toBe(error);

      expect(await _settleAndGetSendTimes(save)).toEqual([
        0, 50, 150, 350, 750,
      ]);
      await rejection;
    });

    it.each(["40P01", "42501", "57014"])(
      "does not repeat a request that failed with %s",
      async (code) => {
        const error = _makeDatabaseError(code);
        answer.mockImplementation(() => {
          sendTimes.push(Date.now());
          throw error;
        });
        const save = _renameWidget();
        const rejection = expect(save).rejects.toBe(error);

        expect(await _settleAndGetSendTimes(save)).toEqual([0]);
        await rejection;
      },
    );
  });

  describe("numbers that the server sends as text", () => {
    it("knows every such column of the tables that a page can change", () => {
      const textColumnsByTable = Object.fromEntries(
        (catalogJson as Catalog).tables
          .filter(({ columns }) => {
            return columns.some(({ writePolicy }) => {
              return writePolicy !== "read_only";
            });
          })
          .map(({ name, columns }) => {
            const numberColumns = columns
              .filter(({ type }) => {
                return type === "bigint" || type === "numeric";
              })
              .map((column) => {
                return column.name;
              });
            return [name, numberColumns] as const;
          })
          .filter(([, numberColumns]) => {
            return numberColumns.length > 0;
          }),
      );

      expect(NUMBER_COLUMNS_BY_TABLE).toEqual(textColumnsByTable);
    });

    it("gives the record a number", async () => {
      answer.mockReturnValue({
        status: "accepted",
        rows: {
          datasets__csv_file: [{ ...CSV_ROW, size_in_bytes: "2048" }],
        },
      });

      await expect(
        _createCsvClient().update({
          from: CsvFileDatasetParsers.fromDBReadToModelRead(CSV_ROW),
          data: { isInCloudStorage: false },
        }),
      ).resolves.toMatchObject({ sizeInBytes: 2048 });
    });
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
