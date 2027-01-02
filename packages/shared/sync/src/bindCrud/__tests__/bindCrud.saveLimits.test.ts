/**
 * Verifies how `bindCrud` cuts a save with more changes than the server
 * accepts, and the typed outcomes of a save that fails (`local_commit_failed`,
 * `unconfirmed_send`) through restart.
 */
import { readFileSync } from "node:fs";
import { makeArrayWithLength, prop } from "@avandar/utils";
import {
  BindCrudTestHarness,
  type FakeHostHarness,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import {
  BindCrudWireFixture,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
  type NoteCrudTypes,
  type NoteDbRead,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import {
  isSyncBindError,
  MAX_CHANGES_PER_OPERATION,
  SyncBindError,
  type Operation,
  type SyncCrudFunctions,
} from "@sync/src/bindCrud/bindCrud.ts";
import { describe, expect, it } from "vitest";

describe("bindCrud", () => {
  it("saves nothing when the local commit fails, also after a restart", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const doc =
      BindCrudWireFixture.loadWireValuesFixture().values.structuredDocument;
    const client = BindCrudWireFixture.createNoteClient(harness.host);

    harness.setFailNextCommit(true);
    let caughtError: unknown;
    try {
      await client.insert({
        data: {
          workspaceId: TEST_WORKSPACE_ID,
          parentId: TEST_INDIVIDUAL_ID,
          body: doc,
          bodyText: "must not save",
          bodySchemaVersion: 1,
        },
      });
    } catch (error) {
      caughtError = error;
    }

    expect(isSyncBindError(caughtError)).toBe(true);
    expect(caughtError).toBeInstanceOf(SyncBindError);
    if (isSyncBindError(caughtError)) {
      expect(caughtError.code).toBe("local_commit_failed");
      expect(caughtError.operationId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(caughtError.table).toBe("notes");
    }

    const afterFailedRestart = harness.restart();
    expect(afterFailedRestart.getPendingOutcomes()).toEqual([]);
    expect(
      await BindCrudWireFixture.createNoteClient(
        afterFailedRestart.host,
      ).getCount({}),
    ).toBe(0);

  });

  it("keeps an unconfirmed send through restart and replays its bytes", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const doc =
      BindCrudWireFixture.loadWireValuesFixture().values.structuredDocument;
    const client = BindCrudWireFixture.createNoteClient(harness.host);
    const saved = await client.insert({
      data: {
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        body: doc,
        bodyText: "waiting on server reply",
        bodySchemaVersion: 1,
      },
    });
    const firstDispatchBytes = harness.markDispatchUnconfirmed();
    const firstOp = JSON.parse(firstDispatchBytes) as Operation;

    const restarted = harness.restart();
    expect(restarted.getPendingOutcomes()).toEqual([
      {
        operationId: firstOp.operationId,
        state: "sending",
        outcome: "unconfirmed_send",
      },
    ]);

    const restartedRow = await BindCrudWireFixture.createNoteClient(
      restarted.host,
    ).getById({
      id: saved.id,
    });
    expect(restartedRow?.bodyText).toBe("waiting on server reply");

    const retryBytes = restarted.replayNextPendingBytes();
    expect(retryBytes).toBe(firstDispatchBytes);
    expect((JSON.parse(retryBytes) as Operation).operationId).toBe(
      firstOp.operationId,
    );
  });

  describe("when a save has more changes than the server accepts", () => {
    /** Returns notes that only their text tells apart. */
    const _makeNoteRows = (count: number): NoteDbRead[] => {
      return makeArrayWithLength(count).map((index) => {
        return BindCrudWireFixture.makeNoteRow({
          id: crypto.randomUUID(),
          body_text: `note ${index}`,
        });
      });
    };

    /** Binds a host and returns the operations that it gets. */
    const _bindRecordingHost = (): {
      crud: SyncCrudFunctions<NoteCrudTypes>;
      harness: FakeHostHarness;
      getOperations: () => Operation[];
    } => {
      const harness = BindCrudTestHarness.createInMemorySyncHost();
      return {
        crud: BindCrudWireFixture.bindNoteCrud(harness.host),
        harness,
        getOperations: () => {
          return harness.requests.filter(BindCrudTestHarness.isSyncOperation);
        },
      };
    };

    /** Counts the changes of each operation, in the order they were sent. */
    const _getChangeCounts = (operations: readonly Operation[]): number[] => {
      return operations.map((operation) => {
        return operation.changes.length;
      });
    };

    it("uses the change limit of the server contract", () => {
      const contract = JSON.parse(
        readFileSync(
          new URL("../../../sql/contract.json", import.meta.url),
          "utf8",
        ),
      ) as { maxChanges: number };

      expect(MAX_CHANGES_PER_OPERATION).toBe(contract.maxChanges);
    });

    it("inserts 1,001 rows as two operations and returns them in order", async () => {
      const { crud, getOperations } = _bindRecordingHost();
      const data = _makeNoteRows(1001);

      const rows = await crud.bulkInsert({ data });

      const operations = getOperations();
      expect(_getChangeCounts(operations)).toEqual([1000, 1]);
      expect(new Set(operations.map(prop("operationId"))).size).toBe(2);
      expect(operations.flatMap(prop("changes")).map(prop("key"))).toEqual(
        data.map(prop("id")),
      );
      expect(operations.map(prop("workspaceId"))).toEqual([
        TEST_WORKSPACE_ID,
        TEST_WORKSPACE_ID,
      ]);
      expect(rows.map(prop("body_text"))).toEqual(data.map(prop("body_text")));
    });

    it("inserts 1,000 rows as one operation", async () => {
      const { crud, getOperations } = _bindRecordingHost();

      await crud.bulkInsert({ data: _makeNoteRows(1000) });

      expect(_getChangeCounts(getOperations())).toEqual([1000]);
    });

    it("deletes 1,001 records as two operations in order", async () => {
      const { crud, getOperations } = _bindRecordingHost();
      const data = _makeNoteRows(1001);
      await crud.bulkInsert({ data });

      await crud.bulkDelete({ from: data });

      const deletes = getOperations().slice(2);
      expect(_getChangeCounts(deletes)).toEqual([1000, 1]);
      expect(new Set(deletes.map(prop("operationId"))).size).toBe(2);
      expect(deletes.flatMap(prop("changes")).map(prop("key"))).toEqual(
        data.map(prop("id")),
      );
    });

    it.each([
      { name: "insert", method: "bulkInsert" },
      { name: "delete", method: "bulkDelete" },
    ] as const)(
      "sends nothing when the last of 1,001 rows to $name is invalid",
      async ({ method }) => {
        const { crud, getOperations } = _bindRecordingHost();
        const data = [
          ..._makeNoteRows(1000),
          BindCrudWireFixture.makeNoteRow({ id: "not-a-uuid" }),
        ];

        await expect(
          method === "bulkInsert"
            ? crud.bulkInsert({ data })
            : crud.bulkDelete({ from: data }),
        ).rejects.toMatchObject({ code: "invalid_input" });

        expect(getOperations()).toEqual([]);
      },
    );

    it("keeps the first part when the second cannot be saved", async () => {
      const { crud, harness, getOperations } = _bindRecordingHost();
      const failing = BindCrudWireFixture.bindNoteCrud({
        ...harness.host,
        request: (request) => {
          harness.setFailNextCommit(getOperations().length === 1);
          return harness.host.request(request);
        },
      });

      await expect(
        failing.bulkInsert({ data: _makeNoteRows(1001) }),
      ).rejects.toMatchObject({ code: "local_commit_failed" });

      expect(await crud.getCount({})).toBe(1000);
    });
  });
});
