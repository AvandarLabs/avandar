/**
 * Verifies that an edit and a delete tell the sync host which values the
 * person saw, also after the record was copied, refreshed or restored.
 */
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import {
  BindCrudWireFixture,
  noteParsers,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { describe, expect, it } from "vitest";
import type { FakeHostHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import type { NoteRead } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import type { Operation, SyncChange } from "@sync/src/bindCrud/bindCrud.ts";

const SEEN_TEXT = "what the person saw";

function _getOperations(harness: Readonly<FakeHostHarness>): Operation[] {
  return harness.requests.filter(BindCrudTestHarness.isSyncOperation);
}

/** The single change of the operation that was sent last. */
function _getLastChange(harness: Readonly<FakeHostHarness>): SyncChange {
  const changes = _getOperations(harness).at(-1)!.changes;
  expect(changes).toHaveLength(1);
  return changes[0]!;
}

async function _openNote(
  overrides: Readonly<Partial<NoteRead>> = {},
): Promise<{
  harness: FakeHostHarness;
  client: ReturnType<typeof BindCrudWireFixture.createNoteClient>;
  seen: NoteRead;
}> {
  const harness = BindCrudTestHarness.createInMemorySyncHost();
  const client = BindCrudWireFixture.createNoteClient(harness.host);
  const seen = await client.insert({
    data: {
      workspaceId: TEST_WORKSPACE_ID,
      parentId: TEST_INDIVIDUAL_ID,
      body: undefined,
      bodyText: SEEN_TEXT,
      bodySchemaVersion: 1,
      ...overrides,
    },
  });
  return { harness, client, seen };
}

describe("the values that the person saw", () => {
  it("names the record by its own key and sends only the changed fields of it", async () => {
    const { harness, client, seen } = await _openNote();

    await client.update({ from: seen, data: { bodyText: "new" } });

    expect(_getLastChange(harness)).toEqual({
      table: "notes",
      key: seen.id,
      kind: "update",
      data: { body_text: "new" },
      from: { body_text: SEEN_TEXT },
    });
  });

  it("sends null for a changed field that was empty", async () => {
    const { harness, client, seen } = await _openNote({ bodyText: undefined });

    await client.update({ from: seen, data: { bodyText: "new" } });

    expect(_getLastChange(harness).from).toEqual({ body_text: null });
  });

  it.each([
    {
      name: "a structured clone",
      copy: (note: NoteRead): NoteRead => {
        return structuredClone(note);
      },
    },
    {
      name: "a JSON copy",
      copy: (note: NoteRead): NoteRead => {
        return JSON.parse(JSON.stringify(note));
      },
    },
  ])("takes the same values from $name of the record", async ({ copy }) => {
    const { harness, client, seen } = await _openNote();
    const data = { bodyText: "new", deletedAt: "2027-01-01T10:00:00+00:00" };

    await client.update({ from: copy(seen), data });

    expect(_getLastChange(harness).from).toEqual({
      body_text: SEEN_TEXT,
      deleted_at: null,
    });
  });

  it("keeps the values of the record that the edit began with after a refresh", async () => {
    const { harness, client, seen } = await _openNote();
    await client.update({ from: seen, data: { bodyText: "somebody else's" } });
    const refreshed = await client.getById({ id: seen.id });
    expect(refreshed?.bodyText).toBe("somebody else's");

    await client.update({ from: seen, data: { bodyText: "new" } });

    expect(_getLastChange(harness).from).toEqual({ body_text: SEEN_TEXT });
  });

  it("A restart preserves the seen value", async () => {
    const { harness, client, seen } = await _openNote();
    const savedDraft = JSON.stringify({ from: seen, text: "new" });
    await client.update({ from: seen, data: { bodyText: "somebody else's" } });

    const restarted = harness.restart();
    const draft: { from: NoteRead; text: string } = JSON.parse(savedDraft);
    expect(draft).toMatchObject({ from: { bodyText: SEEN_TEXT } });
    await BindCrudWireFixture.createNoteClient(restarted.host).update({
      from: draft.from,
      data: { bodyText: draft.text },
    });

    expect(_getLastChange(restarted).from).toEqual({ body_text: SEEN_TEXT });
  });

  it("sends every known column of a record that must be unchanged", async () => {
    const { harness, client, seen } = await _openNote();

    await client.update({
      from: seen,
      data: { bodyText: "new" },
      onlyIfUnchanged: true,
    });

    const change = _getLastChange(harness);
    expect(change).toMatchObject({
      kind: "update",
      data: { body_text: "new" },
      onlyIfUnchanged: true,
    });
    expect(Object.keys(change.from ?? {}).toSorted()).toEqual(
      noteParsers.dbKeys.toSorted(),
    );
    expect(change.from).toEqual({
      id: seen.id,
      workspace_id: TEST_WORKSPACE_ID,
      parent_id: TEST_INDIVIDUAL_ID,
      author_id: seen.authorId,
      body: null,
      body_text: SEEN_TEXT,
      body_schema_version: 1,
      created_at: seen.createdAt,
      updated_at: seen.updatedAt,
      deleted_at: null,
      is_pinned: null,
    });
  });

  it("deletes a record and sends every known column of it", async () => {
    const { harness, client, seen } = await _openNote();

    await expect(client.delete({ from: seen })).resolves.toBeUndefined();

    const change = _getLastChange(harness);
    expect(change).toMatchObject({
      table: "notes",
      key: seen.id,
      kind: "delete",
      from: { body_text: SEEN_TEXT, updated_at: seen.updatedAt, body: null },
    });
    expect(change).not.toHaveProperty("data");
    expect(change).not.toHaveProperty("onlyIfUnchanged");
    expect(Object.keys(change.from ?? {}).toSorted()).toEqual(
      noteParsers.dbKeys.toSorted(),
    );
    expect(await client.getById({ id: seen.id })).toBeUndefined();
  });

  it("deletes only an unchanged record when asked to", async () => {
    const { harness, client, seen } = await _openNote();

    await client.delete({ from: seen, onlyIfUnchanged: true });

    expect(_getLastChange(harness)).toMatchObject({
      kind: "delete",
      onlyIfUnchanged: true,
    });
  });

  it("deletes many records in one operation", async () => {
    const { harness, client, seen } = await _openNote();
    const second = await client.insert({
      data: {
        workspaceId: TEST_WORKSPACE_ID,
        parentId: TEST_INDIVIDUAL_ID,
        bodyText: "second",
        bodySchemaVersion: 1,
      },
    });
    const sentBefore = _getOperations(harness).length;

    await client.bulkDelete({ from: [seen, second] });

    const sent = _getOperations(harness).slice(sentBefore);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.changes).toEqual([
      expect.objectContaining({
        key: seen.id,
        kind: "delete",
        from: expect.objectContaining({ body_text: SEEN_TEXT }),
      }),
      expect.objectContaining({
        key: second.id,
        kind: "delete",
        from: expect.objectContaining({ body_text: "second" }),
      }),
    ]);
    expect(await client.getCount({})).toBe(0);
  });

  it("sends nothing when there is no record to delete", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    const client = BindCrudWireFixture.createNoteClient(harness.host);

    await client.bulkDelete({ from: [] });

    expect(harness.requests).toEqual([]);
  });
});
