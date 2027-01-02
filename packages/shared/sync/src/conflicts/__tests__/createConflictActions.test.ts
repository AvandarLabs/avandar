import { beginIntention, prop, propEq } from "@avandar/utils";
import { SyncBindError } from "@sync/src/bindCrud/SyncBindError.ts";
import {
  DELETION_ID,
  getWaitingChanges,
  makeLabel,
  makeVersion,
  readLabel,
  refuseEdit,
  setUpConflictTest,
} from "@sync/src/conflicts/__tests__/createConflictActions.fixtures.ts";
import { describe, expect, it, vi } from "vitest";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { RefusedAction } from "@sync/src/conflicts/conflicts.types.ts";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        throw new Error("Discovery must not open a session");
      },
    },
  };
});

const test = setUpConflictTest();

describe("a refused edit", () => {
  const refusedActions = async (
    reply: Readonly<Record<string, unknown>> = { reason: "forbidden" },
  ): Promise<RefusedAction[]> => {
    const drafts = await refuseEdit({
      host: test.host,
      labels: [makeLabel()],
      reply,
    });
    expect(drafts.map(prop("data"))).toEqual([{ text: "Mine 0" }]);
    return drafts.flatMap(test.host.conflicts.getRefusedActions);
  };

  it("An ordinary refusal keeps text without a copy action", async () => {
    expect(await refusedActions()).not.toContain("saveAsCopy");
  });

  it("offers only to apply the text again when the person can read the record but not change it", async () => {
    expect(await refusedActions({ reason: "unavailable", change: 0 })).toEqual([
      "applyAgain",
    ]);
  });

  it("offers a correction of a create, because there is no record to update", async () => {
    expect((await test.host.snapshot()).error).toBeNull();
    const row = await test.host.seed(
      test.catalog.tables.find(propEq("name", "chart_labels"))!,
    );
    const { operationId } = (await test.host.operations())[0]!;
    await test.host.send({
      operationId,
      status: "refused",
      reason: "conflict",
    });
    const drafts = await test.host.refusedDrafts(operationId);
    expect(drafts).toMatchObject([
      { kind: "insert", key: row.id, data: { text: "North" } },
    ]);
    expect(drafts.flatMap(test.host.conflicts.getRefusedActions)).toEqual([
      "correct",
    ]);
  });

  it("offers a copy when the server proved the deletion", async () => {
    expect(
      await refusedActions({
        reason: "deleted",
        change: 0,
        missing: [{ change: 0, reason: "deleted" }],
      }),
    ).toEqual(["saveAsCopy"]);
  });

  it("copies only the deleted record and applies the other text as a new edit", async () => {
    const [deleted, other] = [
      makeLabel({ slug: "deleted" }),
      makeLabel({ slug: "other" }),
    ];
    const drafts = await refuseEdit({
      host: test.host,
      labels: [deleted, other],
      reply: {
        reason: "deleted",
        change: 0,
        missing: [{ change: 0, reason: "deleted" }],
      },
    });
    expect(drafts.map(test.host.conflicts.getRefusedActions)).toEqual([
      ["saveAsCopy"],
      ["applyAgain"],
    ]);
    // Without a click nothing is sent again.
    expect(await getWaitingChanges(test.host)).toEqual([]);

    const copyId = await test.host.conflicts.copyAsNew({
      ...drafts[0]!,
      intention: beginIntention(),
    });
    const current = (await readLabel({ host: test.host, id: other.id }))!;
    expect(current.text).toBe("North");
    await test.host
      .client("chart_labels")
      .update({ from: current, data: drafts[1]!.data });

    expect(await getWaitingChanges(test.host)).toMatchObject([
      { kind: "insert", key: copyId, data: { text: "Mine 0" } },
      {
        kind: "update",
        key: other.id,
        data: { text: "Mine 1" },
        from: { text: "North" },
      },
    ]);
  });
});

describe("restore", () => {
  /** Downloads a label with one kept version and returns both. */
  const _keep = async ({
    overrides = {},
    labelOverrides = {},
  }: Readonly<{
    overrides?: SyncRow;
    labelOverrides?: SyncRow;
  }> = {}): Promise<{ label: SyncRow; versionId: string }> => {
    const label = makeLabel(labelOverrides);
    const version = makeVersion({ label, overrides });
    const pulled = await test.host.snapshot({
      chart_labels: [label],
      sync_replaced_versions: [version],
    });
    expect(pulled.error).toBeNull();
    return { label, versionId: String(version.id) };
  };

  it("restores over the value that the person saw, not a later downloaded one", async () => {
    const { label, versionId } = await _keep();
    const shown = (await test.host.conflicts.getRecord(versionId))!;
    expect(shown).toEqual(label);
    const later = { ...label, text: "Later", slug: "later" };
    await test.host.snapshot({
      chart_labels: [later],
      sync_replaced_versions: [
        makeVersion({ label, overrides: { id: versionId } }),
      ],
    });

    await test.host.conflicts.restore({ versionId, from: shown });

    expect(await readLabel({ host: test.host, id: label.id })).toEqual({
      ...later,
      text: "Kept",
    });
    expect(await getWaitingChanges(test.host)).toEqual([
      {
        table: "chart_labels",
        key: label.id,
        kind: "update",
        data: { text: "Kept" },
        from: { text: "North" },
      },
    ]);
  });

  it.each([
    ["a whole deleted record", { field_name: "$row", value: {} }],
    [
      "records that were deleted with another one",
      { field_name: "children:chart_labels:0", value: [] },
    ],
    ["a field of a deleted record", { deletion_id: DELETION_ID }],
    ["who wrote the record", { field_name: "author_id", value: DELETION_ID }],
    ["a published link", { field_name: "slug", value: "old-link" }],
    ["a field that nobody can change", { field_name: "workspace_id" }],
    ["a field that is not there", { field_name: "constructor" }],
    ["a table that is not there", { table_id: "constructor" }],
  ])("refuses %s", async (_name, overrides) => {
    const { label, versionId } = await _keep({ overrides });
    await expect(
      test.host.conflicts.restore({ versionId, from: label }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await readLabel({ host: test.host, id: label.id })).toEqual(label);
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("refuses another record than the one of the version", async () => {
    const { versionId } = await _keep();
    await expect(
      test.host.conflicts.restore({ versionId, from: makeLabel() }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("refuses a version that the person cannot read", async () => {
    await expect(
      test.host.conflicts.restore({
        versionId: crypto.randomUUID(),
        from: makeLabel(),
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("sends nothing if the record is gone at the click", async () => {
    const { label, versionId } = await _keep();
    const from = (await test.host.conflicts.getRecord(versionId))!;
    await test.host.snapshot({
      sync_replaced_versions: [
        makeVersion({ label, overrides: { id: versionId } }),
      ],
    });
    expect(await test.host.conflicts.getRecord(versionId)).toBeUndefined();
    await expect(
      test.host.conflicts.restore({ versionId, from }),
    ).rejects.toBeInstanceOf(SyncBindError);
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("shows no record for a version that is not there or names a deletion", async () => {
    expect(
      await test.host.conflicts.getRecord(crypto.randomUUID()),
    ).toBeUndefined();
    const { versionId } = await _keep({
      overrides: { deletion_id: DELETION_ID },
    });
    expect(await test.host.conflicts.getRecord(versionId)).toBeUndefined();
  });
});
