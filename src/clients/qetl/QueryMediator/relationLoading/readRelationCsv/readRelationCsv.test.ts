/**
 * Unit tests for `readRelationCsv`: Postgres source-schema header parsing via
 * Papa Parse without browser catalog fallback, safe error handling on invalid
 * headers, zero-row policy delegation, and Sheets inferred typing.
 */

import Papa from "papaparse";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeLocatedColumnForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  readPostgresCsvHeader,
  readRelationCsv,
} from "@/clients/qetl/QueryMediator/relationLoading/readRelationCsv/readRelationCsv";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const { getAllColumnsMock, loadCsvMock } = vi.hoisted(() => {
  return { getAllColumnsMock: vi.fn(), loadCsvMock: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getAllColumnsMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadCsv: loadCsvMock } };
});

vi.mock("@/config/AvaQueryClient", () => {
  return { AvaQueryClient: {} };
});

const DATASET_ID = "30000000-0000-4000-8000-000000000001" as Dataset.Id;
const INVALID_HEADER_ERROR = "Postgres CSV response has an invalid header";
const SECRET_MARKER = "SECRET_HEADER_PII_TOKEN";

const CATALOG_WITH_GENERATED_OUTPUTS: readonly DatasetColumn.T[] = [
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000101" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "zip_code",
    name: "zip_code",
    columnIdx: 1,
  }),
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000102" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "id",
    name: "id",
    dataType: "bigint",
    columnIdx: 0,
  }),
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000103" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "latitude",
    name: "latitude",
    columnIdx: 2,
  }),
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000104" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "latitude_2",
    name: "lat_renamed",
    dataType: "double",
    columnIdx: 3,
  }),
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000105" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "longitude",
    name: "lng_renamed",
    dataType: "double",
    columnIdx: 4,
  }),
  makeLocatedColumnForTest({
    id: "30000000-0000-4000-8000-000000000106" as DatasetColumn.Id,
    datasetId: DATASET_ID,
    originalName: "location_match",
    name: "match_renamed",
    columnIdx: 5,
  }),
];

function _makeLease(): DatasetDuckDbLease {
  return createPartialDoubleForTest<DatasetDuckDbLease>({});
}

