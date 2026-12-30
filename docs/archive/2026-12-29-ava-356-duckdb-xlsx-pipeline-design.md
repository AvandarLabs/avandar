# DuckDB-only Excel import: design

- **Issue:** AVA-356. Updates pull request #390 in place.
- **Status:** Implemented in pull request #390. Spec review: No. The writer
  reviewed and approved this document. The user answered the design questions
  recorded under [Decisions](#decisions) and did not review this text.
- **Replaces:** `docs/archive/2026-12-21-xlsx-column-types-design.md`, which
  the implementation deletes.

## Problem

Pull request #390 gives Excel columns real types by reading workbooks with its
own code: a 2,640 line reader (a streaming XML parser, a calendar, a CSV
writer and a worker) plus `saxes` and `pako`. DuckDB already reads Excel cells
and writes Parquet. The reader has to be maintained, and it adds limits, such
as 128 MiB per unzipped sheet, that `develop` does not have.

DuckDB alone is not enough. Its `read_xlsx` types a column from the first data
row and never says what the other cells hold. A code stored as the text
`10025` and the number `10025` arrive as the same characters, and a date with
no date format arrives as `46027`.

## Goal

DuckDB reads every cell value, converts it and writes the Parquet. Our code
only finds the table and decides each column's type. Everything else pull
request #390 added stays: import ownership and recovery, dataset cleanup,
column matching on resync, and the end-to-end type tests for all seven dataset
sources.

### Out of scope

- AVA-983, AVA-984, AVA-985 and AVA-986.
- AVA-1028: serve DuckDB's extensions from our own origin and cache them
  before first use.
- AVA-1029: lift the browser limits in the desktop app.
- The CSV and Google Sheets problem at row 20,480.
- `.xls`, `.xlsm` and `.xlsb` files.

## Decisions

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed recommendation? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| A1, delivery | When to replace the reader: before or after #390 merges? | Before merging | Before merging, in place | Merge first, then replace | Yes | User's reason unstated. The reader never reaches `develop`. |
| A2, types | Do numbers and codes stored as text stay text, or become numbers? | Keep as text | Keep as text | Convert to numbers | Yes | User's reason unstated. Any text cell makes its column `VARCHAR`. |
| H1, types | How do we find a column's type when it mixes numbers and text codes? A: more DuckDB checks in SQL. B: a small scan of each cell's type and number format. C: accept the conversion. | B. A cannot tell text `10025` from the number `10025`, so it breaks A2. B also finds dates that start partway down, tables that do not start in A1, and blank headers. The diagnosis had recommended A. | B | A, C | Yes | User's reason unstated. We keep code that reads Excel's XML. The question estimated 150 to 200 lines, and it is larger: see [Size of the scan](#size-of-the-scan). |
| H2, extension | Where does the browser get DuckDB's Excel extension? A: our own site. B: DuckDB's servers, with a retry. C: leave it. | A. Previews would work offline and on networks that block DuckDB's site. | B, with AVA-1028 filed to do A later | A for this change, C | No | User's reason unstated. The first Excel import on a device still needs `extensions.duckdb.org`. A failed download can be retried without a page reload. |
| H3, types | What does a column with dates and plain numbers become? A: decide by number format. B: any mix is text. | A. It is what #390 does and the case AVA-356 was opened for. | A | B | Yes | User's reason unstated. An unformatted count such as `12` in a date column becomes a date in January 1900. |
| H4, limits | How large a workbook? A: 200 MiB and 20 million cells. B: keep #390's limits. C: none. | A. 20 million cells is the largest table measured. | A, with AVA-1029 filed for the desktop app | B, C | Yes | User's reason unstated. The 128 MiB unzipped limit goes away. Larger files get a clear message. |
| H5, resync | What happens to datasets SheetJS named? A: rebuild blank and duplicate names. B: also rebuild formatted date and percent headers. C: neither. | A. B would keep SheetJS in the app for one rare case. | A | B, C | Yes | User's reason unstated. A dataset with a formatted date or percent header is refused with a clear message and its saved data is not touched. `xlsx` becomes a test-only dependency. |

## Design

### Shape

```
sniffXlsxFile                      src/clients/datasets/sniffXlsxFile.ts
  DuckDbClient.sniffXlsx           public method
    sniffXlsx                      src/clients/DuckDbClient/xlsxParse/
      readXlsxPackage                sheet list, 1904 flag, format of each style
        XlsxNumberFormat             format code -> date | timestamp | number
      scanXlsxSheet                  where the table is, type of each column
        XlsxSheetBytes               unzips one worksheet in pieces
        XlsxCellKind                 one cell -> kind; a column's kinds -> type
      XlsxSql                        header, COPY and preview SQL
      makeXlsxColumnNamesFromHeaders

DuckDbXlsxLoad                     loads the finished Parquet under the lease
```

Dependencies go one way. Today `DuckDbXlsxLoad` imports `sniffXlsxFile`, which
imports from `DuckDbClient`. After this change `sniffXlsx` lives inside
`DuckDbClient`, takes the client operations as an argument, and imports
nothing from `src/clients/datasets`. `DuckDbXlsxLoad` calls it directly, and
`sniffXlsxFile` calls it through the public client.

### Interfaces

```ts
// src/clients/DuckDbClient/xlsxParse/sniffXlsx.ts
type SniffXlsxOptions = {
  file: File;
  sheet?: string;                              // default: the first tab
  hasHeader?: boolean;                         // default: true
  rowsToSkip?: number;                         // default: 0
  maxPreviewRows: number;
  expectedOriginalNames?: readonly string[];   // set on resync and resume
  signal?: AbortSignal;
};

type PreparedXlsx = {
  sheets: string[];
  defaultSheet: string;
  columns: DuckDbColumnSchema[];
  previewRows: UnknownRow[];
  rowCount: number;
  parquetData: Blob | undefined;               // undefined: no data rows
};
```

`PreparedXlsx` moves here from the worker. It carries Parquet instead of a
CSV file. Its other fields keep their names, so the save,
resume, resync and ownership code does not change.

### Steps

1. **Refuse early.** An `.xls` file, another extension, or a file over
   200 MiB is refused before its bytes are read.
2. **Read the metadata.** `readXlsxPackage` unzips only `xl/workbook.xml`, its
   relationships and `xl/styles.xml`.
3. **Scan the chosen sheet.** `scanXlsxSheet` reads each cell's type
   attribute, style and raw value, and returns the table's position, row count
   and column types. It converts nothing.
4. **Load the extension.** `ensureExcel` runs only when there are rows.
5. **Convert.** The workbook is registered in memory under a random name.
   DuckDB reads the header row, then runs one `COPY` to Parquet with a strict
   cast for each column.
6. **Preview.** The first rows are read back from the Parquet, so the preview
   cannot differ from what is saved.
7. **Release.** The connection is closed and every registered file is dropped,
   whether the import succeeded, failed or was cancelled.

Building the Parquet before the preview means the preview waits for the whole
conversion, about 20 seconds for 15 million cells. In exchange, a cell that
cannot be converted is reported before any dataset row is touched, and Save
does not convert again.

### The table

- It starts `rowsToSkip` rows below the first row that has cells. A cell with
  only formatting counts, as it does in pull request #390.
- It ends at the first row without a value.
- Its columns run from the leftmost to the rightmost header or data cell with
  a value. DuckDB is always given an explicit range built from these bounds.
  A table that starts in `C4`, a blank first header, and a column wider than
  the header row therefore all work.
- On resync and resume, valued column bounds widen to the worksheet's
  `<dimension>` only when that produces the saved dataset's exact column
  count (within the 20 million cell limit). New imports stay bounded to
  valued columns.
- The scan stops at the end of the table, so a footer or a formatted but empty
  region below it costs nothing. The 20 million cell limit is checked as rows
  arrive, against rows times width including gaps.

### Column types

Each cell gets one kind:

| Cell | Kind |
| --- | --- |
| No value, or a formula whose stored result is empty | blank |
| Shared, inline or formula text, an error, or a value its type does not allow | text |
| True or false | boolean |
| A number with a date format, in Excel's date range | date, or timestamp if the format has a clock or the number has a fraction |
| A number with no format, in Excel's date range | number |
| Any other number | measure |
| An ISO date (`t="d"`) | date if it has no clock, or if its clock is midnight and its format is a date. Otherwise, and always when its format has a clock, timestamp. |

The kinds in a column decide its type. The first row that applies wins:

| Column holds | Type |
| --- | --- |
| Any text, or booleans with anything else, or nothing at all | `VARCHAR` |
| Only booleans | `BOOLEAN` |
| Dates or timestamps with any measure | `VARCHAR` |
| Dates or timestamps with or without plain numbers | `TIMESTAMP` if any cell is a timestamp or has a fraction, else `DATE` |
| Only whole numbers within JavaScript's safe range | `BIGINT` |
| Any other numbers | `DOUBLE` |

Blanks never affect a type. A number format is read from its first section
only, because every date is a positive number. A lone `m` is a month, unless
the format has hours or seconds.

A timestamp column keeps midnight as `00:00:00`. The 1900 system's false
29 February is handled: serials below 60 shift by one day, and serial 60
itself is not a date. ISO dates keep their wall-clock time, and a UTC offset
is dropped.

**Mixed text columns.** A `VARCHAR` column can also hold dates, booleans or
numbers, and DuckDB returns them raw (`46027`, `1`, `2.50`). The scan passes
DuckDB a second small file with one character per row and mixed column, joined
by position. Each cell is then written as what it is: `2026-01-05`, `true`,
`2.5`. Text is kept exactly as stored.

### Column names

- A header is used as written. A date, boolean or number header is written as
  text, such as `2026-01-05`.
- A blank header becomes `column_<position>`. A repeat gets `_2`, `_3`, and so
  on, skipping names another header uses. Case is ignored, as DuckDB does.
- Without a header row, columns are named by their letters.
- On resync and resume the names must match `expectedOriginalNames` as a set.
  Names are tried as above, then as SheetJS made them: `__EMPTY` for a blank
  header, and `_1`, `_2` for repeats. If neither matches, the import stops
  with `columns-changed`.

### Running the SQL

- All statements use `runRawQuery` with `TRUSTED_INTERNAL_SQL`, like the other
  loaders. That marker skips the check that keeps user queries inside a
  workspace. It is safe here because every name, path and sheet name goes
  through `quoteSqlIdentifier` or `quoteSqlLiteral`.
- `runRawQuery` on `develop` sends the query and cancels it when `signal`
  aborts, so this branch merges `develop` first. A long conversion stops
  within about 1.5 seconds.
- In a browser, DuckDB keeps a cancelled query's files until the same
  connection runs another query. After a cancel the code runs `SELECT 1` on
  the connection before it closes it and drops the files.
- The workbook is registered as an in-memory buffer, not as a browser file
  handle. A handle was three times slower when the sheet is the last part of
  the file.

### The Excel extension

- `shouldLoadDuckDbNetworkExtensions` becomes `shouldLoadDuckDbExtension`,
  which takes the extension's name. `disable-duckdb-spatial` now turns off
  `spatial` only, which is what its description already says.
- A failed `excel` download is forgotten, so choosing the file again retries.
  A failed `spatial` download is still remembered, because every map render
  asks for it.
- When the extension cannot load, the import stops with `reader-unavailable`.

### Errors

`XlsxImportError` carries a code. `getXlsxImportErrorCopy` turns it into a
translated title and message for the upload form, the resync card and the
failed background job. Raw error text is logged and never shown.

| Code | When |
| --- | --- |
| `legacy-xls` | The file name ends in `.xls` |
| `not-a-workbook` | Another extension, not a ZIP, damaged, or protected by a password |
| `file-too-large` | Over 200 MiB |
| `table-too-large` | Over 20 million cells |
| `sheet-missing` | The chosen tab is gone, or the workbook has no worksheets |
| `no-data-rows` | A resync, resume or load finds no rows. A new upload shows an empty preview instead. |
| `columns-changed` | Resync names do not match |
| `reader-unavailable` | The Excel extension did not load |

Any other failure, including a DuckDB conversion error, shows a general
message that asks the person to save a new copy of the workbook.

### Size of the scan

The user chose option B for H1 on an estimate of 150 to 200 lines. The
prototype that passes the repository's lint rules is larger:

| Part | Lines in file | Without comments, imports and lone brackets |
| --- | --- | --- |
| Code that reads Excel's XML or formats (5 files) | 845 | about 525 |
| Everything in `xlsxParse/` | 1,549 | about 975 |
| Reader and worker it replaces | 2,640 | not measured |

The estimate covered the cell loop only. It left out the metadata, number
formats, unzipping, table bounds and the mixed text case. `saxes`, `pako`, the
CSV writer, the worker, the shared string reader and the calendar conversion
still go away.

## Differences from pull request #390

These are intended:

- An empty formula result is blank instead of empty text.
- A column of date-formatted numbers that are all outside Excel's date range
  stays numeric.
- An ISO date at midnight under a date format is a `DATE`, and ISO times keep
  microseconds.
- Only the first section of a number format is read.
- The per-part, per-string, header and style limits are gone.
- Conversion errors appear at preview, not after Save.

These are known limits:

- XML comments or CDATA inside the sheet data, and sheets stored as UTF-16,
  are not read. None of the workbooks tested contain them.
- Of Excel's `_xHHHH_` escapes only `_x000D_`, the carriage return, is
  decoded.
- DuckDB opens the standard part names only, in their standard case.
- A column named `__proto__` is missing from the preview. This exists today
  for every source.

## Removal checklist

Nothing the old reader needed may remain.

| Kind | Items |
| --- | --- |
| Code | `src/workers/xlsxSniff.worker.ts`; `src/workers/xlsxSniff/`; `src/clients/DuckDbClient/makeXlsxCopySqlFromPreparedWorkbook.ts`; `src/clients/datasets/sniffXlsxFile/`; `assertXlsxFileReadable`; `fileBytes` in `DuckDbLoadXlsxOptions`; `shouldLoadDuckDbNetworkExtensions` |
| Tests | Every test inside those directories; `src/__tests__/xlsxParquet.integration.executed.test.ts`; `shouldLoadDuckDbNetworkExtensions.test.ts`; the unused `xlsx` mock in `useLoadManualUploadFileTestHelpers.ts` |
| Dependencies | `saxes`, `pako`, `@types/pako`; `xlsx` moves to `devDependencies`. `fflate` stays: `shared/fileUrl` uses it too. |
| Configuration | `optimizeDeps.include` and its comment in `vite.config.ts` |
| Comments | `src/clients/datasets/pdfSniff.ts`; `src/workers/pdfSniff.worker/pdfSniff.worker.ts`; `ensureE2EViteFeatureFlags.ts` |
| Docs | `docs/archive/2026-12-21-xlsx-column-types-design.md` is deleted. "Workbook preparation" in `docs/architecture/qetl-architecture.md`, `DataImportView/AGENTS.md`, the `google-sheet-late-prose` README and two lines of `docs/specs/2026-08-17-pdf-import-design.md` are rewritten. |

`src/utils/xlsx/XlsxRowsToSkip.ts` stays in use. `pako` and `saxes` remain in
the lockfiles as dependencies of other packages.

## Testing

- **Engine.** The app ships DuckDB-WASM 1.4.4 and the existing executed tests
  run 1.5.5 through `@duckdb/node-api`. The new Excel tests run the shipped
  DuckDB-WASM package in Node, so they test the version people use. They need
  network access to fetch the extension.
- **Unit tests,** in CI: number formats, table bounds and chunk boundaries,
  column names, every refusal, the extension retry, and the readable error on
  each of the three surfaces.
- **Executed tests:** 26 type cases and 16 cases for bounds, names, tabs,
  stored Parquet, file cleanup and cancellation order. Three use real files
  from `tests/data`.
- **Preserved tests:** the ownership, recovery, drop, registration, source
  cache, cancellation, save order and column cache suites keep their
  assertions. They replace the old reader with a small fake that returns a
  prepared worksheet.
- **End to end,** one spec at a time: `dataset-source-types`,
  `live-connector-datasets`, `excel-multi-sheet-import` and `excel-import`.
  The two Excel specs lose their `@online` tag and must also pass with
  `pnpm test:e2e:offline`.

### Evidence so far

A throwaway prototype of this design, outside the repository, gave:

| Check | Result |
| --- | --- |
| 27 small workbooks, in Node and in headless Chromium | Expected types and values in both |
| 100,000 rows x 15 columns, Chromium | 2.1 s |
| 1,000,000 x 15 (99 MB), Chromium | 21 s, longest main-thread block 26 ms |
| 1,000,000 x 20 (129 MB), Chromium | 27 s, peak tab memory 1.5 GB |
| Cancel during conversion, Chromium | Stops in 0.2 to 1.5 s |
| 200,000 x 15, all columns mixed text, Node | 3.3 s, against 3.2 s unmixed |

The Chromium figures predate a last restructuring of the scan for lint. The
Node suites and timings were repeated after it. All were taken on one Mac. No
export from DHIS2 or another Java-based tool was tested.

## Risks

- **First use needs DuckDB's site.** An import fails on a network that blocks
  `extensions.duckdb.org`, until AVA-1028. The message says so.
- **Memory on small laptops.** 20 million cells peaked at 1.5 GB. A tab with
  less memory can still crash below the limit.
- **DuckDB upgrades.** The design depends on how `read_xlsx` returns raw text.
  The executed tests cover this and must be run on every upgrade, because CI
  does not run them.
