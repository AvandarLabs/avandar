import { describe, expect, it } from "vitest";
import {
  buildCsvWithRows,
  createCkanHttp,
  createFailingByteRange,
  createFailingCkanHttp,
  createReadByteRange,
  createSampleEntry,
  createSocrataHttp,
  makeStatusError,
  NETWORK_ERROR,
  readFailureCode,
  SOCRATA_ENTRY_OVERRIDES,
} from "$/connectors/open-data/acquireOpenDataColumnTypeSample/__tests__/acquireOpenDataColumnTypeSample.fixtures.ts";
import {
  acquireOpenDataColumnTypeSample,
  COLUMN_TYPE_SAMPLE_MAX_BYTES,
  COLUMN_TYPE_SAMPLE_MAX_ROWS,
} from "$/connectors/open-data/acquireOpenDataColumnTypeSample/acquireOpenDataColumnTypeSample.ts";
import { OpenDataAcquisitionFailedError } from "$/connectors/open-data/openDataErrors.ts";

describe("acquireOpenDataColumnTypeSample failures", () => {
  it("refuses a pipeline Parquet listing", async () => {
    await expect(
      acquireOpenDataColumnTypeSample({
        entry: createSampleEntry({
          accessKind: "pipeline_parquet",
          apiService: undefined,
          apiBaseUrl: undefined,
          apiResourceId: undefined,
          apiResourceFormat: undefined,
          parquetFileName: "WDICSV.parquet",
        }),
        http: createCkanHttp(),
        readByteRange: createReadByteRange(""),
      }),
    ).rejects.toSatisfy((caught: unknown) => {
      return (
        OpenDataAcquisitionFailedError.is(caught) &&
        caught.failure.code === "access-shape-invalid"
      );
    });
  });

  it.each([
    ["an empty body", ""],
    ["only whitespace", " \r\n\n"],
  ])("reports a CKAN file with %s as empty", async (_label, text) => {
    const code = await readFailureCode(
      acquireOpenDataColumnTypeSample({
        entry: createSampleEntry(),
        http: createCkanHttp(),
        readByteRange: createReadByteRange(text),
      }),
    );

    expect(code).toBe("resource-empty");
  });

  it.each([
    [416, "resource-empty"],
    [404, "resource-not-found"],
    [410, "resource-not-found"],
    [401, "resource-authorization-required"],
    [403, "resource-authorization-required"],
    [503, "resource-unreachable"],
  ])(
    "maps a CKAN file read that fails with HTTP %i to %s",
    async (status, expectedCode) => {
      const code = await readFailureCode(
        acquireOpenDataColumnTypeSample({
          entry: createSampleEntry(),
          http: createCkanHttp(),
          readByteRange: createFailingByteRange(makeStatusError(status)),
        }),
      );

      expect(code).toBe(expectedCode);
    },
  );

  it("reports a CKAN file host that never answers as unreachable", async () => {
    const code = await readFailureCode(
      acquireOpenDataColumnTypeSample({
        entry: createSampleEntry(),
        http: createCkanHttp(),
        readByteRange: createFailingByteRange(NETWORK_ERROR),
      }),
    );

    expect(code).toBe("resource-unreachable");
  });

  it.each([
    [404, "resource-not-found"],
    [403, "ckan-authorization-required"],
    [503, "ckan-unreachable"],
  ])(
    "maps a CKAN package_show that fails with HTTP %i to %s",
    async (status, expectedCode) => {
      const code = await readFailureCode(
        acquireOpenDataColumnTypeSample({
          entry: createSampleEntry(),
          http: createFailingCkanHttp(makeStatusError(status)),
          readByteRange: createReadByteRange("a\n1\n"),
        }),
      );

      expect(code).toBe(expectedCode);
    },
  );

  it("reports a CKAN API that never answers as the API being unreachable, not the file", async () => {
    const code = await readFailureCode(
      acquireOpenDataColumnTypeSample({
        entry: createSampleEntry(),
        http: createFailingCkanHttp(NETWORK_ERROR),
        readByteRange: createReadByteRange("a\n1\n"),
      }),
    );

    expect(code).toBe("ckan-unreachable");
  });
});

describe("acquireOpenDataColumnTypeSample completeness", () => {
  it("calls a CKAN file shorter than the byte limit complete", async () => {
    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(),
      http: createCkanHttp(),
      readByteRange: createReadByteRange("a,b\n1,2\n"),
    });

    expect(sample.isComplete).toBe(true);
  });

  it("calls a CKAN sample that filled the byte limit incomplete", async () => {
    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(),
      http: createCkanHttp(),
      readByteRange: createReadByteRange(
        "a,b\n".padEnd(COLUMN_TYPE_SAMPLE_MAX_BYTES, "9"),
      ),
    });

    expect(sample.isComplete).toBe(false);
  });

  it("calls a Socrata export with fewer rows than the row limit complete", async () => {
    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(SOCRATA_ENTRY_OVERRIDES),
      http: createSocrataHttp(buildCsvWithRows(5)),
      readByteRange: createReadByteRange(""),
    });

    expect(sample.isComplete).toBe(true);
  });

  it("calls a Socrata export that reached the row limit incomplete", async () => {
    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(SOCRATA_ENTRY_OVERRIDES),
      http: createSocrataHttp(buildCsvWithRows(COLUMN_TYPE_SAMPLE_MAX_ROWS)),
      readByteRange: createReadByteRange(""),
    });

    expect(sample.isComplete).toBe(false);
  });

  it("does not count line breaks inside quoted values as rows", async () => {
    const quotedRow = `"${"line\n".repeat(COLUMN_TYPE_SAMPLE_MAX_ROWS)}"`;

    const sample = await acquireOpenDataColumnTypeSample({
      entry: createSampleEntry(SOCRATA_ENTRY_OVERRIDES),
      http: createSocrataHttp(`the_geom\n${quotedRow}\n`),
      readByteRange: createReadByteRange(""),
    });

    expect(sample.isComplete).toBe(true);
  });
});
