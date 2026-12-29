import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTestClient,
  DATASET_ID,
  FICTION,
  makeDbRow,
  MANUAL_ROW,
  MODELS,
  R0,
  R1,
  R2,
  R3,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const OTHER_DATASET_ID =
  "c2400009-0000-4000-8000-000000000009" as Dataset.Id;

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each([
  { mode: "web", desktop: false },
  { mode: "desktop", desktop: true },
])("GeocodedAddressClient page validation ($mode)", ({ desktop }) => {
  it("resolves an empty array on a successful empty first page", async () => {
    const harness = createTestClient({ desktop, pages: [[]], pageSize: 2 });
    await expect(harness.readAll()).resolves.toEqual([]);
    expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(1);
  });

  it.each([
    { label: "null on page 1", pages: [null], expectedCalls: 1 },
    { label: "object on page 1", pages: [{ id: R0.id }], expectedCalls: 1 },
    { label: "null on page 2", pages: [[R0, R1], null], expectedCalls: 2 },
    {
      label: "string on page 2",
      pages: [[R0, R1], "bad"],
      expectedCalls: 2,
    },
  ])(
    "rejects non-array page ($label) without exposing prior rows",
    async ({ pages, expectedCalls }) => {
      const harness = createTestClient({ desktop, pages, pageSize: 2 });
      await expect(harness.readAll()).rejects.toThrow(
        "Failed to read found locations: expected array response",
      );
      expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(
        expectedCalls,
      );
    },
  );

  it.each([
    { label: "page 1", pages: [[R0, R1, R2]], expectedCalls: 1 },
    {
      label: "page 2",
      pages: [
        [R0, R1],
        [R2, R3, makeDbRow("c2700005-0000-4000-8000-000000000005")],
      ],
      expectedCalls: 2,
    },
  ])(
    "rejects an oversized page on $label without returning a prefix",
    async ({ pages, expectedCalls }) => {
      const harness = createTestClient({ desktop, pages, pageSize: 2 });
      await expect(harness.readAll()).rejects.toThrow(
        /exceeded requested page size/i,
      );
      expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(
        expectedCalls,
      );
    },
  );

  it("rejects a malformed row with PII markers without leaking markers", async () => {
    const spies = spyConsole();
    const damagedRow = {
      ...MANUAL_ROW,
      created_at: `not-a-date ${FICTION.addressText}`,
      matched_label: FICTION.matchedLabel,
    };
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], [damagedRow]],
      pageSize: 2,
    });

    const thrown = await harness.client
      .withLogger()
      .getAllByDatasetId({ datasetId: DATASET_ID })
      .catch((error: unknown) => {
        return error;
      });

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).not.toContain(FICTION.addressText);
    spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
  });

  it("rejects a non-object raw row on page 2", async () => {
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], [null]],
      pageSize: 2,
    });
    await expect(harness.readAll()).rejects.toThrow(/malformed/i);
  });

  it.each([
    {
      label: "foreign dataset_id on page 1",
      pages: [[{ ...R0, dataset_id: OTHER_DATASET_ID }]],
    },
    {
      label: "foreign dataset_id on page 2",
      pages: [[R0, R1], [{ ...R2, dataset_id: OTHER_DATASET_ID }]],
    },
    {
      label: "uppercase non-canonical row id",
      pages: [[{ ...R0, id: R0.id.toUpperCase() }]],
    },
    {
      label: "uppercase non-canonical dataset_id",
      pages: [[{ ...R0, dataset_id: R0.dataset_id.toUpperCase() }]],
    },
    {
      label: "uppercase non-canonical workspace_id",
      pages: [[{ ...R0, workspace_id: R0.workspace_id.toUpperCase() }]],
    },
  ])("rejects $label", async ({ pages }) => {
    const harness = createTestClient({ desktop, pages, pageSize: 2 });
    await expect(harness.readAll()).rejects.toThrow(Error);
  });

  it.each([
    {
      label: "changed latitude on boundary row",
      boundary: { ...R1, latitude: 12.3456 },
    },
    {
      label: "changed address_key on boundary row",
      boundary: { ...R1, address_key: "other boundary key" },
    },
    {
      label: "changed updated_at on boundary row",
      boundary: { ...R1, updated_at: "2026-12-21T10:00:00+00:00" },
    },
    {
      label: "changed matched_label on boundary row",
      boundary: { ...R1, matched_label: FICTION.matchedLabel },
    },
  ])(
    "rejects a conflicting boundary payload ($label) without leaking markers",
    async ({ boundary }) => {
      const spies = spyConsole();
      const harness = createTestClient({
        desktop,
        pages: [
          [R0, R1],
          [boundary, R2],
          [],
        ],
        pageSize: 2,
      });

      const thrown = await harness.client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });

      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toMatch(/boundary/i);
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each([
    {
      label: "within page 1",
      pages: [[R0, { ...R1, address_key: R0.address_key }]],
    },
    {
      label: "within page 2",
      pages: [
        [R0, R1],
        [R2, { ...R3, address_key: R2.address_key }],
      ],
    },
    {
      label: "across non-adjacent pages 1 and 3",
      pages: [
        [R0, R1],
        [R2, R3],
        [
          {
            ...makeDbRow("c2700005-0000-4000-8000-000000000005"),
            address_key: R0.address_key,
          },
        ],
      ],
    },
    {
      label: "matching boundary row key under a different ID on page 2",
      pages: [
        [R0, R1],
        [R1, { ...R2, address_key: R1.address_key }],
      ],
    },
  ])(
    "rejects with exact duplicate key message when a key repeats $label",
    async ({ pages }) => {
      const harness = createTestClient({ desktop, pages, pageSize: 2 });
      await expect(harness.readAll()).rejects.toThrow(
        /^Found location rows contain duplicate address keys$/,
      );
    },
  );

  it("rejects second-page transport failure without exposing page 1 rows", async () => {
    const pageTwoError = new Error("second page failed");
    const harness = createTestClient({
      desktop,
      onPage: (lastId) => {
        if (lastId === undefined) {
          return [R0, R1];
        }
        throw pageTwoError;
      },
      pageSize: 2,
    });

    await expect(harness.readAll()).rejects.toThrow(
      desktop ? "second page failed" : "Failed to read found locations",
    );
    expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(2);
  });

  it("keeps desktop traversal pinned to desktop if isDesktop flips to web mid-read", async () => {
    if (!desktop) {
      return;
    }
    let pageCount = 0;
    const harness = createTestClient({
      desktop: true,
      onPage: () => {
        pageCount += 1;
        if (pageCount === 1) {
          harness.setDesktop(false);
          return [R0, R1];
        }
        return [R2];
      },
      pageSize: 2,
    });

    await expect(harness.readAll()).resolves.toEqual(MODELS.slice(0, 3));
    expect(harness.sqliteCalls).toHaveLength(2);
    expect(harness.webQueries).toHaveLength(0);
  });
});
