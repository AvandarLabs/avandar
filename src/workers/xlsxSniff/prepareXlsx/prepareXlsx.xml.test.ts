import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { prepareXlsx } from "./prepareXlsx";

function _bytes(sheet: XLSX.WorkSheet): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "North");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
}

describe("worksheet XML fidelity", () => {
  it("preserves actual rows, unknown errors, cached dates and Unicode", () => {
    const archive = unzipSync(
      new Uint8Array(
        _bytes(XLSX.utils.aoa_to_sheet([["value"], [1], [2], [3], [4]])),
      ),
    );
    const path = "xl/worksheets/sheet1.xml";
    archive[path] = strToU8(
      strFromU8(archive[path]!)
        .replace('ref="A1:A5"', 'ref="A1:A2"')
        .replace(/<c r="A2"[^>]*>.*?<\/c>/, '<c t="e"><v>#SPILL!</v></c>')
        .replace(
          /<c r="A3"[^>]*>.*?<\/c>/,
          '<c r="A3" t="d"><f>TODAY()</f><v>2026-03-08T02:30:00.5005</v></c>',
        )
        .replace(
          /<c r="A4"[^>]*>.*?<\/c>/,
          '<c r="A4" t="inlineStr"><is><t>&#128512; &amp;#128512;</t></is></c>',
        )
        .replace(
          /<c r="A5"[^>]*>.*?<\/c>/,
          '<c r="A5" t="str"><f>1</f><v>caf&#233;</v></c>',
        ),
    );
    const result = prepareXlsx({
      bytes: Uint8Array.from(zipSync(archive)).buffer,
      maxPreviewRows: 200,
    });
    expect(result.previewRows).toEqual([
      { value: "#SPILL!" },
      { value: "2026-03-08 02:30:00.501" },
      { value: "😀 &#128512;" },
      { value: "café" },
    ]);
  });
});

it("reports physical legacy header identities for duplicate names", () => {
  const result = prepareXlsx({
    bytes: _bytes(
      XLSX.utils.aoa_to_sheet([
        ["b", "b", "b"],
        [1, 2, 3],
      ]),
    ),
    maxPreviewRows: 0,
    expectedOriginalNames: ["b", "b_1", "b_2"],
  });
  expect(
    result.columns.map((column) => {
      return column.column_name;
    }),
  ).toEqual(["b", "b_1", "b_2"]);
});

it("rejects sparse output expansion before generating CSV", () => {
  const archive = unzipSync(
    new Uint8Array(_bytes(XLSX.utils.aoa_to_sheet([[1]]))),
  );
  const path = "xl/worksheets/sheet1.xml";
  const rows = Array.from({ length: 615 }, (_, index) => {
    const row = index + 1;
    return `<row r="${row}"><c r="A${row}"><v>${index}</v></c>${row === 615 ? '<c r="XFD615"><v>1</v></c>' : ""}</row>`;
  }).join("");
  archive[path] = strToU8(
    strFromU8(archive[path]!).replace(
      /<sheetData>.*?<\/sheetData>/s,
      `<sheetData>${rows}</sheetData>`,
    ),
  );
  expect(() => {
    return prepareXlsx({
      bytes: Uint8Array.from(zipSync(archive)).buffer,
      maxPreviewRows: 0,
    });
  }).toThrow("output cells");
});

it("preserves namespace-prefixed native caches and ignores XML comments", () => {
  const archive = unzipSync(
    new Uint8Array(
      _bytes(
        XLSX.utils.aoa_to_sheet([
          ["day", "number"],
          [1, 42],
        ]),
      ),
    ),
  );
  const path = "xl/worksheets/sheet1.xml";
  archive[path] = strToU8(
    strFromU8(archive[path]!)
      .replace(
        /<c r="A2"[^>]*>.*?<\/c>/,
        '<c r="A2" t="d"><f>TODAY()</f><v>2026-03-08T02:30:00.125</v></c>',
      )
      .replace(
        "<sheetData>",
        '<sheetData><!-- <c r="B2" t="d"><v>2026-01-01</v></c> -->',
      )
      .replace(/<(\/?)(worksheet|sheetData|row|c|v|f)([\s>])/g, "<$1x:$2$3")
      .replace("<x:worksheet xmlns=", "<x:worksheet xmlns:x="),
  );
  const result = prepareXlsx({
    bytes: Uint8Array.from(zipSync(archive)).buffer,
    maxPreviewRows: 200,
  });
  expect(result.previewRows).toEqual([
    { day: "2026-03-08 02:30:00.125", number: 42 },
  ]);
});

