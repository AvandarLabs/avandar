import {
  beginIntention,
  makeObjectFromEntries,
  prop,
  propEq,
} from "@avandar/utils";
import { discoverStandardClients } from "@sync/src/__tests__/standardCases.fixtures.ts";
import { StandardCasesHost } from "@sync/src/__tests__/StandardCasesHost.ts";
import {
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { SyncBindError } from "@sync/src/bindCrud/SyncBindError.ts";
import { getDraftFromKeptRecord } from "@sync/src/conflicts.ts";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { StandardHostControls } from "@sync/src/__tests__/StandardCasesHost.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type {
  RefusedAction,
  RefusedDraft,
} from "@sync/src/conflicts.ts";
import type { Catalog } from "@sync/src/register/register.types.ts";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        throw new Error("Discovery must not open a session");
      },
    },
  };
});

const DELETION_ID = "7e1e7ed0-0000-4000-8000-000000000001";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/;

let catalog: Catalog;
let host: StandardHostControls & { close: () => Promise<void> };

beforeAll(() => {
  vi.stubEnv("MODE", "sync-collect");
  catalog = discoverStandardClients();
  StandardCasesHost.build();
}, 300_000);
afterAll(() => {
  vi.unstubAllEnvs();
});
beforeEach(async () => {
  host = await StandardCasesHost.open(catalog);
});
afterEach(async () => {
  await host.close();
});

function _makeLabel(overrides: SyncRow = {}): SyncRow {
  return {
    id: crypto.randomUUID(),
    workspace_id: TEST_WORKSPACE_ID,
    folder_id: TEST_INDIVIDUAL_ID,
    text: "North",
    slug: "north",
    author_id: "0a000000-0000-4000-8000-00000000000a",
    created_at: "2026-01-01T00:00:00.000000Z",
    ...overrides,
  };
}

function _makeVersion(label: SyncRow, overrides: SyncRow = {}): SyncRow {
  return {
    id: crypto.randomUUID(),
    workspace_id: TEST_WORKSPACE_ID,
    table_id: "chart_labels",
    row_id: label.id,
    field_name: "text",
    value: "Kept",
    deletion_id: null,
    reviewed_at: null,
    ...overrides,
  };
}

/** Saves changes of labels together, as one edit that waits to be sent. */
async function _edit(
  changes: ReadonlyArray<{ label: SyncRow; data: SyncRow }>,
): Promise<string> {
  const operationId = crypto.randomUUID();
  await host.command({
    kind: "request",
    request: {
      operationId,
      workspaceId: TEST_WORKSPACE_ID,
      changes: changes.map(({ label, data }) => {
        return {
          table: "chart_labels",
          key: label.id,
          kind: "update",
          data,
          from: makeObjectFromEntries(
            Object.keys(data).map((column) => {
              return [column, label[column]] as const;
            }),
          ),
        };
      }),
    },
  });
  return operationId;
}

/** Downloads labels, edits them together and refuses that edit. */
async function _refuse(
  options: Readonly<{
    labels: readonly SyncRow[];
    reply: Readonly<Record<string, unknown>>;
  }>,
): Promise<RefusedDraft[]> {
  const { labels, reply } = options;
  expect((await host.snapshot({ chart_labels: [...labels] })).error).toBeNull();
  const operationId = await _edit(
    labels.map((label, index) => {
      return { label, data: { text: `Mine ${index}` } };
    }),
  );
  const answer = await host.send({ operationId, status: "refused", ...reply });
  expect(answer.error).toBeNull();
  return host.refusedDrafts(operationId);
}

async function _readLabel(
  label: Readonly<{ id?: unknown }>,
): Promise<SyncRow | undefined> {
  return host.client("chart_labels").getById({ id: String(label.id) });
}

/** The changes of every edit that waits to be sent. */
async function _waitingChanges(): Promise<unknown[]> {
  return (await host.operations())
    .filter(({ state }) => {
      return state === "waiting";
    })
    .flatMap(({ requestBytes }) => {
      return JSON.parse(Buffer.from(requestBytes).toString()).changes;
    });
}

