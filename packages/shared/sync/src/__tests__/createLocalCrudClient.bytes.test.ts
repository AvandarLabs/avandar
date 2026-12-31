import { prop } from "@avandar/utils";
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";
import {
  ANA,
  NOTE_ID,
  SECOND_NOTE_ID,
  WORKSPACE_A,
  WORKSPACE_B,
  createNote,
  createNoteClient,
} from "@sync/src/__tests__/NoteClientFixtures.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InMemoryFileStore } from "@sync/src/__tests__/InMemoryLocalProfiles.ts";

describe("createLocalCrudClient byte fields", () => {
  let profiles: InMemoryLocalProfiles;
  let fileStore: InMemoryFileStore;
  let client: ReturnType<typeof createNoteClient>;

  beforeEach(() => {
    profiles = InMemoryLocalProfiles.create({
      workspaces: [WORKSPACE_A, WORKSPACE_B],
    });
    fileStore = InMemoryLocalProfiles.createFileStore();
    client = createNoteClient(profiles.openStore(ANA, fileStore));
  });

  const attachment = new Blob(["secret-bytes"]);

  it("keeps a file ID in the record and returns the bytes", async () => {
    await client.insert({ data: createNote({ attachment }) });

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
    await client.insert({ data: createNote({ attachment }) });
    const before = fileStore.ids();

    await client.update({ id: NOTE_ID, data: { text: "changed" } });

    expect(fileStore.ids()).toEqual(before);
  });

  it("deletes the file that a change, a delete or a clear leaves behind", async () => {
    await client.insert({ data: createNote({ attachment }) });
    await client.change({ id: NOTE_ID, data: { attachment: undefined } });
    expect(fileStore.ids()).toEqual([]);

    await client.update({ id: NOTE_ID, data: { attachment } });
    await client.delete({ id: NOTE_ID });
    expect(fileStore.ids()).toEqual([]);

    await client.insert({ data: createNote({ attachment }) });
    await client.clear();
    expect(fileStore.ids()).toEqual([]);
  });

  it("keeps the old file and drops the new one when the write fails", async () => {
    const failing = InMemoryLocalProfiles.createFailingStore(
      profiles.openStore(ANA, fileStore),
    );
    const failingClient = createNoteClient(failing.store);
    await failingClient.insert({ data: createNote({ attachment }) });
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
        data: createNote({ attachment, thumbnail: new Blob(["small"]) }),
      }),
    ).rejects.toThrow("disk full");

    expect(fileStore.ids()).toEqual([]);
    expect(profiles.allRecords()).toEqual([]);
  });

  it("reports a saved change as saved when the old file cannot be deleted", async () => {
    await client.insert({ data: createNote({ attachment }) });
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
    await client.insert({ data: createNote({ attachment }) });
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
    await client.insert({ data: createNote({ attachment }) });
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
        createNote({ attachment }),
        createNote({ id: SECOND_NOTE_ID, attachment: new Blob(["b"]) }),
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
    const bare = createNoteClient(profiles.openStore(ANA));

    await expect(
      bare.insert({ data: createNote({ attachment }) }),
    ).rejects.toMatchObject({ code: "bytes_refused" });
  });
});
