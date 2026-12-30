/**
 * Verifies `bindCrud` CRUD operations with structural parsers, typed failure
 * outcomes (`local_commit_failed` vs `unconfirmed_send` through restart), and
 * `wire.json` value round-trips without importing application modules.
 */
import { describe, expect, it } from "vitest";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  SyncBindError,
  type Operation,
} from "../bindCrud.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import { BindCrudTestHarness } from "./BindCrudTestHarness.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  BindCrudWireFixture,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "./BindCrudWireFixture.ts";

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

  it("round-trips wire.json values through bindCrud and structural parsers", async () => {
    const fixture = BindCrudWireFixture.loadWireValuesFixture().values;
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const client = BindCrudWireFixture.createNoteClient(harness.host);
    const crudFns = BindCrudWireFixture.bindNoteCrud(harness.host);

    const created = await client.insert({
      data: {
        id: fixture.nullVsMissing.insertWithExplicitNull.id,
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        body: fixture.structuredDocument,
        bodyText: fixture.scalars.unicodeText,
        bodySchemaVersion: fixture.scalars.positiveInteger,
        isPinned: fixture.scalars.trueBool,
      },
    });
    expect(created.body).toEqual(fixture.structuredDocument);
    expect(created.bodyText).toBe(fixture.scalars.unicodeText);
    expect(created.bodySchemaVersion).toBe(fixture.scalars.positiveInteger);
    expect(created.isPinned).toBe(true);
    expect(created.deletedAt).toBeUndefined();

    const insertOp = harness.requests[0];
    expect(
      insertOp && BindCrudTestHarness.isSyncOperation(insertOp)
        ? insertOp.changes[0]?.data.deleted_at
        : "wrong",
    ).toBeNull();

    const textOnly = await client.update({
      id: created.id,
      data: {
        bodyText: fixture.nullVsMissing.updateOmittingNullable.body_text,
      },
    });
    expect(textOnly.bodyText).toBe(
      fixture.nullVsMissing.updateOmittingNullable.body_text,
    );
    expect(textOnly.body).toEqual(fixture.structuredDocument);

    const softDeleted = await crudFns.update({
      id: created.id,
      data: fixture.nullVsMissing.updateSettingExplicitNull,
    });
    expect(softDeleted.body).toBeNull();
    expect(softDeleted.body_text).toBeNull();
    expect(softDeleted.deleted_at).toBe(
      fixture.nullVsMissing.updateSettingExplicitNull.deleted_at,
    );

    const scalarRow = await client.insert({
      data: {
        id: fixture.uuids.valid[0],
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        body: fixture.structuredDocument,
        bodyText: fixture.scalars.emptyText,
        bodySchemaVersion: fixture.scalars.negativeInteger,
        createdAt: fixture.timestamps.valid[1],
        updatedAt: fixture.timestamps.valid[2],
        isPinned: fixture.scalars.falseBool,
      },
    });
    expect(scalarRow.bodyText).toBe("");
    expect(scalarRow.bodySchemaVersion).toBe(fixture.scalars.negativeInteger);
    expect(scalarRow.createdAt).toBe(fixture.timestamps.valid[1]);
    expect(scalarRow.isPinned).toBe(false);
  });
});
