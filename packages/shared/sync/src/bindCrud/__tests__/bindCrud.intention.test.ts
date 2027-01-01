/**
 * Verifies `bindCrud` CRUD operations with structural parsers and typed
 * failure outcomes (`local_commit_failed` vs `unconfirmed_send` through
 * restart) without importing application modules.
 */
import { beginIntention } from "@avandar/utils";
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import {
  BindCrudWireFixture,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { describe, expect, it } from "vitest";

describe("bindCrud insert with an intention", () => {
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
});
