import { writeFileSync } from "node:fs";
import path from "node:path";

/** How many rows the CSV readers look at before they decide on types. */
const NUM_SNIFFED_ROWS = 20_480;

const UTF8_BYTE_ORDER_MARK = [0xef, 0xbb, 0xbf] as const;

const ACCENTS_CSV = [
  "ciudad,país,niños",
  "São Paulo,Brasil,12",
  "Zürich,Suiza,7",
  "Łódź,Polonia,3",
  "",
].join("\n");

/** An emoji takes two UTF-16 units, and Arabic one that is not ASCII. */
const WIDE_CSV = [
  "name,city,cases",
  "عمر,القاهرة,4",
  "🦠 lab,Łódź,5",
  '"two\nlines",Quito,6',
  "",
].join("\n");

/** In UTF-16, half of its bytes are zero, and all of them are valid UTF-8. */
const ASCII_CSV = "id,name\n1,Ana\n2,Luz\n";

/** Rows that a reader can lose together with the broken one before them. */
const ROWS_AFTER_BROKEN_QUOTE: readonly string[] = Array.from(
  { length: 500 },
  () => {
    return "2,b";
  },
);

/** Makes a CSV whose last lines come after everything that is sniffed. */
function _makeLongCsv(options: {
  header: string;
  row: string;
  lastRows: readonly string[];
}): string {
  return [
    options.header,
    ...Array.from({ length: NUM_SNIFFED_ROWS + 20 }, () => {
      return options.row;
    }),
    ...options.lastRows,
    "",
  ].join("\n");
}

function _encodeUtf16BigEndian(text: string): Buffer {
  return Buffer.from(text, "utf16le").swap16();
}

function _encodeUtf32LittleEndian(text: string): Buffer {
  return Buffer.concat(
    Array.from(text, (character) => {
      const bytes = Buffer.alloc(4);
      bytes.writeUInt32LE(character.codePointAt(0) ?? 0);
      return bytes;
    }),
  );
}