describe("readRelationCsv", () => {
  beforeEach(() => {
    loadCsvMock.mockReset().mockResolvedValue({ parquetData: new Blob([]) });
    getAllColumnsMock
      .mockReset()
      .mockResolvedValue([...CATALOG_WITH_GENERATED_OUTPUTS]);
  });

  it("types a source-schema CSV strictly from its returned header with the same lease and no catalog fallback", async () => {
    const lease = _makeLease();
    const csvText = "id,zip_code,latitude\r\n1,02134,real\r\n";

    await readRelationCsv({
      datasetId: DATASET_ID,
      csvText,
      columnTypes: "source-schema",
      datasetDuckDbLease: lease,
    });

    expect(loadCsvMock).toHaveBeenCalledTimes(1);
    const loadCsv = loadCsvMock.mock.calls[0]?.[0] as {
      columns?: unknown;
      datasetDuckDbLease?: unknown;
      fileText?: unknown;
      tableName?: unknown;
    };
    expect(loadCsv.tableName).toBe(DATASET_ID);
    expect(loadCsv.fileText).toBe(csvText);
    expect(loadCsv.datasetDuckDbLease).toBe(lease);
    expect(loadCsv.columns).toEqual([
      ["id", "VARCHAR"],
      ["zip_code", "VARCHAR"],
      ["latitude", "VARCHAR"],
    ]);
    expect(getAllColumnsMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "quoted commas",
      csvText: '"city, state",zip_code\r\n"Boston, MA",02134\r\n',
      expectedColumns: [
        ["city, state", "VARCHAR"],
        ["zip_code", "VARCHAR"],
      ],
    },
    {
      label: "escaped quotes",
      csvText: '"col ""quoted""",normal\r\n1,2\r\n',
      expectedColumns: [
        ['col "quoted"', "VARCHAR"],
        ["normal", "VARCHAR"],
      ],
    },
    {
      label: "embedded LF line break",
      csvText: '"line1\nline2",zip_code\r\nval1,02134\r\n',
      expectedColumns: [
        ["line1\nline2", "VARCHAR"],
        ["zip_code", "VARCHAR"],
      ],
    },
    {
      label: "embedded CRLF line break",
      csvText: '"line1\r\nline2",zip_code\r\nval1,02134\r\n',
      expectedColumns: [
        ["line1\r\nline2", "VARCHAR"],
        ["zip_code", "VARCHAR"],
      ],
    },
    {
      label: "leading UTF-8 BOM on unquoted header",
      csvText: "\uFEFFid,zip_code\r\n1,02134\r\n",
      expectedColumns: [
        ["id", "VARCHAR"],
        ["zip_code", "VARCHAR"],
      ],
    },
    {
      label: "leading UTF-8 BOM on quoted header",
      csvText: '\uFEFF"city, state",zip_code\r\n"Boston, MA",02134\r\n',
      expectedColumns: [
        ["city, state", "VARCHAR"],
        ["zip_code", "VARCHAR"],
      ],
    },
    {
      label: "reordered mixed-case columns with CRLF",
      csvText: "Latitude,zip_code,Id\r\nreal,02134,1\r\n",
      expectedColumns: [
        ["Latitude", "VARCHAR"],
        ["zip_code", "VARCHAR"],
        ["Id", "VARCHAR"],
      ],
    },
    {
      label: "single column",
      csvText: "id\r\n1\r\n",
      expectedColumns: [["id", "VARCHAR"]],
    },
    {
      label: "quoted spaces preserved without trimming",
      csvText: '" zip code ",id\r\n02134,1\r\n',
      expectedColumns: [
        [" zip code ", "VARCHAR"],
        ["id", "VARCHAR"],
      ],
    },
  ])(
    "preserves spelling and order for $label without modifying csvText",
    async ({ csvText, expectedColumns }) => {
      const lease = _makeLease();

      await readRelationCsv({
        datasetId: DATASET_ID,
        csvText,
        columnTypes: "source-schema",
        datasetDuckDbLease: lease,
      });

      expect(loadCsvMock).toHaveBeenCalledWith({
        tableName: DATASET_ID,
        fileText: csvText,
        datasetDuckDbLease: lease,
        columns: expectedColumns,
      });
      expect(getAllColumnsMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: "with trailing CRLF", csvText: "id,zip_code,latitude\r\n" },
    { label: "without trailing newline", csvText: "id,zip_code,latitude" },
  ])(
    "parses header-only CSV ($label) and preserves zero-row rejection from loadCsv",
    async ({ csvText }) => {
      const lease = _makeLease();
      const zeroRowError = new Error("CSV load produced zero rows.");
      loadCsvMock.mockRejectedValueOnce(zeroRowError);

      await expect(
        readRelationCsv({
          datasetId: DATASET_ID,
          csvText,
          columnTypes: "source-schema",
          datasetDuckDbLease: lease,
        }),
      ).rejects.toBe(zeroRowError);

      expect(loadCsvMock).toHaveBeenCalledWith({
        tableName: DATASET_ID,
        fileText: csvText,
        datasetDuckDbLease: lease,
        columns: [
          ["id", "VARCHAR"],
          ["zip_code", "VARCHAR"],
          ["latitude", "VARCHAR"],
        ],
      });
      expect(getAllColumnsMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: "empty document", csvText: "" },
    { label: "blank CRLF line", csvText: "\r\n" },
    { label: "BOM only", csvText: "\uFEFF" },
    { label: "leading blank line", csvText: `\r\n${SECRET_MARKER},id\r\n1,2` },
    { label: "empty middle header", csvText: `${SECRET_MARKER},,id\r\n1,2,3` },
    { label: "empty trailing header", csvText: `${SECRET_MARKER},\r\n1,2` },
    { label: "empty quoted header", csvText: `"",${SECRET_MARKER}\r\n1,2` },
    { label: "whitespace header", csvText: `   ,${SECRET_MARKER}\r\n1,2` },
    {
      label: "unclosed quoted header",
      csvText: `"${SECRET_MARKER},zip_code\r\n1,02134`,
    },
    {
      label: "trailing characters after quote",
      csvText: `"${SECRET_MARKER}"junk,zip_code\r\n1,02134`,
    },
    {
      label: "exact duplicate headers",
      csvText: `${SECRET_MARKER},zip_code,${SECRET_MARKER}\r\n1,02134,2`,
    },
    {
      label: "case-insensitive duplicate headers",
      csvText: `${SECRET_MARKER},${SECRET_MARKER.toLowerCase()}\r\n1,2`,
    },
  ])(
    "rejects $label with a fixed safe error before invoking loadCsv",
    async ({ csvText }) => {
      const rejected = await readRelationCsv({
        datasetId: DATASET_ID,
        csvText,
        columnTypes: "source-schema",
        datasetDuckDbLease: _makeLease(),
      }).catch((error: unknown) => {
        return error;
      });

      expect(rejected).toBeInstanceOf(Error);
      const message = (rejected as Error).message;
      expect(message).toBe(INVALID_HEADER_ERROR);
      expect(message).not.toContain(SECRET_MARKER);
      expect(message).not.toContain(SECRET_MARKER.toLowerCase());
      expect(message).not.toContain("zip_code");
      expect(loadCsvMock).not.toHaveBeenCalled();
      expect(getAllColumnsMock).not.toHaveBeenCalled();
    },
  );

  it("exports readPostgresCsvHeader returning exact physical column names in order", () => {
    expect(
      readPostgresCsvHeader(
        '\uFEFF"city, state","col ""quoted""",id\r\n"Boston, MA",1,2\r\n',
      ),
    ).toEqual(["city, state", 'col "quoted"', "id"]);
  });

  it("disables Papa Parse fastMode so unquoted multi-line CSV halts after the header record", () => {
    const parseSpy = vi.spyOn(Papa, "parse");
    const csvText = "id,zip_code,latitude\r\n1,02134,real\r\n2,10001,other\r\n";
    try {
      expect(readPostgresCsvHeader(csvText)).toEqual([
        "id",
        "zip_code",
        "latitude",
      ]);
      expect(parseSpy).toHaveBeenCalledWith(
        csvText,
        expect.objectContaining({
          header: false,
          preview: 1,
          delimiter: ",",
          quoteChar: '"',
          escapeChar: '"',
          dynamicTyping: false,
          skipEmptyLines: false,
          fastMode: false,
        }),
      );
    } finally {
      parseSpy.mockRestore();
    }
  });

  it("lets DuckDB infer an inferred relation's column types without forcing columns or reading the catalog", async () => {
    const lease = _makeLease();

    await readRelationCsv({
      datasetId: DATASET_ID,
      csvText: "id,zip_code\r\n1,02134",
      columnTypes: "inferred",
      datasetDuckDbLease: lease,
    });

    expect(loadCsvMock).toHaveBeenCalledWith({
      tableName: DATASET_ID,
      fileText: "id,zip_code\r\n1,02134",
      datasetDuckDbLease: lease,
    });
    expect(loadCsvMock).toHaveBeenCalledWith(
      expect.not.objectContaining({ columns: expect.anything() }),
    );
    expect(getAllColumnsMock).not.toHaveBeenCalled();
  });
});
