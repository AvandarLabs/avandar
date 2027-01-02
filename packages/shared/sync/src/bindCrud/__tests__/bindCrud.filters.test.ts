import {
  BindCrudTestHarness,
  TEST_COMMENT_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
/**
 * Verifies `bindCrud` host error code classification, `where` filter
 * translation semantics, and rejection of invalid inputs or unsupported
 * operations without importing application modules.
 */
import { BindCrudWireFixture } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import {
  bindCrud,
  type Read,
  type SyncHost,
} from "@sync/src/bindCrud/bindCrud.ts";
import { describe, expect, it } from "vitest";

type MinimalNoteRow = {
  id: string;
  workspace_id: string;
  parent_id: string;
  body: { type: "doc"; content: unknown[] } | null;
  body_text: string | null;
  body_schema_version: number;
  deleted_at: string | null;
};

type MinimalNoteInsert = {
  id?: string;
  workspace_id: string;
  parent_id: string;
  body: { type: "doc"; content: unknown[] } | null;
  body_text: string | null;
  body_schema_version: number;
  deleted_at?: string | null;
};

type MinimalNoteUpdate = {
  body_text?: string | null;
  deleted_at?: string | null;
};

type MinimalNoteCrudTypes = {
  modelName: "Note";
  tableName: "notes";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: string;
  DBRead: MinimalNoteRow;
  DBInsert: MinimalNoteInsert;
  DBUpdate: MinimalNoteUpdate;
  Read: MinimalNoteRow;
  Insert: MinimalNoteInsert;
  Update: MinimalNoteUpdate;
};

function _bindMinimalNoteCrud(host: SyncHost) {
  return bindCrud<MinimalNoteCrudTypes>(
    {
      modelName: "Note",
      tableName: "notes",
      dbTablePrimaryKey: "id",
    },
    host,
  );
}

describe("bindCrud errors, filters, and validation", () => {
  it("classifies structured host error codes without parsing error messages", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const crudFns = _bindMinimalNoteCrud(harness.host);
    const sampleInsert: MinimalNoteInsert = {
      workspace_id: TEST_WORKSPACE_ID,
      parent_id: TEST_INDIVIDUAL_ID,
      body: { type: "doc", content: [] },
      body_text: "probe",
      body_schema_version: 1,
    };

    harness.setNextOperationError(
      Object.assign(new Error("local_commit_failed text inside transport"), {
        code: "transport_error",
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "transport_error",
      table: "notes",
    });

    harness.setNextOperationError(
      Object.assign(new Error("bad schema"), {
        code: "invalid_request",
        status: 400,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "invalid_input",
      table: "notes",
    });

    harness.setNextOperationError(
      Object.assign(new Error("unauthorized token"), {
        code: "unauthorized",
        status: 401,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "host_protocol_error",
      table: "notes",
    });

    harness.setNextOperationError(
      new Error("local_commit_failed without code"),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "host_protocol_error",
      table: "notes",
    });

    harness.setNextOperationError(
      Object.assign(new Error("generic failure"), {
        code: "local_commit_failed",
        status: 422,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "local_commit_failed",
      table: "notes",
    });
  });

  it("handles undefined filters, null/undefined items inside in, and SQL = NULL semantics for eq: null", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const crudFns = _bindMinimalNoteCrud(harness.host);
    const inserted = await crudFns.insert({
      data: {
        id: TEST_COMMENT_ID,
        workspace_id: TEST_WORKSPACE_ID,
        parent_id: TEST_INDIVIDUAL_ID,
        body: { type: "doc", content: [] },
        body_text: "filter test",
        body_schema_version: 1,
        deleted_at: null,
      },
    });

    // Undefined values across eq, in, and is are omitted instead of throwing.
    const countWithUndefined = await crudFns.getCount({
      where: {
        id: { eq: undefined, in: undefined },
        deleted_at: { is: undefined },
      },
    });
    expect(countWithUndefined).toBe(1);
    const undefinedRead = harness.requests.at(-1) as Read;
    expect(undefinedRead.filters).toBeUndefined();

    // `in` strips null and undefined values; non-null values still match.
    const pageWithMixedIn = await crudFns.getPage({
      where: {
        body_text: {
          in: [undefined, null, "filter test"],
        },
      },
      pageSize: 10,
      pageNum: 0,
    });
    expect(pageWithMixedIn).toHaveLength(1);
    expect(pageWithMixedIn[0]?.id).toBe(inserted.id);
    const mixedInRead = harness.requests.at(-1) as Read;
    expect(mixedInRead.filters).toEqual([
      { column: "body_text", op: { type: "in", value: ["filter test"] } },
    ]);

    // `in` with only null/undefined becomes empty `in: []` and matches 0 rows.
    const emptyInCount = await crudFns.getCount({
      where: {
        deleted_at: { in: [null, undefined] },
      },
    });
    expect(emptyInCount).toBe(0);
    const emptyInRead = harness.requests.at(-1) as Read;
    expect(emptyInRead.filters).toEqual([
      { column: "deleted_at", op: { type: "in", value: [] } },
    ]);

    // `eq: null` emits `{ type: "in", value: [] }` (0 rows, like SQL `= NULL`).
    const eqNullCount = await crudFns.getCount({
      where: { deleted_at: { eq: null } },
    });
    expect(eqNullCount).toBe(0);
    const eqNullRead = harness.requests.at(-1) as Read;
    expect(eqNullRead.filters).toEqual([
      { column: "deleted_at", op: { type: "in", value: [] } },
    ]);
  });

  it("rejects invalid UUIDs, negative page sizes and upsert with typed codes", async () => {
    const fixture = BindCrudWireFixture.loadWireValuesFixture().values;
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const crudFns = _bindMinimalNoteCrud(harness.host);

    await Promise.all(
      fixture.uuids.invalid.map(async (badUuid) => {
        await expect(
          crudFns.insert({
            data: {
              id: badUuid,
              workspace_id: TEST_WORKSPACE_ID,
              parent_id: TEST_INDIVIDUAL_ID,
              body: { type: "doc", content: [] },
              body_text: "x",
              body_schema_version: 1,
            },
          }),
        ).rejects.toMatchObject({ code: "invalid_input" });
      }),
    );

    await expect(
      crudFns.getPage({ pageSize: -1, pageNum: 0 }),
    ).rejects.toMatchObject({ code: "invalid_input" });

    await expect(
      crudFns.insert({
        data: {
          workspace_id: TEST_WORKSPACE_ID,
          parent_id: TEST_INDIVIDUAL_ID,
          body: { type: "doc", content: [] },
          body_text: "x",
          body_schema_version: 1,
        },
        upsert: true,
      }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
  });

  it("rejects a write of a seen row with an invalid key or no data", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const crudFns = _bindMinimalNoteCrud(harness.host);
    const seen: MinimalNoteRow = {
      id: TEST_COMMENT_ID,
      workspace_id: TEST_WORKSPACE_ID,
      parent_id: TEST_INDIVIDUAL_ID,
      body: null,
      body_text: "x",
      body_schema_version: 1,
      deleted_at: null,
    };
    const unnamed = { ...seen, id: "not-a-uuid" };
    await expect(
      crudFns.update({ from: seen, data: {} }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      crudFns.update({ from: unnamed, data: { body_text: "y" } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(crudFns.delete({ from: unnamed })).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(
      crudFns.bulkDelete({ from: [seen, unnamed] }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});
