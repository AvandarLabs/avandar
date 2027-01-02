import { makeObjectFromEntries } from "@avandar/utils";
import { discoverStandardClients } from "@sync/src/__tests__/standardCases.fixtures.ts";
import { StandardCasesHost } from "@sync/src/__tests__/StandardCasesHost.ts";
import {
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import type { StandardHostControls } from "@sync/src/__tests__/StandardCasesHost.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { RefusedDraft } from "@sync/src/conflicts/conflicts.types.ts";
import type { Catalog } from "@sync/src/register/register.types.ts";

/** The ID of a proven deletion. */
export const DELETION_ID = "7e1e7ed0-0000-4000-8000-000000000001";

type Host = StandardHostControls & { close: () => Promise<void> };

/** The catalog and the host of the test that runs now. */
type ConflictTest = Readonly<{ catalog: Catalog; host: Host }>;

/** Opens a new host for each test. Read it only inside a test or a hook. */
export function setUpConflictTest(): ConflictTest {
  let catalog: Catalog;
  let host: Host;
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
  return {
    get catalog() {
      return catalog;
    },
    get host() {
      return host;
    },
  };
}

/** Makes a stored label. */
export function makeLabel(overrides: SyncRow = {}): SyncRow {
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

/** Makes a kept version of a label. */
export function makeVersion({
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
async function _edit({
  host,
  changes,
}: Readonly<{
  host: Host;
  changes: ReadonlyArray<{ label: SyncRow; data: SyncRow }>;
}>): Promise<string> {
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
export async function refuseEdit(
  options: Readonly<{
    host: Host;
    labels: readonly SyncRow[];
    reply: Readonly<Record<string, unknown>>;
  }>,
): Promise<RefusedDraft[]> {
  const { host, labels, reply } = options;
  expect((await host.snapshot({ chart_labels: [...labels] })).error).toBeNull();
  const operationId = await _edit({
    host,
    changes: labels.map((label, index) => {
      return { label, data: { text: `Mine ${index}` } };
    }),
  });
  const answer = await host.send({ operationId, status: "refused", ...reply });
  expect(answer.error).toBeNull();
  return host.refusedDrafts(operationId);
}

/** Reads a label from the local store. */
export async function readLabel({
  host,
  id,
}: Readonly<{ host: Host; id: unknown }>): Promise<SyncRow | undefined> {
  return host.client("chart_labels").getById({ id: String(id) });
}

/** The changes of every edit that waits to be sent. */
export async function getWaitingChanges(
  host: Host,
): Promise<Array<{ data: SyncRow }>> {
  return (await host.operations())
    .filter(({ state }) => {
      return state === "waiting";
    })
    .flatMap(({ requestBytes }) => {
      return JSON.parse(Buffer.from(requestBytes).toString()).changes;
    });
}
