import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTestClient,
  DATASET_ID,
  makeSequentialDbRows,
  MODELS,
  R0,
  R1,
  R2,
  R3,
  SQL_FIRST,
  SQL_NEXT,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import {
  createGeocodedAddressClient,
  GeocodedAddressClient,
} from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createGeocodedAddressClient", () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1_001])(
    "throws upfront when pageSize is %s",
    (pageSize) => {
      expect(() => {
        return createGeocodedAddressClient({ pageSize });
      }).toThrow("pageSize must be an integer between 1 and 1000");
    },
  );

  it("accepts the maximum pageSize of 1000", async () => {
    const { readAll, webQueries } = createTestClient({
      pages: [[]],
      pageSize: 1_000,
    });
    expect(await readAll()).toEqual([]);
    expect(webQueries[0]).toContainEqual(["limit", 1_000]);
  });

  it("exposes only domain hooks and omits inherited CRUD methods", () => {
    "getById getOne getAll getPage getCount insert bulkInsert update delete bulkDelete"
      .split(" ")
      .forEach((methodName) => {
        const hookName = `use${methodName[0]!.toUpperCase()}${methodName.slice(1)}`;
        expect(methodName in GeocodedAddressClient).toBe(false);
        expect(hookName in GeocodedAddressClient).toBe(false);
      });
    expect([
      "useGetAllByDatasetId" in GeocodedAddressClient,
      "useSetManualLocation" in GeocodedAddressClient,
      "useClearManualLocation" in GeocodedAddressClient,
    ]).toEqual([true, true, true]);
    expect(
      GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: DATASET_ID,
      }),
    ).toEqual([
      "GeocodedAddressClient",
      "getAllByDatasetId",
      { datasetId: DATASET_ID },
    ]);
  });
});

describe.each([
  { mode: "web", desktop: false },
  { mode: "desktop", desktop: true },
])("GeocodedAddressClient.getAllByDatasetId ($mode)", ({ desktop }) => {
  it("returns no found locations from one count-free id-ordered query", async () => {
    const harness = createTestClient({ desktop, pages: [[]] });
    expect(await harness.readAll()).toEqual([]);
    if (desktop) {
      expect(harness.getDbClient).not.toHaveBeenCalled();
      expect(harness.sqliteCalls).toEqual([
        { sql: SQL_FIRST, params: [DATASET_ID, 500] },
      ]);
    } else {
      expect(harness.sqliteCalls).toHaveLength(0);
      expect(harness.webQueries).toEqual([
        [
          ["from", "datasets__geocoded_addresses"],
          ["select", "*"],
          ["eq", "dataset_id", DATASET_ID],
          ["order", "id", { ascending: true }],
          ["limit", 500],
          ["throwOnError"],
        ],
      ]);
    }
  });

  it("returns a single short page in one query", async () => {
    const harness = createTestClient({ desktop, pages: [[R0]], pageSize: 3 });
    expect(await harness.readAll()).toEqual([MODELS[0]]);
    expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(1);
  });

  it("returns every found location when the last page is shorter than pageSize", async () => {
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], [R2]],
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS.slice(0, 3));
    if (desktop) {
      expect(harness.sqliteCalls).toEqual([
        { sql: SQL_FIRST, params: [DATASET_ID, 2] },
        { sql: SQL_NEXT, params: [DATASET_ID, R1.id, 2] },
      ]);
    } else {
      expect(harness.webQueries[1]).toContainEqual(["gt", "id", R1.id]);
    }
  });

  it("stops on an empty final page after an exact pageSize multiple", async () => {
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], []],
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS.slice(0, 2));
    expect(desktop ? harness.sqliteCalls : harness.webQueries).toHaveLength(2);
  });

  it("deduplicates a single overlapping boundary row in insertion order", async () => {
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], [R1, R2], []],
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS.slice(0, 3));
  });

  it("does not skip rows when an already-read row is deleted mid-read", async () => {
    const store = [R0, R1, R2, R3];
    let pageCount = 0;
    const harness = createTestClient({
      desktop,
      onPage: (lastId) => {
        pageCount += 1;
        const slice = store
          .filter((row) => {
            return lastId === undefined || row.id > lastId;
          })
          .slice(0, 2);
        if (pageCount === 1) {
          store.shift();
        }
        return slice;
      },
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS);
  });

  it("includes rows inserted after the cursor mid-read", async () => {
    const store = [R0, R1, R2];
    let pageCount = 0;
    const harness = createTestClient({
      desktop,
      onPage: (lastId) => {
        pageCount += 1;
        const slice = store
          .filter((row) => {
            return lastId === undefined || row.id > lastId;
          })
          .slice(0, 2);
        if (pageCount === 1) {
          store.push(R3);
        }
        return slice;
      },
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS);
  });

  it("throws when a full-page cursor fails to advance", async () => {
    const harness = createTestClient({
      desktop,
      pages: [[R1], [R1]],
      pageSize: 1,
    });
    await expect(harness.readAll()).rejects.toThrow(
      "Found location pagination cursor did not advance",
    );
  });

  it.each([
    {
      label: "out-of-order rows within page 1",
      pages: [[R2, R0]],
      pageSize: 2,
    },
    {
      label: "out-of-order rows within page 2",
      pages: [
        [R0, R1],
        [R3, R2],
      ],
      pageSize: 2,
    },
    {
      label: "cross-page regression below lastId",
      pages: [
        [R0, R2],
        [R1, R3],
      ],
      pageSize: 2,
    },
    {
      label: "repeated page below lastId",
      pages: [
        [R0, R1],
        [R0, R1],
      ],
      pageSize: 2,
    },
    {
      label: "short-page out-of-order rows",
      pages: [[R1, R0]],
      pageSize: 5,
    },
    {
      label: "same-page duplicate IDs on a short page",
      pages: [[R1, R1]],
      pageSize: 5,
    },
    {
      label: "same-page duplicate IDs on a full page",
      pages: [[R1, R1]],
      pageSize: 2,
    },
  ])("throws on $label", async ({ pages, pageSize }) => {
    const harness = createTestClient({ desktop, pages, pageSize });
    await expect(harness.readAll()).rejects.toThrow(
      "Found location rows are not ordered by ID",
    );
  });

  it("rejects with a fixed error when a later page repeats an address key under a new ID", async () => {
    const duplicateKeyRow = {
      ...R2,
      address_key: R0.address_key,
      address_text: R0.address_text,
    };
    const harness = createTestClient({
      desktop,
      pages: [[R0, R1], [duplicateKeyRow]],
      pageSize: 2,
    });
    await expect(harness.readAll()).rejects.toThrow(
      /^Found location rows contain duplicate address keys$/,
    );
  });
});

