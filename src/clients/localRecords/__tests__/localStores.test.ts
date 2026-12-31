import "fake-indexeddb/auto";
import { noop, promiseMapSequential, prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import { createConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { LocalScope } from "@avandar/sync";

const DAY_MS = 24 * 60 * 60 * 1000;
const PREFIX = "ConsentAuditEntry/";
const USER_A = "aaaaaaaa-0000-4000-8000-000000000001" as User.Id;
const USER_B = "bbbbbbbb-0000-4000-8000-000000000001" as User.Id;
const A_1 = "a1000000-0000-4000-8000-000000000001" as ConsentAuditEntry.Id;
const A_2 = "a2000000-0000-4000-8000-000000000002" as ConsentAuditEntry.Id;
const B_1 = "b1000000-0000-4000-8000-000000000001" as ConsentAuditEntry.Id;
const B_2 = "b2000000-0000-4000-8000-000000000002" as ConsentAuditEntry.Id;
const DATASET_ID = "11111111-1111-4111-8111-111111111111" as DatasetId;

function _createEntry(
  overrides: Pick<ConsentAuditEntry.T, "id" | "userId"> &
    Partial<ConsentAuditEntry.T>,
): ConsentAuditEntry.T {
  return {
    workspaceId: "workspace-1",
    threadId: null,
    timestamp: Date.now(),
    decision: "approved",
    context: "user_message_text",
    mode: "clean",
    detectedPii: [],
    detectedBias: [],
    sourceColumn: null,
    valueCount: 0,
    contentLengthChars: null,
    warningShown: [],
    warningDismissed: [],
    suggestionUsed: null,
    patternLocale: "en",
    detectorVersion: "1.0.0",
    medicalTierTriggeredBy: null,
    typedConfirmationCorrect: null,
    ackTokenNonce: null,
    ...overrides,
  };
}

/** Two people with entries in the same two workspaces. */
const ENTRIES = [
  _createEntry({ id: A_1, userId: USER_A, workspaceId: "workspace-1" }),
  _createEntry({ id: A_2, userId: USER_A, workspaceId: "workspace-2" }),
  _createEntry({ id: B_1, userId: USER_B, workspaceId: "workspace-1" }),
  _createEntry({ id: B_2, userId: USER_B, workspaceId: "workspace-2" }),
];

function _createDataset(userId: User.Id): LocalDataset {
  return {
    datasetId: DATASET_ID,
    workspaceId: "22222222-2222-4222-8222-222222222222" as Workspace.Id,
    userId,
    parquetData: new Blob(["parquet"]),
    parseStatus: "ready",
    parseStartedAt: undefined,
    parseFailedReason: undefined,
    sourceBytes: new Blob(["source"]),
    sourceFileName: "sales.csv",
    sourceFileType: "csv",
    sourceFileSize: 6,
    lastSourceAccessedAt: 1_000,
    isSourcePinned: true,
    parseOptions: undefined,
  };
}

describe.each(LOCAL_STORE_HARNESSES)("local records on $name", (harness) => {
  const fetchSpy = vi.fn();

  const getScope = ({
    person,
    workspace,
  }: {
    person: string | undefined;
    workspace?: string;
  }): LocalScope => {
    return { ...harness.open(person).owner, workspace };
  };
  const listKeys = async ({
    person,
    workspace,
    prefix = PREFIX,
  }: {
    person: string | undefined;
    workspace?: string;
    prefix?: string;
  }): Promise<string[]> => {
    const records = await harness
      .open(person)
      .list(getScope({ person, workspace }), prefix);
    return records.map(prop("key"));
  };

  beforeEach(async () => {
    vi.stubGlobal("fetch", fetchSpy);
    await harness.reset();
    await harness.seed("ConsentAuditEntry", ENTRIES);
  });

  afterEach(() => {
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("lists each person's own records, in one workspace or in all", async () => {
    await expect(listKeys({ person: USER_A })).resolves.toEqual([
      `${PREFIX}${A_1}`,
      `${PREFIX}${A_2}`,
    ]);
    await expect(
      listKeys({ person: USER_B, workspace: "workspace-2" }),
    ).resolves.toEqual([`${PREFIX}${B_2}`]);
  });

  it("lists by prefix, in the order of the keys", async () => {
    await harness.seed("ConsentAuditEntry", [
      _createEntry({
        id: "a1000000-0000-4000-8000-000000000003" as ConsentAuditEntry.Id,
        userId: USER_A,
      }),
    ]);

    await expect(
      listKeys({ person: USER_A, prefix: `${PREFIX}a1` }),
    ).resolves.toEqual([
      `${PREFIX}${A_1}`,
      `${PREFIX}a1000000-0000-4000-8000-000000000003`,
    ]);
    await expect(
      listKeys({ person: USER_A, prefix: "ClarificationAuditEntry/" }),
    ).resolves.toEqual([]);
  });

  it("holds nothing and saves nothing while nobody is signed in", async () => {
    const store = harness.open(undefined);

    await expect(listKeys({ person: undefined })).resolves.toEqual([]);
    await expect(
      store.read(getScope({ person: undefined }), `${PREFIX}${A_1}`),
    ).resolves.toBeUndefined();
    await expect(
      store.write(getScope({ person: undefined }), `${PREFIX}new`, ENTRIES[0]),
    ).rejects.toMatchObject({ code: "no_person" });
    await expect(
      store.removeAll(getScope({ person: undefined }), PREFIX),
    ).rejects.toMatchObject({ code: "no_person" });
    await expect(harness.getRows("ConsentAuditEntry")).resolves.toHaveLength(4);
  });

  it("refuses a scope that names another person", async () => {
    const store = harness.open(USER_A);
    const otherScope = getScope({ person: USER_B, workspace: "workspace-1" });

    await expect(
      store.read(otherScope, `${PREFIX}${B_1}`),
    ).resolves.toBeUndefined();
    await expect(store.list(otherScope, PREFIX)).resolves.toEqual([]);
    await expect(
      store.write(otherScope, `${PREFIX}${B_1}`, ENTRIES[2]),
    ).rejects.toMatchObject({ code: "wrong_person" });
    await expect(
      store.remove(otherScope, `${PREFIX}${B_1}`),
    ).rejects.toMatchObject({ code: "wrong_person" });
    await expect(store.removeAll(otherScope, PREFIX)).rejects.toMatchObject({
      code: "wrong_person",
    });
    await expect(harness.getRows("ConsentAuditEntry")).resolves.toHaveLength(4);
  });

  it("clears one person's log in every workspace and keeps everybody else's", async () => {
    await createConsentAuditEntryClient(harness.open(USER_A)).clearConsentLog();

    await expect(listKeys({ person: USER_A })).resolves.toEqual([]);
    await expect(listKeys({ person: USER_B })).resolves.toEqual([
      `${PREFIX}${B_1}`,
      `${PREFIX}${B_2}`,
    ]);
  });

  it("fails for a workspace that is not on this computer only if the store knows them", async () => {
    const client = createConsentAuditEntryClient(harness.open(USER_A));
    const id = "a3000000-0000-4000-8000-000000000003" as ConsentAuditEntry.Id;
    const entry = _createEntry({
      id,
      userId: USER_A,
      workspaceId: "workspace-elsewhere",
    });

    const [listing, adding] = await Promise.allSettled([
      client.listConsentLog({ workspaceId: "workspace-elsewhere" }),
      client.insert({ data: entry }),
    ]);

    const refusal = {
      status: "rejected",
      reason: expect.objectContaining({ code: "unknown_workspace" }),
    };
    expect([listing, adding]).toEqual(
      harness.refusesUnknownWorkspaces
        ? [refusal, refusal]
        : [
            { status: "fulfilled", value: [] },
            { status: "fulfilled", value: entry },
          ],
    );
    expect(
      (await listKeys({ person: USER_A })).includes(`${PREFIX}${id}`),
    ).toBe(!harness.refusesUnknownWorkspaces);
  });

  it("refuses an update that moves a record to another workspace", async () => {
    const client = createConsentAuditEntryClient(harness.open(USER_A));

    await expect(
      client.update({ id: A_1, data: { workspaceId: "workspace-2" } }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    await client.update({
      id: A_1,
      data: { workspaceId: "workspace-1", decision: "cancelled" },
    });

    await expect(client.getById({ id: A_1 })).resolves.toMatchObject({
      workspaceId: "workspace-1",
      decision: "cancelled",
    });
  });

  it("stops listing a person's entries after 90 days", async () => {
    await harness.seed("ConsentAuditEntry", [
      _createEntry({
        id: "a9000000-0000-4000-8000-000000000009" as ConsentAuditEntry.Id,
        userId: USER_A,
        timestamp: Date.now() - 91 * DAY_MS,
      }),
    ]);

    const entries = await createConsentAuditEntryClient(
      harness.open(USER_A),
    ).listConsentLog();

    expect(entries.map(prop("id")).sort()).toEqual([A_1, A_2]);
  });

  it("returns the bytes of a dataset, and removes them with it", async () => {
    const client = createLocalDatasetClient(harness.open(USER_A));
    await client.insert({ data: _createDataset(USER_A) });

    const dataset = await client.getById({ id: DATASET_ID });
    await expect(dataset?.parquetData?.text()).resolves.toBe("parquet");
    await expect(dataset?.sourceBytes?.text()).resolves.toBe("source");

    await client.delete({ id: DATASET_ID });
    await expect(client.getById({ id: DATASET_ID })).resolves.toBeUndefined();
    await expect(harness.getRows("LocalDataset")).resolves.toEqual([]);
  });

  // Two clients have two queues, like two tabs on one database.
  describe("with a second tab open", () => {
    const openTabs = () => {
      return {
        first: createLocalDatasetClient(harness.open(USER_A)),
        second: createLocalDatasetClient(harness.open(USER_A)),
      };
    };

    it("keeps the data that one tab saves while the other changes the row", async () => {
      const { first, second } = openTabs();
      await first.insert({
        data: {
          ..._createDataset(USER_A),
          parquetData: undefined,
          parseStatus: "parsing",
        },
      });

      await Promise.all([
        first.update({
          id: DATASET_ID,
          data: { parquetData: new Blob(["parsed"]), parseStatus: "ready" },
        }),
        second.update({
          id: DATASET_ID,
          data: { lastSourceAccessedAt: 2_000 },
        }),
      ]);

      const dataset = await first.getById({ id: DATASET_ID });
      expect(dataset).toMatchObject({
        parseStatus: "ready",
        lastSourceAccessedAt: 2_000,
      });
      await expect(dataset?.parquetData?.text()).resolves.toBe("parsed");
    });

    // Each number of database reads before the delete starts it at another
    // moment of the change.
    it.each([0, 1, 2, 3, 4])(
      "does not bring back a row that one tab deletes %i reads into the other's change",
      async (readCount) => {
        const { first, second } = openTabs();
        await first.insert({ data: _createDataset(USER_A) });

        const changing = second
          .update({ id: DATASET_ID, data: { sourceFileName: "new.csv" } })
          .catch(noop);
        await promiseMapSequential(Array.from({ length: readCount }), () => {
          return harness.getRows("LocalDataset");
        });
        await first.delete({ id: DATASET_ID });
        await changing;

        await expect(harness.getRows("LocalDataset")).resolves.toEqual([]);
      },
    );

    it("adds a row once when both tabs add it", async () => {
      const { first, second } = openTabs();

      const results = await Promise.allSettled([
        first.insert({ data: _createDataset(USER_A) }),
        second.insert({
          data: { ..._createDataset(USER_A), sourceFileName: "late.csv" },
        }),
      ]);

      expect(results).toEqual([
        expect.objectContaining({ status: "fulfilled" }),
        {
          status: "rejected",
          reason: expect.objectContaining({ code: "already_exists" }),
        },
      ]);
      await expect(first.getById({ id: DATASET_ID })).resolves.toMatchObject({
        sourceFileName: "sales.csv",
      });
    });
  });

  it("applies changes to one record in the order they were made", async () => {
    const client = createLocalDatasetClient(harness.open(USER_A));
    await client.insert({ data: _createDataset(USER_A) });

    await Promise.all([
      client.update({ id: DATASET_ID, data: { parseStatus: "parsing" } }),
      client.update({ id: DATASET_ID, data: { sourceFileName: "new.csv" } }),
      client.update({ id: DATASET_ID, data: { parseStatus: "ready" } }),
    ]);

    await expect(client.getById({ id: DATASET_ID })).resolves.toMatchObject({
      parseStatus: "ready",
      sourceFileName: "new.csv",
    });
  });
});