/** The CSV files of this folder by name. */
const CSV_FILES: Readonly<Record<string, string | Buffer>> = {
  "accents-utf8": ACCENTS_CSV,
  "accents-utf8-bom": Buffer.concat([
    Buffer.from(UTF8_BYTE_ORDER_MARK),
    Buffer.from(ACCENTS_CSV),
  ]),
  "utf16-little-endian": Buffer.from(`\uFEFF${WIDE_CSV}`, "utf16le"),
  "utf16-big-endian": _encodeUtf16BigEndian(`\uFEFF${WIDE_CSV}`),
  "utf16-no-bom": Buffer.from(WIDE_CSV, "utf16le"),
  "utf16-no-bom-ascii-little-endian": Buffer.from(ASCII_CSV, "utf16le"),
  "utf16-no-bom-ascii-big-endian": _encodeUtf16BigEndian(ASCII_CSV),
  "utf16-broken": Buffer.concat([
    Buffer.from(`\uFEFF${WIDE_CSV}`, "utf16le"),
    // The first half of an emoji without the second one.
    Buffer.from([0x3e, 0xd8]),
  ]),
  utf32: _encodeUtf32LittleEndian(`\uFEFF${ACCENTS_CSV}`),
  latin1: Buffer.from("name,cases\nJosé,1\nAna,2\n", "latin1"),
  "latin1-late": Buffer.from(
    _makeLongCsv({ header: "name", row: "a", lastRows: ["José", "b"] }),
    "latin1",
  ),
  "empty-cells": [
    "id,name,note",
    '1,,"x"',
    '2,"",y',
    "3,z,",
    ',"  ",""',
    "",
  ].join("\n"),
  "several-lines": [
    "id,note",
    '1,"first line',
    "second line",
    "",
    'fourth ""quoted"" line"',
    "2,short",
    "",
  ].join("\n"),
  "windows-line-ends": 'id,note\r\n1,"a\r\nb"\r\n2,c\r\n',
  "uneven-rows": "id,name\n1,a\n2\n3,c,d\n4,e\n",
  "uneven-rows-late": _makeLongCsv({
    header: "a,b",
    row: "1,2",
    lastRows: ["3", "4,5,6", "7,8"],
  }),
  "type-changes-late": _makeLongCsv({
    header: "amount",
    row: "1",
    lastRows: ["2.5", "none", "3"],
  }),
  "quotes-late": _makeLongCsv({
    header: "a,b",
    row: "1,x",
    lastRows: ['2,"y, z"', '3,"two\nlines"'],
  }),
  "unescaped-quotes": 'id,name\n1,"a"b\n2,"c"d\n',
  "unescaped-quote-late": _makeLongCsv({
    header: "id,name",
    row: "1,a",
    lastRows: ['1,"he said "hi" there"', ...ROWS_AFTER_BROKEN_QUOTE],
  }),
  "unclosed-quote-late": _makeLongCsv({
    header: "id,name",
    row: "1,a",
    lastRows: ['1,"abc', ...ROWS_AFTER_BROKEN_QUOTE],
  }),
  "two-quoted-parts": 'id,name\n1,a\n2,"b" "c"\n3,d\n',
  "blank-cell-before-comment": "id,name\n1,a\n2, # note\n3,b\n",
  "comment-mark-in-cells": [
    "id,address",
    ...Array.from({ length: 30 }, (_, index) => {
      return `${index + 1},Apt #${index + 1}`;
    }),
    "#31,Main St",
    "",
  ].join("\n"),
  "notes-below-the-table":
    "id,name,score\n1,a,5\n2,b,6\n3,c,7\n# source: survey\n",
  "header-like-a-note": "#id,name,score\n1,a,5\n2,b,6\n3,c,7\n4,d,8\n# end\n",
  "lone-backslash": [
    "id,path",
    String.raw`1,"C:\temp"`,
    String.raw`2,"say \"hi\""`,
    String.raw`3,"a\\b"`,
    "",
  ].join("\n"),
  "short-year": [
    "id,day",
    ...Array.from({ length: 30 }, (_, index) => {
      return `${index + 1},25/07/2026`;
    }),
    "31,25/07/26",
    "",
  ].join("\n"),
  "open-ended-dates": [
    "id,valid_from,valid_to",
    "1,2024-01-15,2024-06-30",
    "2,2024-02-01,infinity",
    "3,-infinity,2024-12-31",
    "4,epoch,infinity",
    "5,1900-01-01,2025-03-31",
    "",
  ].join("\n"),
  "header-with-line-break":
    'Timestamp,"Name\n(first and last)"\r\n10,x\r\n11,y\r\n',
  "mixed-line-ends": "id,name\r\n1,a\n2,b\r\n3,c\n",
  tabs: "name\tcity\nAna\tQuito, Ecuador\nLuz\t\n",
  moments: [
    "at,day,clock",
    "2026-07-05T04:30:00Z,2026-07-05,04:30:00",
    "2026-07-05T04:30:00,2026-01-05,23:59:59",
    "2026-07-05T04:30:00+02:00,,",
    "",
  ].join("\n"),
  options: [
    "exported by a clinic",
    "",
    "name;visit;notes",
    "# a remark",
    "Ana;05/07/2026;'a;b'",
    "Luz;31/12/2025;plain",
    "",
  ].join("\n"),
  "only-header": "id,name\n",
  "only-line-ends": "\n\n",
  empty: "",
  binary: Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0xff, 0xfe, 0x0a, 0x01, 0x02,
  ]),
};

/**
 * Writes the generated files of this folder. Run it after changing a sample,
 * and then update `expected.json`, which the web's and the desktop's import
 * tests read.
 */
export function makeTestImportData(): void {
  Object.entries(CSV_FILES).forEach(([name, contents]) => {
    writeFileSync(path.join(import.meta.dirname, `${name}.csv`), contents);
  });
}

if (import.meta.main) {
  makeTestImportData();
}
