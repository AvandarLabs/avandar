# Typed Excel imports and a type contract for every dataset source

An analyst should be able to group requests by week, average a measure and map
coordinates as soon as a workbook is imported. One unexpected note far down a
column should cost that column its numeric type, never the note or the table.

This design covers new XLSX imports through the browser pipeline, including
reparse, recovery through the callable `resumeImport` mutation and local resync.
Automatic startup resume is tracked separately. It also requires every dataset source to
prove that saved column types and query results agree. Changes to the separate
desktop IPC reader, new type controls, repairing arbitrary text casts, data
migrations and evaluating formulas are outside this change.

## Approaches

| Approach | Consequence |
| --- | --- |
| Infer in DuckDB's Excel reader | A late string can abort a numeric read. The reader cannot take the required per-column schema. |
| Export display strings and sniff CSV | Formatting can round serials and decimals, strip the difference between identifiers and numbers, or hide late exceptions from the sample. |
| Scan cells in SheetJS and explicitly type normalized CSV | Chosen. An extra traversal of the selected cells buys a complete schema before Save and deterministic conversion without another Excel parser. |

## One table and one schema

The worker owns table selection, typing and normalization. The following
choices resolve ambiguities in the import behavior.

- Read the requested tab or the first tab when unspecified. Report an absent
  explicit tab instead of importing a different one on recovery. Return tab
  names for the picker. Keep the existing rejection of legacy XLS files.
- Start at the first row of the used range plus the nonnegative skip count.
  Consume one header row if enabled. End the table at the first entirely blank
  data row, as today's Parquet read does. A partially filled row stays. Ignore
  formatting-only padding and skipped titles when determining width. Include
  columns populated only late in the table and preserve internal gaps. Keep
  empty input on the existing empty-preview/error path.
- Use a single ordered list of names across all outputs. Keep sheet column
  letters without a header. Preserve header text, generate stable names for
  missing names and disambiguate duplicates including case collisions. Handle
  numeric and special keys without relying on JavaScript property order.
- Infer over **every data row** in this table, then emit normalized values
  using the final types. The first 200 rows are a preview limit only. A later
  change to the inferred type also changes how the first rows are represented.

| Evidence in nonblank cells | DuckDB type and behavior |
| --- | --- |
| Safe whole numbers | BIGINT |
| Other finite numbers, including a mix of whole and fractional numbers | DOUBLE, using round-trip numeric representation |
| Native booleans | BOOLEAN, including false |
| Calendar dates only | DATE |
| Any timestamp alongside compatible dates or serials | TIMESTAMP, promoting dates to midnight |
| Strings, incompatible families, or no evidence | VARCHAR, preserving strings verbatim including leading zeros |

Blank cells contribute no evidence and produce SQL NULL. Preserve a stored
empty string separately from missing data. Use cached formula results. Preserve
Excel errors as text when present. When a column widens, serialize its existing
values consistently, with round-trip numbers, recognizable booleans and ISO
calendar values for explicit dates. Never discard a row, substitute NULL for a
failed conversion or infer the neighboring columns as text because one changed.
Show the resulting Text type through the normal preview and summary. There is
no extra warning or confirmation for a mixed column.

### Dates and serials

A native workbook date or a numeric cell with a calendar format establishes
date evidence. Inspect the original format and value before formatting.
A time component in the format or a fractional day means timestamp, even
if the displayed date hides the time. Preserve midnight timestamps. Time-only
and elapsed-time formats alone supply no calendar evidence and must not invent
dates. Keep their numeric values as numbers in isolation.

In a column with calendar evidence, also decode unformatted finite numeric
cells that are valid serials under that workbook's calendar. This covers two
datetimes and 91 plain fractional serials in either order. An explicitly
non-calendar measure such as a percentage or currency mixed with dates
widens the column to text. With **no** calendar evidence even 46352.537541331018
stays numeric. Headers, magnitude and date-like strings alone are insufficient.
A stray date format in a measure column can be ambiguous. The typed preview
makes this choice visible before Save.

Use workbook wall-clock components under the 1900 or 1904 date system. Use
ISO date and timezone-free timestamp representations with fractional seconds
to the nearest millisecond, carrying rounding into the next day when needed.
Avoid local timezone conversions. Treat impossible calendar values, including
the fictitious 1900 leap day, as a reason to widen to text, retaining their
raw number. Do not wrap dates or silently change the workbook epoch.

