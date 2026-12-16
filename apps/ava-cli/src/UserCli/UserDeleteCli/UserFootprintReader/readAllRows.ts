/**
 * The most rows PostgREST returns for one request, its `max_rows` setting. A
 * longer result is cut short without an error.
 */
const POSTGREST_MAX_ROWS = 1000;

/** Reads one page of rows, `fromRow` to `toRow` inclusive. */
type RowPageReader<Row> = (
  fromRow: number,
  toRow: number,
) => PromiseLike<Readonly<{ data: Row[] | null }>>;

async function _readRowsFrom<Row>(
  readPage: RowPageReader<Row>,
  fromRow: number,
): Promise<Row[]> {
  const { data } = await readPage(fromRow, fromRow + POSTGREST_MAX_ROWS - 1);
  const page = data ?? [];
  if (page.length < POSTGREST_MAX_ROWS) {
    return page;
  }
  // Each page starts where the previous one ended, so they run in sequence.
  const laterRows = await _readRowsFrom(readPage, fromRow + POSTGREST_MAX_ROWS);
  return [...page, ...laterRows];
}

/**
 * Reads every row a PostgREST query matches, one `max_rows` page at a time,
 * so no row past the first 1,000 is lost. `UserFootprintReader` and
 * `OtherWorkspaceFactsReader` read each list whose length depends on the user
 * through it, since a lost row could hide a fact that blocks the deletion.
 *
 * `readPage` must order its rows by a unique column, such as `id`, or the
 * pages can skip or repeat rows.
 */
export function readAllRows<Row>(readPage: RowPageReader<Row>): Promise<Row[]> {
  return _readRowsFrom(readPage, 0);
}
