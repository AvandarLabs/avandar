import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import { LATE_PROSE } from "../../tests/data/google-sheet-late-prose/makeTestXlsxData";
import { withDuckDb } from "../../tests/integration/queries/executedDuckDb";
import { makeXlsxCopySqlFromPreparedWorkbook } from "../clients/DuckDbClient/makeXlsxCopySqlFromPreparedWorkbook";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type { DuckDBConnection } from "@duckdb/node-api";

function _workbookBytes(sheet: XLSX.WorkSheet): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Data");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
}

async function _roundTrip({
  prepared,
  check,
}: {
  prepared: PreparedXlsx;
  check: (connection: DuckDBConnection) => Promise<void>;
}): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "xlsx-parquet-"));
  try {
    const csvPath = join(dir, "source.csv");
    const parquetPath = join(dir, "output.parquet");
    await writeFile(
      csvPath,
      new Uint8Array(await prepared.csvFile.arrayBuffer()),
    );
    await withDuckDb(async (connection) => {
      await connection.run(
        makeXlsxCopySqlFromPreparedWorkbook({
          csvPath,
          parquetPath,
          columns: prepared.columns,
        }),
      );
    });
    await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE VIEW workbook AS SELECT * FROM read_parquet('${parquetPath}')`,
      );
      await check(connection);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe("typed XLSX Parquet", () => {
  it("reopens all 701 rows with text confined to the late note", async () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      [
        "seq",
        "note",
        "rate",
        "flag",
        "id",
        "reported_on",
        "observed_at",
        "comment",
      ],
      ...Array.from({ length: 701 }, (_, i) => {
        return [
          i + 1,
          i === 700 ? "review last" : i,
          i + 1.25,
          i === 0 ? false : i === 700 ? true : null,
          "0012",
          46027,
          46352.537541331018,
          i === 0 ? '  a,"b"\n雪  ' : i === 1 ? "" : i === 2 ? "x" : null,
        ];
      }),
    ]);
    sheet.F2!.z = "yyyy-mm-dd";
    sheet.G2!.z = "yyyy-mm-dd hh:mm:ss";
    const prepared = prepareXlsx({
      bytes: _workbookBytes(sheet),
      maxPreviewRows: 200,
    });
    await _roundTrip({
      prepared,
      check: async (connection) => {
        const shape = await connection.runAndReadAll("DESCRIBE workbook");
        expect(
          shape.getRows().map((row) => {
            return row.slice(0, 2);
          }),
        ).toEqual([
          ["seq", "BIGINT"],
          ["note", "VARCHAR"],
          ["rate", "DOUBLE"],
          ["flag", "BOOLEAN"],
          ["id", "VARCHAR"],
          ["reported_on", "DATE"],
          ["observed_at", "TIMESTAMP"],
          ["comment", "VARCHAR"],
        ]);
        const counts = await connection.runAndReadAll(
          "SELECT count(*),count(*)-count(flag),count(*)-count(comment),count(*) FILTER(WHERE comment='') FROM workbook",
        );
        expect(counts.getRows()).toEqual([[701n, 699n, 698n, 1n]]);
        const first = await connection.runAndReadAll(
          "SELECT seq,note,rate,flag,id,reported_on::VARCHAR,observed_at::VARCHAR,comment FROM workbook WHERE seq=1",
        );
        expect(first.getRows()).toEqual([
          [
            1n,
            "0",
            1.25,
            false,
            "0012",
            "2026-01-05",
            "2026-11-26 12:54:03.571",
            '  a,"b"\n雪  ',
          ],
        ]);
        const last = await connection.runAndReadAll(
          "SELECT seq,note,rate,flag FROM workbook WHERE seq=701",
        );
        expect(last.getRows()).toEqual([[701n, "review last", 701.25, true]]);
      },
    });
  });

  it("retains the late prose row from the real series workbook", async () => {
    const bytes = Uint8Array.from(
      await readFile(
        "tests/data/google-sheet-late-prose/google-sheet-late-prose.xlsx",
      ),
    ).buffer;
    await _roundTrip({
      prepared: prepareXlsx({ bytes, sheet: "Series", maxPreviewRows: 200 }),
      check: async (connection) => {
        const rows = await connection.runAndReadAll(
          "SELECT count(*),count(*)-count(indicator_value),first(indicator_value),last(indicator_value) FROM workbook",
        );
        expect(rows.getRows()).toEqual([[701n, 0n, "0", LATE_PROSE]]);
      },
    });
  });

  it("preserves the ordered special headers and multi-chunk values", async () => {
    const payload = `雪😀${"x".repeat(128)}\r\n" '`;
    const sheet = XLSX.utils.aoa_to_sheet([
      ["10", "2", "__proto__", "a'b\"c", "$pqFile$"],
      ...Array.from({ length: 4096 }, (_, i) => {
        return [i, payload, null, i % 2 === 0, false];
      }),
    ]);
    const prepared = prepareXlsx({
      bytes: _workbookBytes(sheet),
      maxPreviewRows: 200,
    });
    expect(prepared.previewRows).toHaveLength(200);
    expect(prepared.csvFile.size).toBeGreaterThan(512 * 1024);
    await _roundTrip({
      prepared,
      check: async (connection) => {
        const actual = await connection.runAndReadAll("SELECT * FROM workbook");
        expect(actual.getRows()).toEqual(
          Array.from({ length: 4096 }, (_, i) => {
            return [BigInt(i), payload, null, i % 2 === 0, false];
          }),
        );
      },
    });
  });

  it("rejects invalid typed input instead of silently dropping a value", async () => {
    const dir = await mkdtemp(join(tmpdir(), "xlsx-invalid-"));
    try {
      const csvPath = join(dir, "invalid.csv");
      const parquetPath = join(dir, "invalid.parquet");
      await writeFile(csvPath, '"oops"\n');
      const prepared = prepareXlsx({
        bytes: _workbookBytes(XLSX.utils.aoa_to_sheet([["value"], [1]])),
        maxPreviewRows: 0,
      });
      await withDuckDb(async (connection) => {
        await expect(
          connection.run(
            makeXlsxCopySqlFromPreparedWorkbook({
              csvPath,
              parquetPath,
              columns: prepared.columns,
            }),
          ),
        ).rejects.toThrow();
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("matches raw values in the real California workbook", async () => {
    const bytes = Uint8Array.from(
      await readFile(
        "tests/data/small-california-covid-sample/small-california-covid-sample.xlsx",
      ),
    ).buffer;
    await _roundTrip({
      prepared: prepareXlsx({ bytes, sheet: "Sheet1", maxPreviewRows: 200 }),
      check: async (connection) => {
        const actual = await connection.runAndReadAll(
          "SELECT count(*),typeof(first(Lat)),first(Lat),typeof(first(daily_new_cases)),first(daily_new_cases),typeof(first(date)),first(date) FROM workbook",
        );
        expect(actual.getRows()).toEqual([
          [
            100n,
            "DOUBLE",
            37.64629437,
            "BIGINT",
            31n,
            "BIGINT",
            1588291200000n,
          ],
        ]);
      },
    });
  });

  it("round trips calendar evidence, bad serials and numeric magnitude independently", async () => {
    const serial = 46352.537541331018;
    const sheet = XLSX.utils.aoa_to_sheet([
      ["early", "late", "control", "invalid", "date", "latePromotion"],
      ...Array.from({ length: 202 }, (_, i) => {
        return [
          serial,
          serial,
          serial,
          i === 1 ? 60 : 46027,
          46027,
          i === 200 ? 2.5 : 2,
        ];
      }),
    ]);
    sheet.A2!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.B94!.z = "yyyy-mm-dd hh:mm:ss";
    sheet.D2!.z = "yyyy-mm-dd";
    sheet.D3!.z = "yyyy-mm-dd";
    sheet.E202!.z = "yyyy-mm-dd";
    await _roundTrip({
      prepared: prepareXlsx({
        bytes: _workbookBytes(sheet),
        maxPreviewRows: 200,
      }),
      check: async (connection) => {
        const actual = await connection.runAndReadAll(
          "SELECT count(*),count(*) FILTER (WHERE early=TIMESTAMP '2026-11-26 12:54:03.571' AND late=early),typeof(max(control)),max(control),first(invalid),last(date)::VARCHAR,typeof(max(latePromotion)),max(latePromotion) FROM workbook",
        );
        expect(actual.getRows()).toEqual([
          [
            202n,
            202n,
            "DOUBLE",
            serial,
            "2026-01-05",
            "2026-01-05",
            "DOUBLE",
            2.5,
          ],
        ]);
        const invalid = await connection.runAndReadAll(
          "SELECT count(*) FROM workbook WHERE invalid='60'",
        );
        expect(invalid.getRows()).toEqual([[1n]]);
      },
    });
  });
});

it("round trips cached OOXML dates, errors and Unicode without changing the wall clock", async () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["at", "error", "text"],
    [1, 2, 3],
  ]);
  const archive = unzipSync(new Uint8Array(_workbookBytes(sheet)));
  const path = "xl/worksheets/sheet1.xml";
  archive[path] = strToU8(
    strFromU8(archive[path]!)
      .replace(
        /<c r="A2"[^>]*>.*?<\/c>/,
        '<c r="A2" t="d"><f>TODAY()</f><v>2026-03-08T02:30:00.5005</v></c>',
      )
      .replace(/<c r="B2"[^>]*>.*?<\/c>/, '<c t="e"><v>#CALC!</v></c>')
      .replace(
        /<c r="C2"[^>]*>.*?<\/c>/,
        '<c t="str"><f>1</f><v>caf&#233; &#128512; &amp;#128512;</v></c>',
      ),
  );
  await _roundTrip({
    prepared: prepareXlsx({
      bytes: Uint8Array.from(zipSync(archive)).buffer,
      maxPreviewRows: 1,
    }),
    check: async (connection) => {
      const result = await connection.runAndReadAll(
        `SELECT typeof("at"), "at"::VARCHAR, error, text FROM workbook`,
      );
      expect(result.getRows()).toEqual([
        ["TIMESTAMP", "2026-03-08 02:30:00.501", "#CALC!", "café 😀 &#128512;"],
      ]);
    },
  });
});

