import { describe, expect, it } from "vitest";
import { detectColumnFormat } from "@/lib/agent/dataAgent/columnDetails/detectColumnFormat/detectColumnFormat";
import { ColumnProfileSql } from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";
import type { ColumnFormatSample } from "@/lib/agent/dataAgent/columnDetails/detectColumnFormat/detectColumnFormat";

/** A sample of 100 values, `fittingCount` of which read with each format. */
function _sampleOfDates({
  formats,
  fittingCount = 100,
}: {
  formats: readonly string[];
  fittingCount?: number;
}): ColumnFormatSample {
  return {
    sampledCount: 100,
    dateCounts: ColumnProfileSql.DATE_FORMATS.map((format) => {
      return formats.includes(format) ? fittingCount : 0;
    }),
    numberCount: 0,
    serialCount: 0,
  };
}

const SERIAL_SAMPLE: ColumnFormatSample = {
  ..._sampleOfDates({ formats: [] }),
  numberCount: 100,
  serialCount: 100,
};

describe("detectColumnFormat", () => {
  it.each(["Fecha de registro", "Date received", "تاريخ التسجيل", "登记日期"])(
    "reads day counts under %s as Excel dates",
    (columnName) => {
      expect(
        detectColumnFormat({
          columnName,
          dataType: "varchar",
          sample: SERIAL_SAMPLE,
        }),
      ).toEqual({ kind: "excel_serial_date" });
    },
  );

  it("reads the same numbers under another name as plain numbers", () => {
    expect(
      detectColumnFormat({
        columnName: "Población",
        dataType: "varchar",
        sample: SERIAL_SAMPLE,
      }),
    ).toEqual({ kind: "text_number" });
  });

  it("reports no format for numbers a number column already holds", () => {
    expect(
      detectColumnFormat({
        columnName: "Población",
        dataType: "bigint",
        sample: SERIAL_SAMPLE,
      }),
    ).toBeUndefined();
  });

  it("names the format most text dates are written in", () => {
    expect(
      detectColumnFormat({
        columnName: "Inicio",
        dataType: "varchar",
        sample: _sampleOfDates({ formats: ["%Y-%m-%d"], fittingCount: 90 }),
      }),
    ).toEqual({
      kind: "text_date",
      format: "%Y-%m-%d",
      isDayMonthAmbiguous: false,
    });
  });

  it("says so when both day-first and month-first dates fit", () => {
    expect(
      detectColumnFormat({
        columnName: "Inicio",
        dataType: "varchar",
        sample: _sampleOfDates({ formats: ["%m/%d/%Y", "%d/%m/%Y"] }),
      }),
    ).toEqual({
      kind: "text_date",
      format: "%m/%d/%Y",
      isDayMonthAmbiguous: true,
    });
  });

  it("reports no format when one value in five does not fit", () => {
    expect(
      detectColumnFormat({
        columnName: "Inicio",
        dataType: "varchar",
        sample: _sampleOfDates({ formats: ["%Y-%m-%d"], fittingCount: 80 }),
      }),
    ).toBeUndefined();
  });

  it("reports no format for an empty column", () => {
    expect(
      detectColumnFormat({
        columnName: "Fecha de cierre",
        dataType: "varchar",
        sample: {
          ..._sampleOfDates({ formats: [] }),
          sampledCount: 0,
        },
      }),
    ).toBeUndefined();
  });
});