## Data flow and resources

The SheetJS worker returns the resolved sheet, ordered DuckDB schema, bounded
preview and transient CSV File or Blob. Keep dense parsing off the main
thread. Traverse worksheet cells directly and encode bounded chunks into
the file. The parsed workbook and normalized bytes can each scale with
input size. Avoid a second full row matrix, a workbook-sized JS string,
a second parse during normal import or a full buffer copy into WASM. Release
the worker and temporary files on completion, cancellation and error.

- Hand only the schema and bounded preview to the manual upload form.
  Render normalized dates as calendar values and fractional timestamps as
  times, including before the background job completes. Keep the existing
  mapping from DuckDB schema to original, detected and effective types on
  Save. The result must be correct in either Save/COPY order.
- Hand the matching file and schema directly to the background job. Use a
  browser file handle and explicit DuckDB CSV columns in order, with fixed
  dialect and no type sampling. Escape SQL names and literals, quote CSV
  values and double embedded quotes. Distinguish unquoted nulls from quoted
  empty strings, preserve newlines and whitespace, and avoid a second header
  or skip pass. Keep the existing lease, ZSTD Parquet COPY, reload, schema and
  row count checks. A failed conversion must surface through the existing
  failed-job path. Never report a partial or inconsistent result as ready.
- Persist only the usual original bytes and parse options for recovery.
  Rebuild from these on resume or on direct file/byte loads lacking a prepared
  result. Reparse with a different selection gets its own result and dataset
  identity. A stale result must never supply the new job. Keep current cleanup
  and source retention rules.
- Existing all-text datasets stay unchanged. Fresh import from the original
  workbook is the upgrade path. Never guess dates from old Parquet. Resync
  uses saved options and the same parser but preserves saved original and
  effective types, names, edits and dictionary bindings. Reconciliation may
  refresh detected types by original name only for eligible source columns.
  A legacy effective Text choice stays Text. Do not rewrite schema on open.

## Regression contract

Executed tests must exercise the production preparation and conversion
against real DuckDB, reopen the resulting Parquet and assert exact types,
values, null counts and row counts. Include whole and decimal neighbors,
booleans, padded text IDs, quoted/multiline values, late prose after 700
numbers, and late promotions beyond the preview. Cover calendar formats,
mixed serials, a numeric control of identical magnitude, both epochs,
invalid serials, timezones and fractional timestamps. Check selection,
headerless and duplicate names, skipped titles, interior blanks, end of
table, empty input, and wider late rows. Test saved metadata in both
completion orders, resume from bytes, resync with edits, cleanup on failure
and reparse. Exercise a multi-chunk input with bounded preview output.

Use an exhaustive Record keyed by DatasetSource.SourceType in type-checked
E2E code. Iterate the registry itself. Every adapter must reach the saved
dataset through the real user path. Use controlled test data and stub only
external boundaries. Share existing live connector setup and assertions.

| Source | Path |
| --- | --- |
| CSV | Upload and save a typed fixture |
| XLSX | Upload, inspect preview and save. Include serial dates, mixed datetimes and serials, booleans, blanks, late prose and an unaffected numeric neighbor |
| PDF | Review the extracted table and save it |
| Open data | Add a controlled listing through the catalog |
| Virtual | Create a linked dataset and inspect the linked result |
| Google Sheets | Import the selected tab using the live connector fixture |
| Postgres | Import the table with the real schema mapping, preserving intentional text transport |

For each source use known whole number, decimal, date and timestamp columns.
Assert the full Data Summary labels and calculated averages or temporal
coverage for each. Query the saved relation in Data Explorer for each
unmodified column's typeof and representative values, including a non-midnight
timestamp. Verify the values against fixture constants independent of importer
output. Exercise both added types in the live connector spec, including the
Postgres schema stub. Prove XLSX fallback by checking the retained last note
and row count alongside the typed neighbors. Returning all text for XLSX or
effective Postgres columns must fail these checks. Adding a source without
an adapter must fail type checking.

Update the new-source checklist, QETL architecture section 10.3, E2E rules,
review reference and review trigger. A new source or import path needs
fixture coverage even when the diff touches no E2E files. Names and counts
alone never qualify. Keep related importer documentation consistent.

The builder owns helper boundaries, chunk sizing, fixture construction and
test reuse. Preserve the existing public load contract and avoid changes to
unrelated connector behavior. Run each affected E2E spec separately.
