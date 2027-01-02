// @vitest-environment happy-dom
import { prop, propIsInArray, propNotEq } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CsvFileDatasetParsers } from "$/models/datasets/CsvFileDataset/CsvFileDatasetParsers.ts";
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
import {
  ApplyOnServer,
  NUMBER_COLUMNS_BY_TABLE,
} from "$/RdbCrudClient/ApplyOnServer/ApplyOnServer.ts";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import catalogJson from "$/sync/catalog.gen.json";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { Catalog } from "@avandar/sync";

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

function _createCsvClient() {
  return createRdbCrudClient({
    modelName: "CsvFileDataset",
    tableName: "datasets__csv_file",
    dbTablePrimaryKey: "id",
    parsers: CsvFileDatasetParsers,
  });
}

function _makeDatabaseError(code: string): Error {
  return Object.assign(new Error("The transaction was cancelled"), { code });
}

describe("ApplyOnServer", () => {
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

  describe("what a save sends", () => {
    it("sends an insert under a new ID when the record has none", async () => {
      const saved = await createWidgetRdbClient().insert({
        data: { name: "New" } as Widget,
      });

      expect(rpc).toHaveBeenCalledWith("sync_apply", expect.anything());
      expect(getSentRequests()).toEqual([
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
      await expect(renameWidget()).resolves.toEqual({
        ...WIDGET,
        name: "New name",
      });

      expect(getSentRequests()[0]?.changes).toEqual([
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

      expect(getSentRequests()[0]).toMatchObject({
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
      expect(getSentRequests()[0]).toMatchObject({
        workspaceId: WORKSPACE_ID,
      });
      expect(getSentRequests()[0]?.changes).toEqual([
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

    const _settleAndGetSendTimes = async (
      save: Promise<unknown>,
    ): Promise<number[]> => {
      const settled = save.catch(() => {});
      await vi.runAllTimersAsync();
      await settled;
      return sendTimes;
    };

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
        return accept(request);
      });
      const save = renameWidget();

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
      const save = renameWidget();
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
        const save = renameWidget();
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
            return columns.some(propNotEq("writePolicy", "read_only"));
          })
          .map(({ name, columns }) => {
            const numberColumns = columns
              .filter(propIsInArray("type", ["bigint", "numeric"]))
              .map(prop("name"));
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
});