it("normalizes a calendar header and native midnight date formatted with a clock", () => {
  const sheet = XLSX.utils.aoa_to_sheet([[46027], [46027]]);
  sheet.A1!.z = "yyyy-mm-dd";
  sheet.A2!.z = "yyyy-mm-dd hh:mm:ss";
  const archive = unzipSync(new Uint8Array(_bytes(sheet)));
  const path = "xl/worksheets/sheet1.xml";
  archive[path] = strToU8(
    strFromU8(archive[path]!).replace(
      /(<c r="A2"[^>]*?)><v>46027<\/v>/,
      '$1 t="d"><v>2026-01-05</v>',
    ),
  );
  const result = prepareXlsx({
    bytes: Uint8Array.from(zipSync(archive)).buffer,
    maxPreviewRows: 200,
  });
  expect(result.previewRows).toEqual([
    { "2026-01-05": "2026-01-05 00:00:00.000" },
  ]);
});

it("reads shared strings with numeric references exactly once", () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([["text"], ["replace-me"]]),
    "North",
  );
  const archive = unzipSync(
    new Uint8Array(
      XLSX.write(workbook, { type: "array", bookType: "xlsx", bookSST: true }),
    ),
  );
  const path = "xl/sharedStrings.xml";
  archive[path] = strToU8(
    strFromU8(archive[path]!).replace(
      "replace-me",
      "&#x1F600; &amp;#233; _x005F_x0041_",
    ),
  );
  const result = prepareXlsx({
    bytes: Uint8Array.from(zipSync(archive)).buffer,
    maxPreviewRows: 2,
  });
  expect(result.previewRows).toEqual([{ text: "😀 &#233; _x0041_" }]);
});

it("does not parse an unselected malformed worksheet", () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([["cases"], [1]]),
    "North",
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([["cases"], [2]]),
    "South",
  );
  const archive = unzipSync(
    new Uint8Array(XLSX.write(workbook, { type: "array", bookType: "xlsx" })),
  );
  archive["xl/worksheets/sheet2.xml"] = strToU8("<malformed");
  const bytes = Uint8Array.from(zipSync(archive)).buffer;
  expect(prepareXlsx({ bytes, maxPreviewRows: 1 }).previewRows).toEqual([
    { cases: 1 },
  ]);
  expect(() => {
    return prepareXlsx({ bytes, sheet: "South", maxPreviewRows: 1 });
  }).toThrow();
});

it("classifies builtin date formats without custom format metadata", () => {
  const sheet = XLSX.utils.aoa_to_sheet([["date"], [46027]]);
  sheet.A2!.z = "yyyy-mm-dd";
  const archive = unzipSync(new Uint8Array(_bytes(sheet)));
  const path = "xl/styles.xml";
  archive[path] = strToU8(
    strFromU8(archive[path]!).replace(
      /<xf numFmtId="60"/g,
      '<xf numFmtId="27"',
    ),
  );
  const result = prepareXlsx({
    bytes: Uint8Array.from(zipSync(archive)).buffer,
    maxPreviewRows: 1,
  });
  expect(result.previewRows).toEqual([{ date: "2026-01-05" }]);
});

it("rejects repeated shared strings above the expanded header budget", () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["x"]]), "North");
  const parts = unzipSync(
    new Uint8Array(XLSX.write(book, { type: "array", bookSST: true })),
  );
  parts["xl/sharedStrings.xml"] = strToU8(
    strFromU8(parts["xl/sharedStrings.xml"]!).replace(
      ">x<",
      `>${'"'.repeat(16384)}<`,
    ),
  );
  const row = Array.from({ length: 100 }, (_, i) => {
    return `<c r="${XLSX.utils.encode_col(i)}1" t="s"><v>0</v></c>`;
  }).join("");
  const path = "xl/worksheets/sheet1.xml";
  parts[path] = strToU8(
    strFromU8(parts[path]!).replace(
      /<sheetData>.*?<\/sheetData>/s,
      `<sheetData><row r="1">${row}</row><row r="2"><c r="A2"><v>42</v></c></row></sheetData>`,
    ),
  );
  expect(() => {
    return prepareXlsx({
      bytes: Uint8Array.from(zipSync(parts)).buffer,
      maxPreviewRows: 1,
    });
  }).toThrow(/schema|header/i);
});

