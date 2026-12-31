import { prop } from "@avandar/utils";
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";
import {
  ANA,
  BEN,
  NOTE_ID,
  SECOND_NOTE_ID,
  WORKSPACE_A,
  WORKSPACE_B,
  createNote,
  createNoteClient,
} from "@sync/src/__tests__/NoteClientFixtures.ts";
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { bindCrud } from "@sync/src/bindCrud/bindCrud.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InMemoryFileStore } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";
import type { LocalStore } from "@sync/src/LocalStore.types.ts";

describe("createLocalCrudClient", () => {
  let profiles: InMemoryLocalProfiles;
  let fileStore: InMemoryFileStore;
  let client: ReturnType<typeof createNoteClient>;
  let other: ReturnType<typeof createNoteClient>;
  let syncHost: ReturnType<typeof BindCrudTestHarness.createInMemorySyncHost>;

  const host = {
    operationCount: async () => {
      return syncHost.getPendingOutcomes().length;
    },
  };

  beforeEach(() => {
    profiles = InMemoryLocalProfiles.create({
      workspaces: [WORKSPACE_A, WORKSPACE_B],
    });
    fileStore = InMemoryLocalProfiles.createFileStore();
    syncHost = BindCrudTestHarness.createInMemorySyncHost();
    client = createNoteClient(profiles.openStore(ANA, fileStore));
    other = createNoteClient(profiles.openStore(BEN, fileStore));
  });

  it("A local write never reaches the queue", async () => {
    await client.insert({ data: createNote() });
    await client.update({ id: NOTE_ID, data: { text: "changed" } });
    await client.delete({ id: NOTE_ID });

    expect(await host.operationCount()).toBe(0);
    expect(syncHost.requests).toEqual([]);
  });

  it("queues a synced write of the same row, so an empty queue is evidence", async () => {
    const synced = bindCrud(
      {
        modelName: "Note",
        tableName: "notes",
        dbTablePrimaryKey: "id",
        workspaceColumn: "workspaceId",
      },
      syncHost.host,
    );

    await synced.insert({ data: { id: NOTE_ID, workspaceId: WORKSPACE_A } });

    expect(await host.operationCount()).toBe(1);
  });

  it("Changing account hides the previous person’s rows", async () => {
    await client.insert({ data: createNote() });

    expect(await other.list()).toEqual([]);
    expect(await other.getAll()).toEqual([]);
    expect(await other.getById({ id: NOTE_ID })).toBeUndefined();
    expect(await client.list()).toEqual([createNote()]);
  });

  it("refuses a record that names another person", async () => {
    await expect(
      client.insert({ data: createNote({ userId: BEN.person }) }),
    ).rejects.toMatchObject({ code: "wrong_person" });
    expect(profiles.allRecords()).toEqual([]);
  });

  it("changes nothing when an update names another person's record", async () => {
    await client.insert({ data: createNote() });

    await expect(
      other.change({ id: NOTE_ID, data: { text: "stolen" } }),
    ).resolves.toBeUndefined();
    expect(await client.getById({ id: NOTE_ID })).toEqual(createNote());
  });

  it("lists nothing and refuses writes while nobody is signed in", async () => {
    await client.insert({ data: createNote() });
    const nobody = createNoteClient(
      profiles.openStore({ project: ANA.project, person: undefined }),
    );

    expect(await nobody.list()).toEqual([]);
    expect(await nobody.getCount({})).toBe(0);
    await expect(
      nobody.insert({ data: createNote({ id: SECOND_NOTE_ID }) }),
    ).rejects.toMatchObject({ code: "no_person" });
  });

  it("clears one person's records in every workspace", async () => {
    await client.bulkInsert({
      data: [
        createNote(),
        createNote({ id: SECOND_NOTE_ID, workspaceId: WORKSPACE_B }),
      ],
    });
    await other.insert({ data: createNote({ userId: BEN.person }) });

    await client.clear();

    expect(await client.list()).toEqual([]);
    expect(await other.list()).toHaveLength(1);
  });

  it("deletes a workspace's records with the workspace", async () => {
    await client.bulkInsert({
      data: [
        createNote(),
        createNote({ id: SECOND_NOTE_ID, workspaceId: WORKSPACE_B }),
      ],
    });

    profiles.removeWorkspace(ANA, WORKSPACE_A);

    expect((await client.list()).map(prop("id"))).toEqual([SECOND_NOTE_ID]);
  });

  it("keeps its records when the store is opened again", async () => {
    await client.insert({ data: createNote() });

    const reopened = createNoteClient(profiles.openStore(ANA, fileStore));

    expect(await reopened.getById({ id: NOTE_ID })).toEqual(createNote());
  });

  it("applies overlapping changes to one record in the order requested", async () => {
    await client.insert({ data: createNote() });

    await Promise.all([
      // Saving a file first makes this the slowest of the three.
      client.update({
        id: NOTE_ID,
        data: { text: "first", attachment: new Blob(["file"]) },
      }),
      client.update({ id: NOTE_ID, data: { title: "middle" } }),
      client.update({ id: NOTE_ID, data: { text: "last" } }),
    ]);

    expect(await client.getById({ id: NOTE_ID })).toMatchObject({
      text: "last",
      title: "middle",
    });
  });

  it("clears the records of changes that were requested before the clear", async () => {
    const adding = client.insert({
      data: createNote({ attachment: new Blob(["file"]) }),
    });
    const clearing = client.clear();
    await Promise.all([adding, clearing]);

    expect(await client.list()).toEqual([]);
    expect(fileStore.ids()).toEqual([]);
  });

  it("keeps a record that was requested after the clear", async () => {
    await client.insert({
      data: createNote({ attachment: new Blob(["file"]) }),
    });
    const clearing = client.clear();
    const adding = client.insert({ data: createNote({ id: SECOND_NOTE_ID }) });
    const replacing = client.insert({ data: createNote({ text: "new" }) });
    await Promise.all([clearing, adding, replacing]);

    expect(await client.list()).toEqual([
      createNote({ text: "new" }),
      createNote({ id: SECOND_NOTE_ID }),
    ]);
  });

  it("does not bring back a record that another window deletes during a change", async () => {
    await client.insert({ data: createNote() });
    const store = profiles.openStore(ANA, fileStore);
    const slow = createNoteClient({
      ...store,
      read: async (scope, key) => {
        const value = await store.read(scope, key);
        await client.delete({ id: NOTE_ID });
        return value;
      },
    });

    await expect(
      slow.change({ id: NOTE_ID, data: { attachment: new Blob(["file"]) } }),
    ).resolves.toBeUndefined();

    expect(profiles.allRecords()).toEqual([]);
    expect(fileStore.ids()).toEqual([]);
  });

  it("runs a later change after an earlier one failed", async () => {
    const failing = InMemoryLocalProfiles.createFailingStore(
      profiles.openStore(ANA),
    );
    const failingClient = createNoteClient(failing.store);
    await failingClient.insert({ data: createNote() });
    failing.failNextWrite();

    const results = await Promise.allSettled([
      failingClient.update({ id: NOTE_ID, data: { text: "lost" } }),
      failingClient.update({ id: NOTE_ID, data: { text: "kept" } }),
    ]);

    expect(results.map(prop("status"))).toEqual(["rejected", "fulfilled"]);
    expect(await client.getById({ id: NOTE_ID })).toMatchObject({
      text: "kept",
    });
  });

  it("refuses to insert over an existing record unless told to replace it", async () => {
    await client.insert({ data: createNote() });

    await expect(
      client.insert({ data: createNote({ text: "again" }) }),
    ).rejects.toMatchObject({ code: "already_exists" });
    await client.insert({ data: createNote({ text: "again" }), upsert: true });

    expect(await client.getById({ id: NOTE_ID })).toMatchObject({
      text: "again",
    });
  });

  it("drops the columns that a replacing record does not have", async () => {
    await client.insert({
      data: createNote({ title: "old", attachment: new Blob(["old"]) }),
    });

    await client.insert({ data: createNote(), upsert: true });

    expect(await client.getById({ id: NOTE_ID })).toEqual(createNote());
    expect(fileStore.ids()).toEqual([]);
  });

  it("filters, orders and pages the person's rows", async () => {
    await client.bulkInsert({
      data: [
        createNote({ id: "1", text: "b" }),
        createNote({ id: "2", text: "a" }),
        createNote({ id: "3", text: "c", workspaceId: WORKSPACE_B }),
      ],
    });

    const page = await client.getPage({
      where: { workspaceId: { eq: WORKSPACE_A } },
      orderBy: [{ column: "text", direction: "desc" }],
      pageSize: 1,
      pageNum: 1,
    });

    expect(page.rows.map(prop("text"))).toEqual(["a"]);
    expect(page.totalRows).toBe(2);
  });

  it("rejects a stored value that no longer fits the model", async () => {
    await profiles
      .openStore(ANA)
      .write({ ...ANA, workspace: WORKSPACE_A }, `Note/${NOTE_ID}`, { id: 1 });

    await expect(client.list()).rejects.toThrow("[Note:DBReadSchema]");
  });

  it("uses one owner for the whole of a change", async () => {
    await client.insert({ data: createNote() });
    const store = profiles.openStore(ANA);
    const update = vi.fn(store.update);
    let owner: LocalStore["owner"] = ANA;
    const live = createNoteClient({
      ...store,
      get owner() {
        return owner;
      },
      read: async (scope, key) => {
        const value = await store.read(scope, key);
        owner = BEN;
        return value;
      },
      update,
    });

    await live.update({ id: NOTE_ID, data: { text: "changed" } });

    expect(update.mock.calls[0]?.[0]).toMatchObject(ANA);
  });
});
