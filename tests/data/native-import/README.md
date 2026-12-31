# native-import

Sample files that the web app and the desktop app import, and what each of them
makes of them. `expected.json` is the one place that says so. Two tests read it:

| Test                                                                 | Checks                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/clients/DuckDbClient/__tests__/importParity.executed.test.ts`   | `web`, with the web's own functions on DuckDB 1.5.5 in Node            |
| `apps/desktop/query/tests/import/csv.rs`                             | `desktop`, or `web` where a sample has no `desktop`, with the real helper |

## Entries

- `file` is relative to the root of the repository. Some samples are files that
  other tests use too.
- `options` are what a person chose. What is left out is detected.
- `web` and `desktop` have a `table` and sometimes a `preview`. Either can be an
  `error`. The web's `Refused` stands for a message of the engine.
- `desktop` is there only when the two apps differ on purpose. Its `reason` says
  why.
- Every value in `rows` is the text that DuckDB gives it, in UTC. A table with
  more than 100 rows has `rowsSha256` instead, which covers the rows as lines of
  JSON.
- Without `preview`, a preview shows the columns and the first 200 rows of the
  table.

## Changing a sample

The `.csv` files here are generated:

```sh
node tests/data/native-import/makeTestImportData.ts
```

Then run both tests. Copy a new value into `expected.json` only after checking
that it is right, not because a test reports it.