it("bounds expansion of legacy formatted header identities", () => {
  const headers = Array.from({ length: 1200 }, () => {
    return 4;
  });
  const sheet = XLSX.utils.aoa_to_sheet([headers, [42]]);
  headers.forEach((_, index) => {
    sheet[`${XLSX.utils.encode_col(index)}1`]!.z = `0"${"x".repeat(300)}"`;
  });
  expect(() => {
    return prepareXlsx({
      bytes: _bytes(sheet),
      maxPreviewRows: 0,
      expectedOriginalNames: ["4"],
    });
  }).toThrow(/schema|header/i);
});

it("resyncs its own modern identities without expanding an impossible legacy candidate", () => {
  const headers = Array.from({ length: 1200 }, (_, index) => {
    return index + 1;
  });
  const sheet = XLSX.utils.aoa_to_sheet([headers, [42]]);
  headers.forEach((_, index) => {
    sheet[`${XLSX.utils.encode_col(index)}1`]!.z = `0"${"x".repeat(220)}"`;
  });
  const bytes = _bytes(sheet);
  const fresh = prepareXlsx({ bytes, maxPreviewRows: 1 });
  const saved = prepareXlsx({
    bytes,
    maxPreviewRows: 1,
    expectedOriginalNames: fresh.columns.map((column) => {
      return column.column_name;
    }),
  });
  expect(saved.columns).toEqual(fresh.columns);
  expect(saved.previewRows).toEqual(fresh.previewRows);
});

it("rejects ambiguous permutations between modern and legacy identities", () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    [1, 2],
    [42, 43],
  ]);
  sheet.A1!.z = '"2"';
  sheet.B1!.z = '"1"';
  expect(() => {
    return prepareXlsx({
      bytes: _bytes(sheet),
      maxPreviewRows: 1,
      expectedOriginalNames: ["1", "2"],
    });
  }).toThrow(/saved column identities/);
});

it("scans a shared malformed style once with bounded character reads", () => {
  const format = `${"0".repeat(2048)}_`;
  const sheet = XLSX.utils.aoa_to_sheet([
    ["amount"],
    ...Array.from({ length: 8 }, () => {
      return [42, "note"];
    }),
  ]);
  Array.from({ length: 8 }, (_, index) => {
    sheet[`A${index + 2}`]!.z = format;
    sheet[`B${index + 2}`]!.z = format;
  });
  const bytes = _bytes(sheet);
  const reads = vi.spyOn(String.prototype, "charAt");
  try {
    const prepared = prepareXlsx({ bytes, maxPreviewRows: 1 });
    const work = reads.mock.contexts.filter((context) => {
      return String(context) === format;
    }).length;
    expect(work).toBeGreaterThan(0);
    expect(work).toBeLessThanOrEqual(format.length);
    expect(prepared.columns[0]?.column_type).toBe("BIGINT");
    expect(prepared.columns[1]?.column_type).toBe("VARCHAR");
  } finally {
    reads.mockRestore();
  }
});

it("rejects an actual expanded legacy match exceeding the schema budget", () => {
  const headers = Array.from({ length: 1200 }, (_, index) => {
    return index + 1;
  });
  const sheet = XLSX.utils.aoa_to_sheet([headers, [42]]);
  const literal = "x".repeat(300);
  headers.forEach((_, index) => {
    sheet[`${XLSX.utils.encode_col(index)}1`]!.z = `0"${literal}"`;
  });
  expect(() => {
    return prepareXlsx({
      bytes: _bytes(sheet),
      maxPreviewRows: 0,
      expectedOriginalNames: headers.map((header) => {
        return `${header}${literal}`;
      }),
    });
  }).toThrow("Workbook expanded schema budget exceeded");
});
