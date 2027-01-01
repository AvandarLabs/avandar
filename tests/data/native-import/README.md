# native-import

Sample files that the web app and the desktop app import, and what each of them
makes of them. `expected.json` is the one place that says so. These tests read
it:

| Test                                                                           | Checks                                                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `src/clients/DuckDbClient/__tests__/importParity.integration.executed.test.ts` | `web` of the CSV files, with the web's own functions on DuckDB 1.5.5 in Node |
| `apps/desktop/query/tests/import/csv/mod.rs` and `workbook/mod.rs`             | `desktop`, or `web` where a sample has no `desktop`, with the real helper    |

No test checks `web` of the workbooks yet. It is what `sniffXlsx` gave for each
of them at commit `3928213544bdba7a2f0323d419daaab5f5f68791` of
[#390](https://github.com/AvandarLabs/avandar/pull/390), on the browser's DuckDB
1.4.4 in Node.

## Entries

- `file` is relative to the root of the repository. Some samples are files that
  other tests use too.
- `options` are what a person chose. What is left out is detected.
- `web` and `desktop` have a `table` and sometimes a `preview`. Either can be an
  `error`. The web's `Refused` stands for a message of the engine.
- `desktop` is there only when the two apps differ on purpose. Its `reason` says
  why.
- `sheets` are the names of all sheets of a workbook, and `sheet` is the one that
  was read. Both are missing when the options name a sheet that is not there.
- An `error` of a workbook has the desktop's name on both sides. The web says
  `sheet-missing` for `SheetMissing` and `no-data-rows` for `NoRows`.
- Every value in `rows` is the text that DuckDB gives it, in UTC. A table with
  more than 100 rows has `rowsSha256` instead, which covers the rows as lines of
  JSON.
- Without `preview`, a preview shows the columns and the first 200 rows of the
  table.

## Changing a sample

The `.csv` and `.xlsx` files here are generated:

```sh
node tests/data/native-import/makeTestImportData.ts
node tests/data/native-import/makeTestWorkbookData.ts
```

Then run the tests. Copy a new value into `expected.json` only after checking
that it is right, not because a test reports it.

Broken and oversized workbooks are not here. The Rust tests build them.

Four differences between the apps need files that are too large for the
repository, so `expected.json` does not have them:

- The engine reads a CSV above 8,000,000 bytes in parts, and guesses where a row
  starts. When a quoted cell with line ends lies across two parts, the web can
  lose valid rows and invent others without a word. The desktop divides the file
  into rows itself and keeps every row. A test in
  `apps/desktop/query/tests/import/csv_quotes.rs` builds such a file.
- When a CSV above 32,000,000 bytes has a broken quotation mark or a second kind
  of line end above its table, the web loses every row up to the next 32,000,000
  bytes without a word. The desktop keeps every row. It refuses the file for a
  broken quotation mark in a line that nobody skipped. Tests in
  `apps/desktop/query/tests/import/csv_quotes.rs` build such files.
- The web can change or lose a cell that lies across a multiple of 32,000,000
  bytes. The desktop does not. A test in
  `apps/desktop/query/tests/import/csv_rows/large.rs` builds such a file.
- The web refuses a workbook file above 200 MiB and a table above 20 million
  cells. The desktop has no limit for the file. It reads a workbook that unpacks
  to 4 GiB at most, and a table of up to 100 million cells.

The desktop refuses a table with more than 1,000 columns, in any format, and says
how many it has. In a sheet, one value far to the right makes a table that wide.
The web has no limit for columns. The Rust tests use a smaller limit, so
`expected.json` has no sample for this either.

The desktop detects the types of a CSV on its first 32 MiB, and the web on its
first 20,480 rows. In a file with very long rows, the desktop then lists a later
value that does not fit, where the web reads the whole column as text. A test in
`apps/desktop/query/tests/import/csv_rows/large.rs` builds such a file.

Both apps cut the digits of a second after the sixth, and say nothing. Their type
for a time has no room for more.

The desktop lists the rows that it leaves out above a header. A list is not part
of `expected.json`, so the Rust tests check it.

More are not there because no known program writes such a file. The Rust tests
build these workbooks. The desktop refuses the whole file, and the web reads it:

- A cell that is marked as a number and holds other text. On the web it is text.
- A cell that is marked as true or false and holds another value, such as `2`, or
  that has an unknown type. On the web it is text.
- A cell with an `<extLst>` in it. The web skips that element.
- A `<dimension>` without the rows, such as `A:B`, or without `ref`. The web
  ignores it.
- More than 10,000 parts.
- A part with a wrong checksum, or one that is compressed in another way than
  with Deflate, when the web does not read that part. A picture or a sheet that
  nobody chose is one. The web refuses the file too when it reads the part.

It is the other way round for a cell whose reference names another row than the
one that it stands in. The web refuses the file, and the desktop puts the cell
where its reference says.

The library that reads workbooks on the desktop gives a wrong value for some
broken cells and does not report it. No test builds them:

| Cell                                                                         | Desktop               | Web                                                                        |
| ---------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------- |
| `<c t="s">` whose `<v>` is not a whole number, such as `1.0`, `x1` or `-1`   | The first shared text | The second one for `1.0`, the first one for `x1`, and `-1` refuses the file |
| `<v>` before `<f>`                                                           | Empty                 | The value                                                                  |
| `<c t="inlineStr">` with a `<v>` and no `<is>`                               | Empty                 | The text of `<v>`                                                          |
| `<c t="inlineStr">` with a `<v>` after its `<is>`                            | Empty                 | Both texts together                                                        |
| Two `<v>` in one cell, such as `5` and `6`                                   | `6`                   | `56`                                                                       |
| `<v>` without an end, as in `<v>5</c><c><v>6</v>`                            | `56`                  | The file is refused                                                        |
