import { beginIntention } from "@avandar/utils";
import {
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import {
  DELETION_ID,
  getWaitingChanges,
  makeLabel,
  makeVersion,
  readLabel,
  refuseEdit,
  setUpConflictTest,
} from "@sync/src/conflicts/__tests__/createConflictActions.fixtures.ts";
import { getCopyDraftFromKeptVersion } from "@sync/src/conflicts/getCopyDraftFromKeptVersion.ts";
import { describe, expect, it, vi } from "vitest";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        throw new Error("Discovery must not open a session");
      },
    },
  };
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/;

const test = setUpConflictTest();

describe("copyAsNew", () => {
  const deletedReply = {
    reason: "deleted",
    change: 0,
    missing: [{ change: 0, reason: "deleted" }],
  };

  it("saves the whole deleted record under a new ID, without its link and author", async () => {
    const label = makeLabel();
    const [draft] = await refuseEdit({
      host: test.host, labels: [label], reply: deletedReply });
    const intention = beginIntention();
    const copyId = await test.host.conflicts.copyAsNew({ ...draft!, intention });

    expect(copyId).toBe(intention.recordId);
    expect(copyId).toMatch(UUID_PATTERN);
    expect(copyId).not.toBe(label.id);
    const copy = await readLabel({ host: test.host, id: copyId });
    expect(copy).toMatchObject({
      workspace_id: TEST_WORKSPACE_ID,
      folder_id: TEST_INDIVIDUAL_ID,
      text: "Mine 0",
      slug: null,
      author_id: TEST_AUTHOR_ID,
    });
    expect(copy?.created_at).not.toBe(label.created_at);
    const [change] = await getWaitingChanges(test.host);
    expect(change!.data).not.toHaveProperty("slug");
  });

  it("makes one copy when the same click is repeated", async () => {
    const [draft] = await refuseEdit({
      host: test.host,
      labels: [makeLabel()],
      reply: deletedReply,
    });
    const copy = { ...draft!, intention: beginIntention() };
    const copyId = await test.host.conflicts.copyAsNew(copy);
    await test.host.conflicts.copyAsNew(copy);
    expect(await getWaitingChanges(test.host)).toMatchObject([{ key: copyId }]);
  });

  it("adds the values that the app gives to a new record", async () => {
    const [draft] = await refuseEdit({
      host: test.host,
      labels: [makeLabel()],
      reply: deletedReply,
    });
    const folderId = crypto.randomUUID();
    const conflicts = test.host.makeConflicts({
      getNewRecordValues: async () => {
        return { folder_id: folderId };
      },
    });
    const copyId = await conflicts.copyAsNew({
      ...draft!,
      intention: beginIntention(),
    });
    expect(await readLabel({ host: test.host, id: copyId })).toMatchObject({
      folder_id: folderId,
    });
  });

  it("refuses a record without proof of its deletion", async () => {
    const [draft] = await refuseEdit({
      host: test.host,
      labels: [makeLabel()],
      reply: { reason: "forbidden" },
    });
    await expect(
      test.host.conflicts.copyAsNew({ ...draft!, intention: beginIntention() }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("refuses a deleted record of a table that is not on the list", async () => {
    const [draft] = await refuseEdit({
      host: test.host,
      labels: [makeLabel()],
      reply: deletedReply,
    });
    expect(draft!.deletedRecord).not.toBeNull();
    const conflicts = test.host.makeConflicts({ copyableTables: ["chart_folders"] });
    expect(conflicts.getRefusedActions(draft!)).toEqual([]);
    await expect(
      conflicts.copyAsNew({ ...draft!, intention: beginIntention() }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await getWaitingChanges(test.host)).toEqual([]);
  });

  it("copies a kept record only when its version names the deletion", async () => {
    const label = makeLabel();
    const kept = makeVersion({
      label,
      overrides: {
        field_name: "$row",
        value: label,
        deletion_id: DELETION_ID,
      },
    });
    const draft = getCopyDraftFromKeptVersion(kept);
    const copyId = await test.host.conflicts.copyAsNew({
      ...draft!,
      intention: beginIntention(),
    });
    expect(copyId).not.toBe(label.id);
    expect(await readLabel({ host: test.host, id: copyId })).toMatchObject({ text: "North" });

    expect(getCopyDraftFromKeptVersion({ ...kept, deletion_id: null })).toBe(
      undefined,
    );
    expect(
      getCopyDraftFromKeptVersion({
        ...kept,
        field_name: "children:chart_labels:0",
        value: [label],
      }),
    ).toBe(undefined);
  });
});
