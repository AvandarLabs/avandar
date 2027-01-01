/**
 * Verifies `bindCrud` CRUD operations with structural parsers and typed
 * failure outcomes (`local_commit_failed` vs `unconfirmed_send` through
 * restart) without importing application modules.
 */
import { beginIntention, matchLiteral, noop } from "@avandar/utils";
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import {
  BindCrudWireFixture,
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import {
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  SyncBindError,
  type Operation,
} from "@sync/src/bindCrud/bindCrud.ts";
import { BindCrudHelpers } from "@sync/src/bindCrud/BindCrudHelpers.ts";
import { describe, expect, it } from "vitest";

describe("bindCrud", () => {
  const pendingOutcome = {
    operationId: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
    state: "sending",
    outcome: "unconfirmed_send",
  };

  it("validates typed pending outcomes from a host /status payload", () => {
    expect(
      getSyncPendingOutcomesFromStatusPayload({
        connected: false,
        pendingOutcomes: [pendingOutcome],
      }),
    ).toEqual([
      {
        ...pendingOutcome,
        operationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
    ]);
  });

  it.each([
    { name: "a missing array", payload: {} },
    { name: "a sparse array", payload: { pendingOutcomes: Array<unknown>(1) } },
    {
      name: "an invalid operation ID",
      payload: {
        pendingOutcomes: [{ ...pendingOutcome, operationId: "not-a-uuid" }],
      },
    },
    {
      name: "an unknown state",
      payload: { pendingOutcomes: [{ ...pendingOutcome, state: "unknown" }] },
    },
    {
      name: "an outcome that mismatches the state",
      payload: {
        pendingOutcomes: [{ ...pendingOutcome, outcome: "queued_local" }],
      },
    },
  ])("rejects $name in the host /status payload", ({ payload }) => {
    const read = () => {
      return getSyncPendingOutcomesFromStatusPayload(payload);
    };
    expect(read).toThrow(SyncBindError);
    expect(read).toThrow(
      expect.objectContaining({ code: "host_protocol_error" }),
    );
  });

  describe.each([
    { name: "a Date row", rows: [new Date()] },
    { name: "a Map row", rows: [new Map()] },
    { name: "a Set row", rows: [new Set()] },
    { name: "a RegExp row", rows: [/re/] },
    { name: "a Uint8Array row", rows: [new Uint8Array(1)] },
    {
      name: "a null-prototype array row",
      rows: [Object.setPrototypeOf([], null)],
    },
    { name: "a sparse row array", rows: Array<unknown>(1) },
    {
      name: "a sparse array with an inherited prototype row",
      rows: Object.setPrototypeOf(
        Array<unknown>(1),
        Object.setPrototypeOf(
          { 0: { id: TEST_INDIVIDUAL_ID, body_text: "inherited" } },
          Array.prototype,
        ),
      ),
    },
  ])("when the host returns $name", ({ rows }) => {
    it.each(["getPage", "getById", "getCount", "insert", "update"] as const)(
      "%s rejects with a host protocol error",
      async (method) => {
        const { host } = BindCrudTestHarness.createInMemorySyncHost();
        const crud = BindCrudWireFixture.bindNoteCrud({
          ...host,
          request: async (request) => {
            return BindCrudTestHarness.isSyncOperation(request)
              ? { rows }
              : rows;
          },
        });
        const id = TEST_INDIVIDUAL_ID;
        const request = matchLiteral(method, {
          getPage: () => {
            return crud.getPage({ pageSize: 10, pageNum: 0 });
          },
          getById: () => {
            return crud.getById({ id });
          },
          getCount: () => {
            return crud.getCount({});
          },
          insert: () => {
            return crud.insert({
              data: {
                workspace_id: TEST_WORKSPACE_ID,
                parent_id: id,
                author_id: TEST_AUTHOR_ID,
                body: null,
                body_text: "ok",
                body_schema_version: 1,
                deleted_at: null,
              },
            });
          },
          update: () => {
            return crud.update({ id, data: { body_text: "ok" } });
          },
        });

        // Vitest cannot format an array with a null prototype.
        const result = request.then(noop);
        await expect(result).rejects.toBeInstanceOf(SyncBindError);
        await expect(result).rejects.toMatchObject({
          code: "host_protocol_error",
        });
      },
    );
  });

  it.each([
    { name: "a Date", row: new Date() },
    { name: "a Map", row: new Map() },
    { name: "a null-prototype array", row: Object.setPrototypeOf([], null) },
  ])("rejects $name as input with an invalid input error", ({ row }) => {
    const clean = () => {
      return BindCrudHelpers.makeCleanSyncRowFromInput({ row, table: "notes" });
    };

    expect(clean).toThrow(SyncBindError);
    expect(clean).toThrow(expect.objectContaining({ code: "invalid_input" }));
  });

  it("accepts a genuine null-prototype record from the host and in input", async () => {
    const nullProtoRow = {
      id: TEST_INDIVIDUAL_ID,
      workspace_id: TEST_WORKSPACE_ID,
      parent_id: TEST_INDIVIDUAL_ID,
      author_id: TEST_AUTHOR_ID,
      body: null,
      body_text: "ok",
      body_schema_version: 1,
      deleted_at: null,
    };
    Object.setPrototypeOf(nullProtoRow, null);
    const rows = [nullProtoRow];
    expect(
      BindCrudHelpers.validateSyncRows({
        rows,
        table: "notes",
        expectedCount: 1,
      }),
    ).toEqual(rows);
    expect(
      BindCrudHelpers.makeCleanSyncRowFromInput({
        row: nullProtoRow,
        table: "notes",
      }),
    ).toEqual({ ...nullProtoRow });

    const { host } = BindCrudTestHarness.createInMemorySyncHost();
    const crud = BindCrudWireFixture.bindNoteCrud({
      ...host,
      request: async (request) => {
        return BindCrudTestHarness.isSyncOperation(request) ? { rows } : rows;
      },
    });

    const id = TEST_INDIVIDUAL_ID;
    expect(await crud.getPage({ pageSize: 10, pageNum: 0 })).toEqual(rows);
    expect(await crud.getById({ id })).toBe(nullProtoRow);
    expect(await crud.getCount({})).toBe(1);
    expect(await crud.insert({ data: nullProtoRow })).toBe(nullProtoRow);
    expect(await crud.update({ id, data: nullProtoRow })).toBe(nullProtoRow);
  });

  it("keeps __proto__ as an own enumerable input field", () => {
    const row: unknown = JSON.parse(
      '{"__proto__":{"polluted":true},"body_text":"ok"}',
    );

    const clean = BindCrudHelpers.makeCleanSyncRowFromInput({
      row,
      table: "notes",
    });

    expect(Object.getPrototypeOf(clean)).toBe(Object.prototype);
    expect(Object.hasOwn(clean, "__proto__")).toBe(true);
    expect(Object.getOwnPropertyDescriptor(clean, "__proto__")?.value).toEqual({
      polluted: true,
    });
    expect(Object.keys(clean)).toEqual(["__proto__", "body_text"]);
  });

  it("sends __proto__ as an own field in an update change", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const requests: Operation[] = [];
    const crud = BindCrudWireFixture.bindNoteCrud({
      ...harness.host,
      request: async (request) => {
        if (BindCrudTestHarness.isSyncOperation(request)) {
          requests.push(request);
        }
        return { rows: [{ id: TEST_INDIVIDUAL_ID, body_text: "ok" }] };
      },
    });
    const data = {
      ["__proto__"]: { polluted: true },
      body_text: "ok",
    };

    await crud.update({ id: TEST_INDIVIDUAL_ID, data });

    const changeData = requests[0]?.changes[0]?.data ?? {};
    expect(Object.hasOwn(changeData, "__proto__")).toBe(true);
    expect(
      Object.getOwnPropertyDescriptor(changeData, "__proto__")?.value,
    ).toEqual({ polluted: true });
  });

  it("routes CRUD insert, update, getById, getPage, and getCount through SyncHost", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const client = BindCrudWireFixture.createNoteClient(harness.host);
    const doc =
      BindCrudWireFixture.loadWireValuesFixture().values.structuredDocument;

    const inserted = await client.insert({
      data: {
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        body: doc,
        bodyText: "initial text",
        bodySchemaVersion: 1,
      },
    });

    expect(inserted.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(inserted.body).toEqual(doc);
    expect(inserted.bodyText).toBe("initial text");

    const updated = await client.update({
      id: inserted.id,
      data: { bodyText: "edited text" },
    });
    expect(updated.bodyText).toBe("edited text");
    expect(updated.body).toEqual(doc);

    const fetched = await client.getById({ id: inserted.id });
    expect(fetched?.bodyText).toBe("edited text");
    expect(await client.getById({ id: undefined })).toBeUndefined();

    const count = await client.getCount({
      where: {
        parent_id: { eq: TEST_INDIVIDUAL_ID },
        deleted_at: { is: null },
      },
    });
    expect(count).toBe(1);

    const page = await client.getPage({
      where: { id: { in: [inserted.id] } },
      orderBy: [{ column: "created_at", direction: "asc" }],
      pageSize: 10,
      pageNum: 0,
    });
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]?.id).toBe(inserted.id);

    const bulkRows = await client.bulkInsert({
      data: [
        {
          workspaceId: TEST_WORKSPACE_ID,
          parentId: TEST_INDIVIDUAL_ID,
          body: doc,
          bodyText: "bulk one",
          bodySchemaVersion: 1,
        },
        {
          workspaceId: TEST_WORKSPACE_ID,
          parentId: TEST_INDIVIDUAL_ID,
          body: doc,
          bodyText: "bulk two",
          bodySchemaVersion: 1,
        },
      ],
    });
    expect(bulkRows).toHaveLength(2);
    expect(await client.bulkInsert({ data: [] })).toEqual([]);
  });

  it("sends an insert with an intention as the same request every time", async () => {
    const { host, requests } = BindCrudTestHarness.createInMemorySyncHost();
    const client = BindCrudWireFixture.createNoteClient(host);
    const params = {
      data: {
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        bodyText: "once",
        bodySchemaVersion: 1,
      },
      intention: beginIntention(),
    };
    const { operationId, recordId } = params.intention;

    expect((await client.insert(params)).id).toBe(recordId);
    await client.insert(params);

    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      operationId,
      changes: [{ kind: "insert", key: recordId, data: { id: recordId } }],
    });
    expect(JSON.stringify(requests[1])).toBe(JSON.stringify(requests[0]));
  });

  it("gives each insert without an intention its own IDs", async () => {
    const { host, requests } = BindCrudTestHarness.createInMemorySyncHost();
    const client = BindCrudWireFixture.createNoteClient(host);
    const data = {
      workspaceId: TEST_WORKSPACE_ID,
      parentId: TEST_INDIVIDUAL_ID,
      bodyText: "twice",
      bodySchemaVersion: 1,
    };

    const rows = [await client.insert({ data }), await client.insert({ data })];

    expect(rows[0]?.id).not.toBe(rows[1]?.id);
    const [first, second] = requests.filter(
      BindCrudTestHarness.isSyncOperation,
    );
    expect(first?.operationId).not.toBe(second?.operationId);
  });

  it("reports an existing record with its own code", async () => {
    const { host, setNextOperationError } =
      BindCrudTestHarness.createInMemorySyncHost();
    setNextOperationError(
      Object.assign(new Error("exists"), { code: "row_already_exists" }),
    );
    const { operationId, recordId } = beginIntention();

    await expect(
      BindCrudWireFixture.createNoteClient(host).insert({
        data: {
          workspaceId: TEST_WORKSPACE_ID,
          parentId: TEST_INDIVIDUAL_ID,
          bodyText: "again",
          bodySchemaVersion: 1,
        },
        intention: { operationId, recordId },
      }),
    ).rejects.toMatchObject({
      name: "SyncBindError",
      code: "row_already_exists",
      operationId,
    });
  });

  it("distinguishes failed local commit from unconfirmed send through restart", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const doc =
      BindCrudWireFixture.loadWireValuesFixture().values.structuredDocument;
    const client = BindCrudWireFixture.createNoteClient(harness.host);

    // 1. Failed local commit raises typed SyncBindError("local_commit_failed")
    // and leaves nothing saved locally, even after restart.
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

    // 2. Unconfirmed send stays persisted with stable typed outcome
    // "unconfirmed_send" through restart and replays exact operationId + bytes.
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
});