describe("a refused edit", () => {
  const refusedActions = async (
    reply: Readonly<Record<string, unknown>> = { reason: "forbidden" },
  ): Promise<RefusedAction[]> => {
    const drafts = await _refuse({ labels: [_makeLabel()], reply });
    expect(drafts.map(prop("data"))).toEqual([{ text: "Mine 0" }]);
    return drafts.flatMap(host.conflicts.getRefusedActions);
  };

  it("An ordinary refusal keeps text without a copy action", async () => {
    expect(await refusedActions()).not.toContain("saveAsCopy");
  });

  it("keeps the text of a record that the person can read but not change", async () => {
    expect(await refusedActions({ reason: "unavailable", change: 0 })).toEqual([
      "applyAgain",
    ]);
  });

  it("offers a correction of a create, because there is no record to update", async () => {
    expect((await host.snapshot()).error).toBeNull();
    const row = await host.seed(
      catalog.tables.find(propEq("name", "chart_labels"))!,
    );
    const { operationId } = (await host.operations())[0]!;
    await host.send({ operationId, status: "refused", reason: "conflict" });
    const drafts = await host.refusedDrafts(operationId);
    expect(drafts).toMatchObject([
      { kind: "insert", key: row.id, data: { text: "North" } },
    ]);
    expect(drafts.flatMap(host.conflicts.getRefusedActions)).toEqual(["correct"]);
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
      _makeLabel({ slug: "deleted" }),
      _makeLabel({ slug: "other" }),
    ];
    const drafts = await _refuse({
      labels: [deleted, other],
      reply: {
        reason: "deleted",
        change: 0,
        missing: [{ change: 0, reason: "deleted" }],
      },
    });
    expect(drafts.map(host.conflicts.getRefusedActions)).toEqual([
      ["saveAsCopy"],
      ["applyAgain"],
    ]);
    // Without a click nothing is sent again.
    expect(await _waitingChanges()).toEqual([]);

    const copyId = await host.conflicts.copyAsNew({
      ...drafts[0]!,
      intention: beginIntention(),
    });
    const current = (await _readLabel(other))!;
    expect(current.text).toBe("North");
    await host
      .client("chart_labels")
      .update({ from: current, data: drafts[1]!.data });

    expect(await _waitingChanges()).toMatchObject([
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

describe("copyAsNew", () => {
  const deletedReply = {
    reason: "deleted",
    change: 0,
    missing: [{ change: 0, reason: "deleted" }],
  };

  it("saves the whole deleted record under a new ID, without its link and author", async () => {
    const label = _makeLabel();
    const [draft] = await _refuse({ labels: [label], reply: deletedReply });
    const intention = beginIntention();
    const copyId = await host.conflicts.copyAsNew({ ...draft!, intention });

    expect(copyId).toBe(intention.recordId);
    expect(copyId).toMatch(UUID_PATTERN);
    expect(copyId).not.toBe(label.id);
    const copy = await _readLabel({ id: copyId });
    expect(copy).toMatchObject({
      workspace_id: TEST_WORKSPACE_ID,
      folder_id: TEST_INDIVIDUAL_ID,
      text: "Mine 0",
      slug: null,
      author_id: TEST_AUTHOR_ID,
    });
    expect(copy?.created_at).not.toBe(label.created_at);
    const [change] = (await _waitingChanges()) as Array<{ data: SyncRow }>;
    expect(change!.data).not.toHaveProperty("slug");
  });

  it("makes one copy when the same click is repeated", async () => {
    const [draft] = await _refuse({
      labels: [_makeLabel()],
      reply: deletedReply,
    });
    const copy = { ...draft!, intention: beginIntention() };
    const copyId = await host.conflicts.copyAsNew(copy);
    await host.conflicts.copyAsNew(copy);
    expect(await _waitingChanges()).toMatchObject([{ key: copyId }]);
  });

  it("adds the values that the app gives to a new record", async () => {
    const [draft] = await _refuse({
      labels: [_makeLabel()],
      reply: deletedReply,
    });
    const folderId = crypto.randomUUID();
    const conflicts = host.makeConflicts({
      getNewRecordValues: async () => {
        return { folder_id: folderId };
      },
    });
    const copyId = await conflicts.copyAsNew({
      ...draft!,
      intention: beginIntention(),
    });
    expect(await _readLabel({ id: copyId })).toMatchObject({
      folder_id: folderId,
    });
  });

  it("refuses a record without proof of its deletion", async () => {
    const [draft] = await _refuse({
      labels: [_makeLabel()],
      reply: { reason: "forbidden" },
    });
    await expect(
      host.conflicts.copyAsNew({ ...draft!, intention: beginIntention() }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await _waitingChanges()).toEqual([]);
  });

  it("refuses a deleted record of a table that is not on the list", async () => {
    const [draft] = await _refuse({
      labels: [_makeLabel()],
      reply: deletedReply,
    });
    expect(draft!.deletedRecord).not.toBeNull();
    const conflicts = host.makeConflicts({ copyableTables: ["chart_folders"] });
    expect(conflicts.getRefusedActions(draft!)).toEqual([]);
    await expect(
      conflicts.copyAsNew({ ...draft!, intention: beginIntention() }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await _waitingChanges()).toEqual([]);
  });

  it("copies a kept record only when its version names the deletion", async () => {
    const label = _makeLabel();
    const kept = _makeVersion(label, {
      field_name: "$row",
      value: label,
      deletion_id: DELETION_ID,
    });
    const draft = getDraftFromKeptRecord(kept);
    const copyId = await host.conflicts.copyAsNew({
      ...draft!,
      intention: beginIntention(),
    });
    expect(copyId).not.toBe(label.id);
    expect(await _readLabel({ id: copyId })).toMatchObject({ text: "North" });

    expect(getDraftFromKeptRecord({ ...kept, deletion_id: null })).toBe(
      undefined,
    );
    expect(
      getDraftFromKeptRecord({
        ...kept,
        field_name: "children:chart_labels:0",
        value: [label],
      }),
    ).toBe(undefined);
  });
});

describe("restore", () => {
  /** Downloads a label with one kept version and returns both. */
  async function _keep(
    overrides: SyncRow = {},
    labelOverrides: SyncRow = {},
  ): Promise<{ label: SyncRow; versionId: string }> {
    const label = _makeLabel(labelOverrides);
    const version = _makeVersion(label, overrides);
    const pulled = await host.snapshot({
      chart_labels: [label],
      sync_replaced_versions: [version],
    });
    expect(pulled.error).toBeNull();
    return { label, versionId: String(version.id) };
  }

  it("names the value that the person saw and keeps a later one findable", async () => {
    const { label, versionId } = await _keep();
    const shown = (await host.conflicts.getRecord(versionId))!;
    expect(shown).toEqual(label);
    const later = { ...label, text: "Later", slug: "later" };
    await host.snapshot({
      chart_labels: [later],
      sync_replaced_versions: [_makeVersion(label, { id: versionId })],
    });

    await host.conflicts.restore({ versionId, from: shown });

    expect(await _readLabel(label)).toEqual({ ...later, text: "Kept" });
    expect(await _waitingChanges()).toEqual([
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
    const { label, versionId } = await _keep(overrides);
    await expect(
      host.conflicts.restore({ versionId, from: label }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(await _readLabel(label)).toEqual(label);
    expect(await _waitingChanges()).toEqual([]);
  });

  it("refuses another record than the one of the version", async () => {
    const { versionId } = await _keep();
    await expect(
      host.conflicts.restore({ versionId, from: _makeLabel() }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await _waitingChanges()).toEqual([]);
  });

  it("refuses a version that the person cannot read", async () => {
    await expect(
      host.conflicts.restore({
        versionId: crypto.randomUUID(),
        from: _makeLabel(),
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await _waitingChanges()).toEqual([]);
  });

  it("sends nothing if the record is gone at the click", async () => {
    const { label, versionId } = await _keep();
    const from = (await host.conflicts.getRecord(versionId))!;
    await host.snapshot({
      sync_replaced_versions: [_makeVersion(label, { id: versionId })],
    });
    expect(await host.conflicts.getRecord(versionId)).toBeUndefined();
    await expect(
      host.conflicts.restore({ versionId, from }),
    ).rejects.toBeInstanceOf(SyncBindError);
    expect(await _waitingChanges()).toEqual([]);
  });

  it("shows no record for a version that is not there or names a deletion", async () => {
    expect(
      await host.conflicts.getRecord(crypto.randomUUID()),
    ).toBeUndefined();
    const { versionId } = await _keep({ deletion_id: DELETION_ID });
    expect(await host.conflicts.getRecord(versionId)).toBeUndefined();
  });
});
