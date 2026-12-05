import { describe, expect, it, vi } from "vitest";
import {
  createCkanHttp,
  createODataEntry,
  createODataHttp,
  createReadByteRange,
  createSampleEntry,
  GHO_BASE_URL,
  NETWORK_ERROR,
  readFailureCode,
  RESOURCE_URL,
} from "$/connectors/open-data/acquireOpenDataColumnTypeSample/__tests__/acquireOpenDataColumnTypeSample.fixtures.ts";
import {
  acquireOpenDataColumnTypeSample,
  COLUMN_TYPE_SAMPLE_MAX_BYTES,
  COLUMN_TYPE_SAMPLE_MAX_ROWS,
} from "$/connectors/open-data/acquireOpenDataColumnTypeSample/acquireOpenDataColumnTypeSample.ts";
import { OpenDataAcquisitionFailedError } from "$/connectors/open-data/openDataErrors.ts";
import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types.ts";

describe("acquireOpenDataColumnTypeSample sources", () => {
  it("reads the start of a CKAN CSV as raw bytes, however large the file", async () => {
    const readByteRange = createReadByteRange('"adm1","value"\nKenya,1\n');

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(),
      http: createCkanHttp(),
      readByteRange,
    });

    expect(new TextDecoder().decode(sample.bytes)).toBe(
      '"adm1","value"\nKenya,1\n',
    );
    expect(readByteRange).toHaveBeenCalledWith({
      url: RESOURCE_URL,
      maxBytes: COLUMN_TYPE_SAMPLE_MAX_BYTES,
    });
  });

  it("cuts a sample that filled the byte limit back to its last complete line", async () => {
    const fullLines = "a,b\n1,2\n";
    const partialLine = "3,".padEnd(
      COLUMN_TYPE_SAMPLE_MAX_BYTES - fullLines.length,
      "9",
    );

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(),
      http: createCkanHttp(),
      readByteRange: createReadByteRange(fullLines + partialLine),
    });

    expect(new TextDecoder().decode(sample.bytes)).toBe(fullLines);
  });

  it("refuses a CKAN resource that is not a CSV", async () => {
    await expect(
      acquireOpenDataColumnTypeSample({
        entry: createSampleEntry({ apiResourceFormat: "PARQUET" }),
        http: createCkanHttp("PARQUET"),
        readByteRange: createReadByteRange(""),
      }),
    ).rejects.toSatisfy((caught: unknown) => {
      return (
        OpenDataAcquisitionFailedError.is(caught) &&
        caught.failure.code === "resource-format-unsupported"
      );
    });
  });

  it("reads the first rows of a Socrata dataset's CSV export", async () => {
    const http: OpenDataHttp = {
      get: vi.fn(),
      getBytes: vi.fn(async () => {
        return new TextEncoder().encode(
          '"borough","count"\nBronx,3\n',
        ) as Uint8Array<ArrayBuffer>;
      }),
    };

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry({
        apiService: "socrata",
        apiBaseUrl: "https://data.cityofnewyork.us",
        externalDatasetId: "erm2-nwe9",
        apiResourceId: "erm2-nwe9",
      }),
      http,
      readByteRange: createReadByteRange(""),
    });

    expect(new TextDecoder().decode(sample.bytes)).toBe(
      '"borough","count"\nBronx,3\n',
    );
    expect(http.getBytes).toHaveBeenCalledWith(
      `https://data.cityofnewyork.us/resource/erm2-nwe9.csv?%24limit=${COLUMN_TYPE_SAMPLE_MAX_ROWS}`,
    );
  });

  it("writes an OData listing's first rows as CSV, with every column any row has", async () => {
    const http = createODataHttp({
      "@odata.context": `${GHO_BASE_URL}/$metadata#WHS3_62`,
      value: [
        { Id: 1, SpatialDim: "KEN", NumericValue: 1.5, Comments: null },
        { Id: 2, SpatialDim: "UGA", Comments: "a, b", Extra: true },
      ],
    });

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createODataEntry(),
      http,
      readByteRange: createReadByteRange(""),
    });

    expect(new TextDecoder().decode(sample.bytes)).toBe(
      'Id,SpatialDim,NumericValue,Comments,Extra\n1,KEN,1.5,,\n2,UGA,,"a, b",true\n',
    );
  });

  it("never calls an OData sample complete, so its copy keeps the declared column types", async () => {
    const sample = await acquireOpenDataColumnTypeSample({
      entry: createODataEntry(),
      http: createODataHttp({ value: [{ Code: "KEN" }] }),
      readByteRange: createReadByteRange(""),
    });

    expect(sample.isComplete).toBe(false);
  });

  it.each([
    ["an indicator", "WHS3_62", `${GHO_BASE_URL}/WHS3_62?$top=200`],
    [
      "a dimension's value list",
      "DIMENSION/COUNTRY/DimensionValues",
      `${GHO_BASE_URL}/DIMENSION/COUNTRY/DimensionValues?$top=200`,
    ],
    ["a code with a space", "A B", `${GHO_BASE_URL}/A%20B?$top=200`],
  ])(
    "asks OData for the first 200 rows of %s",
    async (_label, apiResourceId, expectedUrl) => {
      const http = createODataHttp({ value: [{ Code: "KEN" }] });

      await acquireOpenDataColumnTypeSample({
        entry: createODataEntry(apiResourceId),
        http,
        readByteRange: createReadByteRange(""),
      });

      expect(http.get).toHaveBeenCalledWith(expectedUrl);
    },
  );

  it("cuts an OData sample that fills the byte limit back to its last whole row", async () => {
    const rowCount = 200;
    const value = Array.from({ length: rowCount }, (_unused, index) => {
      return { Id: index, Text: "x".repeat(30_000) };
    });

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createODataEntry(),
      http: createODataHttp({ value }),
      readByteRange: createReadByteRange(""),
    });

    const text = new TextDecoder().decode(sample.bytes);
    const lines = text.split("\n").slice(0, -1);
    expect(sample.bytes.byteLength).toBeLessThanOrEqual(
      COLUMN_TYPE_SAMPLE_MAX_BYTES,
    );
    expect(text.endsWith("\n")).toBe(true);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThan(rowCount + 1);
    expect(lines.at(-1)).toBe(`${lines.length - 2},${"x".repeat(30_000)}`);
  });

  it.each([
    ["a request that fails", "odata-unreachable", NETWORK_ERROR],
    ["a body with no value array", "odata-response-invalid", { error: "x" }],
    [
      "a value array that holds no row objects",
      "odata-response-invalid",
      { value: [1, 2] },
    ],
    ["no rows", "odata-empty", { value: [] }],
  ])(
    "reports an OData listing with %s as %s",
    async (_label, expectedCode, answer) => {
      const http: OpenDataHttp = {
        get: vi.fn(async () => {
          if (answer instanceof Error) {
            throw answer;
          }
          return answer;
        }),
        getBytes: vi.fn(),
      };

      const code = await readFailureCode(
        acquireOpenDataColumnTypeSample({
          entry: createODataEntry(),
          http,
          readByteRange: createReadByteRange(""),
        }),
      );

      expect(code).toBe(expectedCode);
    },
  );
});
