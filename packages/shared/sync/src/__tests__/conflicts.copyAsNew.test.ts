import { beginIntention, makeObjectFromEntries } from "@avandar/utils";
import { discoverStandardClients } from "@sync/src/__tests__/standardCases.fixtures.ts";
import { StandardCasesHost } from "@sync/src/__tests__/StandardCasesHost.ts";
import {
  TEST_AUTHOR_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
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
import type { RefusedDraft } from "@sync/src/conflicts.types.ts";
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

function _makeVersion({
  label,
  overrides = {},
}: Readonly<{ label: SyncRow; overrides?: SyncRow }>): SyncRow {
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

async function _readLabel(id: unknown): Promise<SyncRow | undefined> {
  return host.client("chart_labels").getById({ id: String(id) });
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
    const copy = await _readLabel(copyId);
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
    expect(await _readLabel(copyId)).toMatchObject({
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
    const kept = _makeVersion({
      label,
      overrides: {
        field_name: "$row",
        value: label,
        deletion_id: DELETION_ID,
      },
    });
    const draft = getDraftFromKeptRecord(kept);
    const copyId = await host.conflicts.copyAsNew({
      ...draft!,
      intention: beginIntention(),
    });
    expect(copyId).not.toBe(label.id);
    expect(await _readLabel(copyId)).toMatchObject({ text: "North" });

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