describe("GeocodedAddressClient default pageSize and platform lifecycle", () => {
  it.each([
    {
      label: "data: null on the first page",
      pages: [null],
      expectedQueries: 1,
    },
    {
      label: "data: null on a later page after a full page",
      pages: [[R0, R1], null],
      expectedQueries: 2,
    },
    {
      label: "non-array data on a web page",
      pages: [{ id: R0.id }],
      expectedQueries: 1,
    },
  ])(
    "rejects web reads on $label without returning partial rows",
    async ({ pages, expectedQueries }) => {
      const harness = createTestClient({
        desktop: false,
        pages,
        pageSize: 2,
      });
      await expect(harness.readAll()).rejects.toThrow(
        "Failed to read found locations: expected array response",
      );
      expect(harness.webQueries).toHaveLength(expectedQueries);
    },
  );

  it("resolves genuine empty arrays on first and later web pages", async () => {
    const firstEmpty = createTestClient({
      desktop: false,
      pages: [[]],
      pageSize: 2,
    });
    expect(await firstEmpty.readAll()).toEqual([]);

    const laterEmpty = createTestClient({
      desktop: false,
      pages: [[R0, R1], []],
      pageSize: 2,
    });
    expect(await laterEmpty.readAll()).toEqual(MODELS.slice(0, 2));
  });

  it("uses the current isDesktop value on each consecutive read", async () => {
    const harness = createTestClient({ pages: [[R0], [R1]] });
    expect(await harness.readAll()).toEqual([MODELS[0]]);
    harness.setDesktop(true);
    expect(await harness.readAll()).toEqual([MODELS[1]]);
    expect([harness.webQueries.length, harness.sqliteCalls.length]).toEqual([
      1, 1,
    ]);
  });

  it("keeps one multi-page read on web when isDesktop flips mid-read", async () => {
    let pageCount = 0;
    const harness = createTestClient({
      desktop: false,
      onPage: () => {
        pageCount += 1;
        if (pageCount === 1) {
          harness.setDesktop(true);
          return [R0, R1];
        }
        return [R2];
      },
      pageSize: 2,
    });
    expect(await harness.readAll()).toEqual(MODELS.slice(0, 3));
    expect(harness.webQueries).toHaveLength(2);
    expect(harness.sqliteCalls).toHaveLength(0);
  });

  it.each([
    { rowCount: 499, expectedQueries: 1 },
    { rowCount: 500, expectedQueries: 2 },
    { rowCount: 501, expectedQueries: 2 },
    { rowCount: 10_000, expectedQueries: 21 },
  ])(
    "returns $rowCount found locations at default pageSize 500 in $expectedQueries count-free queries",
    async ({ rowCount, expectedQueries }) => {
      const store = makeSequentialDbRows(rowCount);
      let cursorIndex = 0;
      const harness = createTestClient({
        desktop: false,
        onPage: () => {
          const slice = store.slice(cursorIndex, cursorIndex + 500);
          cursorIndex += slice.length;
          return slice;
        },
      });
      const rows = await harness.readAll();
      expect(rows).toHaveLength(rowCount);
      expect([rows[0]?.id, rows.at(-1)?.id]).toEqual([
        store[0]?.id,
        store.at(-1)?.id,
      ]);
      expect(harness.webQueries).toHaveLength(expectedQueries);
      harness.webQueries.forEach((ops) => {
        expect(ops).toContainEqual(["select", "*"]);
      });
    },
  );
});