it("round trips native conditions, accounting measures and 1904 legacy headers", async () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    [46027, "native", "amount", "quantity", "clock"],
    [42, 46027, 46027, 2.5, 46027],
    [43, 46028, 4, 3.5, 4],
  ]);
  sheet.A1!.z = "m/d/yy";
  sheet.B2!.z = "[>100]yyyy-mm-dd hh:mm;0.0";
  sheet.B3!.z = sheet.B2!.z;
  sheet.C2!.z = "yyyy-mm-dd";
  sheet.C3!.z = "0.0000";
  sheet.D2!.z = '"quantity [>100] "0.0;yyyy-mm-dd';
  sheet.D3!.z = sheet.D2!.z;
  sheet.E2!.z = "yyyy-mm-dd";
  sheet.E3!.z = "0.00000";
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { WBProps: { date1904: true } };
  XLSX.utils.book_append_sheet(workbook, sheet, "Data");
  const parts = unzipSync(
    new Uint8Array(XLSX.write(workbook, { type: "array", bookType: "xlsx" })),
  );
  const xml = strFromU8(parts["xl/worksheets/sheet1.xml"]!);
  parts["xl/worksheets/sheet1.xml"] = strToU8(
    xml
      .replace(/(<c r="B2"[^>]*?)><v>46027<\/v>/, '$1 t="d"><v>2030-01-06</v>')
      .replace(/(<c r="B3"[^>]*?)><v>46028<\/v>/, '$1 t="d"><v>2030-01-07</v>'),
  );
  const styles = strFromU8(parts["xl/styles.xml"]!);
  const accounting = styles.match(
    /<numFmt numFmtId="(\d+)" formatCode="0\.0000"/,
  )?.[1];
  const clock = styles.match(
    /<numFmt numFmtId="(\d+)" formatCode="0\.00000"/,
  )?.[1];
  expect(accounting).toBeDefined();
  expect(clock).toBeDefined();
  parts["xl/styles.xml"] = strToU8(
    styles
      .replaceAll(`<xf numFmtId="${accounting}"`, '<xf numFmtId="42"')
      .replaceAll(`<xf numFmtId="${clock}"`, '<xf numFmtId="55"'),
  );
  const prepared = prepareXlsx({
    bytes: Uint8Array.from(zipSync(parts)).buffer,
    maxPreviewRows: 0,
    expectedOriginalNames: ["1/6/30", "native", "amount", "quantity", "clock"],
  });
  await _roundTrip({
    prepared,
    check: async (connection) => {
      const rows = await connection.runAndReadAll(
        'SELECT "1/6/30", native::VARCHAR, amount, quantity, clock FROM workbook ORDER BY "1/6/30"',
      );
      expect(rows.getRows()).toEqual([
        [42n, "2030-01-06 00:00:00", "2030-01-06", 2.5, "2030-01-06"],
        [43n, "2030-01-07 00:00:00", "4", 3.5, "4"],
      ]);
    },
  });
});
