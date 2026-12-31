/**
 * Verifies `createLocalCrudClient` over in-memory storage that follows the
 * rules of the desktop's SQLite files, beside a sync host of the same profile.
 */
import { makeParserRegistry } from "@avandar/clients";
import { identity, prop } from "@avandar/utils";
import { BindCrudTestHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { bindCrud } from "@sync/src/bindCrud/bindCrud.ts";
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";
import { createLocalCrudClient } from "@sync/src/createLocalCrudClient.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { InMemoryFileStore } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";
import type { LocalStore } from "@sync/src/createLocalCrudClient.ts";

const PROJECT = "project-1";
const ANA = { project: PROJECT, person: "ana" };
const BEN = { project: PROJECT, person: "ben" };
const WORKSPACE_A = "22222222-2222-4222-8222-222222222221";
const WORKSPACE_B = "22222222-2222-4222-8222-222222222222";
const NOTE_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_NOTE_ID = "11111111-1111-4111-8111-111111111112";

const NoteSchema = z.object({
  id: z.string(),
  userId: z.string(),
  workspaceId: z.string(),
  text: z.string(),
  title: z.string().optional(),
  attachment: z.union([z.instanceof(Blob), z.undefined()]),
  thumbnail: z.union([z.instanceof(Blob), z.undefined()]),
});

type NoteRow = z.infer<typeof NoteSchema>;

type NoteModel = {
  modelName: "Note";
  modelPrimaryKeyType: string;
  DBRead: NoteRow;
  DBInsert: NoteRow;
  DBUpdate: Partial<NoteRow>;
  Read: NoteRow;
  Insert: NoteRow;
  Update: Partial<NoteRow>;
};

const NoteParsers = makeParserRegistry<NoteModel>().build({
  modelName: "Note",
  DBReadSchema: NoteSchema,
  fromDBReadToModelRead: identity,
  fromModelInsertToDBInsert: identity,
  fromModelUpdateToDBUpdate: identity,
});

function _createNote(overrides: Partial<NoteRow> = {}): NoteRow {
  return {
    id: NOTE_ID,
    userId: ANA.person,
    workspaceId: WORKSPACE_A,
    text: "hello",
    attachment: undefined,
    thumbnail: undefined,
    ...overrides,
  };
}

function _createNoteClient(store: LocalStore) {
  return createLocalCrudClient(
    {
      modelName: "Note",
      parsers: NoteParsers,
      key: "id",
      personColumn: "userId",
      workspaceColumn: "workspaceId",
      byteFields: ["attachment", "thumbnail"],
      queries: ({ records }) => {
        return {
          list: async (options: { workspace?: string } = {}) => {
            return (await records.list(options)).map((row) => {
              return NoteParsers.fromDBReadToModelRead(row);
            });
          },
        };
      },
      mutations: ({ records }) => {
        return {
          clear: () => {
            return records.clear();
          },
          change: (options: { id: string; data: Partial<NoteRow> }) => {
            return records.update(options);
          },
        };
      },
    },
    store,
  );
}

describe("createLocalCrudClient", () => {
  let profiles: InMemoryLocalProfiles;
  let fileStore: InMemoryFileStore;
  let client: ReturnType<typeof _createNoteClient>;
  let other: ReturnType<typeof _createNoteClient>;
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
    client = _createNoteClient(profiles.openStore(ANA, fileStore));
    other = _createNoteClient(profiles.openStore(BEN, fileStore));
  });

  it("A local write never reaches the queue", async () => {
    await client.insert({ data: _createNote() });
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
    await client.insert({ data: _createNote() });

    expect(await other.list()).toEqual([]);
    expect(await other.getAll()).toEqual([]);
    expect(await other.getById({ id: NOTE_ID })).toBeUndefined();
    expect(await client.list()).toEqual([_createNote()]);
  });

  it("refuses a record that names another person", async () => {
    await expect(
      client.insert({ data: _createNote({ userId: BEN.person }) }),
    ).rejects.toMatchObject({ code: "wrong_person" });
    expect(profiles.allRecords()).toEqual([]);
  });

  it("changes nothing when an update names another person's record", async () => {
    await client.insert({ data: _createNote() });

    await expect(
      other.change({ id: NOTE_ID, data: { text: "stolen" } }),
    ).resolves.toBeUndefined();
    expect(await client.getById({ id: NOTE_ID })).toEqual(_createNote());
  });

  it("lists nothing and refuses writes while nobody is signed in", async () => {
    await client.insert({ data: _createNote() });
    const nobody = _createNoteClient(
      profiles.openStore({ project: PROJECT, person: undefined }),
    );

    expect(await nobody.list()).toEqual([]);
    expect(await nobody.getCount({})).toBe(0);
    await expect(
      nobody.insert({ data: _createNote({ id: SECOND_NOTE_ID }) }),
    ).rejects.toMatchObject({ code: "no_person" });
  });

  it("clears one person's records in every workspace", async () => {
    await client.bulkInsert({
      data: [
        _createNote(),
        _createNote({ id: SECOND_NOTE_ID, workspaceId: WORKSPACE_B }),
      ],
    });
    await other.insert({ data: _createNote({ userId: BEN.person }) });

    await client.clear();

    expect(await client.list()).toEqual([]);
    expect(await other.list()).toHaveLength(1);
  });

  it("deletes a workspace's records with the workspace", async () => {
    await client.bulkInsert({
      data: [
        _createNote(),
        _createNote({ id: SECOND_NOTE_ID, workspaceId: WORKSPACE_B }),
      ],
    });

    profiles.removeWorkspace(ANA, WORKSPACE_A);

    expect((await client.list()).map(prop("id"))).toEqual([SECOND_NOTE_ID]);
  });

  it("keeps its records when the store is opened again", async () => {
    await client.insert({ data: _createNote() });

    const reopened = _createNoteClient(profiles.openStore(ANA, fileStore));

    expect(await reopened.getById({ id: NOTE_ID })).toEqual(_createNote());
  });

  it("applies overlapping changes to one record in the order requested", async () => {
    await client.insert({ data: _createNote() });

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
      data: _createNote({ attachment: new Blob(["file"]) }),
    });
    const clearing = client.clear();
    await Promise.all([adding, clearing]);

    expect(await client.list()).toEqual([]);
    expect(fileStore.ids()).toEqual([]);
  });

  it("keeps a record that was requested after the clear", async () => {
    await client.insert({
      data: _createNote({ attachment: new Blob(["file"]) }),
    });
    const clearing = client.clear();
    const adding = client.insert({ data: _createNote({ id: SECOND_NOTE_ID }) });
    const replacing = client.insert({ data: _createNote({ text: "new" }) });
    await Promise.all([clearing, adding, replacing]);

    expect(await client.list()).toEqual([
      _createNote({ text: "new" }),
      _createNote({ id: SECOND_NOTE_ID }),
    ]);
  });

  it("does not bring back a record that another window deletes during a change", async () => {
    await client.insert({ data: _createNote() });
    const store = profiles.openStore(ANA, fileStore);
    const slow = _createNoteClient({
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
    const failingClient = _createNoteClient(failing.store);
    await failingClient.insert({ data: _createNote() });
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
    await client.insert({ data: _createNote() });

    await expect(
      client.insert({ data: _createNote({ text: "again" }) }),
    ).rejects.toMatchObject({ code: "already_exists" });
    await client.insert({ data: _createNote({ text: "again" }), upsert: true });

    expect(await client.getById({ id: NOTE_ID })).toMatchObject({
      text: "again",
    });
  });

  it("drops the columns that a replacing record does not have", async () => {
    await client.insert({
      data: _createNote({ title: "old", attachment: new Blob(["old"]) }),
    });

    await client.insert({ data: _createNote(), upsert: true });

    expect(await client.getById({ id: NOTE_ID })).toEqual(_createNote());
    expect(fileStore.ids()).toEqual([]);
  });

  it("filters, orders and pages the person's rows", async () => {
    await client.bulkInsert({
      data: [
        _createNote({ id: "1", text: "b" }),
        _createNote({ id: "2", text: "a" }),
        _createNote({ id: "3", text: "c", workspaceId: WORKSPACE_B }),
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

  describe("byte fields", () => {
    const attachment = new Blob(["secret-bytes"]);

    it("keeps a file ID in the record and returns the bytes", async () => {
      await client.insert({ data: _createNote({ attachment }) });

      const [fileId] = fileStore.ids();
      expect(profiles.allRecords()[0]?.value).toMatchObject({
        attachment: fileId,
      });
      expect(profiles.storedText()).not.toContain("secret-bytes");
      expect((await client.getById({ id: NOTE_ID }))?.attachment).toBe(
        attachment,
      );
    });

    it("leaves the file alone when another column changes", async () => {
      await client.insert({ data: _createNote({ attachment }) });
      const before = fileStore.ids();

      await client.update({ id: NOTE_ID, data: { text: "changed" } });

      expect(fileStore.ids()).toEqual(before);
    });

    it("deletes the file that a change, a delete or a clear leaves behind", async () => {
      await client.insert({ data: _createNote({ attachment }) });
      await client.change({ id: NOTE_ID, data: { attachment: undefined } });
      expect(fileStore.ids()).toEqual([]);

      await client.update({ id: NOTE_ID, data: { attachment } });
      await client.delete({ id: NOTE_ID });
      expect(fileStore.ids()).toEqual([]);

      await client.insert({ data: _createNote({ attachment }) });
      await client.clear();
      expect(fileStore.ids()).toEqual([]);
    });

    it("keeps the old file and drops the new one when the write fails", async () => {
      const failing = InMemoryLocalProfiles.createFailingStore(
        profiles.openStore(ANA, fileStore),
      );
      const failingClient = _createNoteClient(failing.store);
      await failingClient.insert({ data: _createNote({ attachment }) });
      const before = fileStore.ids();
      failing.failNextWrite();

      await expect(
        failingClient.update({
          id: NOTE_ID,
          data: { attachment: new Blob(["new"]) },
        }),
      ).rejects.toThrow("write failed");

      expect(fileStore.ids()).toEqual(before);
    });

    it("leaves no file behind when the second file of a record fails", async () => {
      const { put } = fileStore.files;
      vi.spyOn(fileStore.files, "put")
        .mockImplementationOnce(put)
        .mockRejectedValueOnce(new Error("disk full"));

      await expect(
        client.insert({
          data: _createNote({ attachment, thumbnail: new Blob(["small"]) }),
        }),
      ).rejects.toThrow("disk full");

      expect(fileStore.ids()).toEqual([]);
      expect(profiles.allRecords()).toEqual([]);
    });

    it("reports a saved change as saved when the old file cannot be deleted", async () => {
      await client.insert({ data: _createNote({ attachment }) });
      vi.spyOn(fileStore.files, "remove").mockRejectedValueOnce(
        new Error("file busy"),
      );

      await expect(
        client.change({
          id: NOTE_ID,
          data: { text: "changed", attachment: undefined },
        }),
      ).resolves.toMatchObject({ text: "changed" });
    });

    it("reports a saved change as saved when a kept file cannot be read", async () => {
      await client.insert({ data: _createNote({ attachment }) });
      vi.spyOn(fileStore.files, "get").mockRejectedValueOnce(
        new Error("file busy"),
      );

      await expect(
        client.update({ id: NOTE_ID, data: { text: "changed" } }),
      ).resolves.toMatchObject({ text: "changed", attachment: undefined });
      expect((await client.getById({ id: NOTE_ID }))?.attachment).toBe(
        attachment,
      );
    });

    it("finishes a failed delete when it is asked again", async () => {
      await client.insert({ data: _createNote({ attachment }) });
      vi.spyOn(fileStore.files, "remove").mockRejectedValueOnce(
        new Error("file busy"),
      );

      await expect(client.delete({ id: NOTE_ID })).rejects.toThrow("file busy");
      await client.delete({ id: NOTE_ID });

      expect(fileStore.ids()).toEqual([]);
      expect(profiles.allRecords()).toEqual([]);
    });

    it("clears the other records when one fails, and that one when asked again", async () => {
      await client.bulkInsert({
        data: [
          _createNote({ attachment }),
          _createNote({ id: SECOND_NOTE_ID, attachment: new Blob(["b"]) }),
        ],
      });
      vi.spyOn(fileStore.files, "remove").mockRejectedValueOnce(
        new Error("file busy"),
      );

      await expect(client.clear()).rejects.toThrow("file busy");
      expect((await client.list()).map(prop("id"))).toEqual([NOTE_ID]);
      await client.clear();

      expect(fileStore.ids()).toEqual([]);
      expect(profiles.allRecords()).toEqual([]);
    });

    it("is refused by a store that has nowhere to put bytes", async () => {
      const bare = _createNoteClient(profiles.openStore(ANA));

      await expect(
        bare.insert({ data: _createNote({ attachment }) }),
      ).rejects.toMatchObject({ code: "bytes_refused" });
    });
  });

  it("uses one owner for the whole of a change", async () => {
    await client.insert({ data: _createNote() });
    const store = profiles.openStore(ANA);
    const update = vi.fn(store.update);
    let owner: LocalStore["owner"] = ANA;
    const live = _createNoteClient({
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
