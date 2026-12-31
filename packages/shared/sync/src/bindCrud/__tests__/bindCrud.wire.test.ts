/**
 * Verifies `bindCrud` and structural parsers round-trip `wire.json` values
 * without importing application modules.
 */
import { describe, expect, it } from "vitest";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import { BindCrudTestHarness } from "./BindCrudTestHarness.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  BindCrudWireFixture,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "./BindCrudWireFixture.ts";

describe("bindCrud wire values", () => {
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
