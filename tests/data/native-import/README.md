# native-import

Sample files that the web app and the desktop app import, and what each of them
makes of them. `expected.json` is the one place that says so. These tests read
it:

| Test                                                                 | Checks                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/clients/DuckDbClient/__tests__/importParity.executed.test.ts`   | `web` of the CSV files, with the web's own functions on DuckDB 1.5.5 in Node |
| `apps/desktop/query/tests/import/csv.rs` and `workbook.rs`           | `desktop`, or `web` where a sample has no `desktop`, with the real helper |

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
