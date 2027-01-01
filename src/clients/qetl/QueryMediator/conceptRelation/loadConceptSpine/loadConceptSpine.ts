import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { Concept } from "$/models/ontology/Concept/Concept";
import { ConceptStatusColumn } from "$/models/queries/ConceptStatusColumn/ConceptStatusColumn";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { toCsvRows } from "@/clients/qetl/QueryMediator/conceptRelation/toCsvRows/toCsvRows";
import type { ConceptRelationRef } from "$/models/relations/RelationRef/RelationRef.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { ConceptSpineRow } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

/**
 * The spine table's name suffix, and the two columns it carries.
 *
 * `concept_<id>__individuals` deliberately keeps the `concept_` prefix:
 * `RelationRef.fromTableName` strips that prefix and then tests
 * `<id>__individuals` for UUID shape, which fails, so the spine resolves to
 * `undefined` rather than to the concept it belongs to. A name that resolved to
 * a relation would make the SQL analyzer treat the spine as a queryable
 * relation and try to load it.
 *
 * The status column takes the Data Explorer column's name, so the spine, the
 * view, and the column a user picks all say `status`.
 */
const SPINE_TABLE_SUFFIX = "__individuals";
const SPINE_KEY_COLUMN = Concept.RECORD_KEY_COLUMN_NAME;
const SPINE_STATUS_COLUMN = ConceptStatusColumn.COLUMN_NAME;

/** Names the spine table that holds one concept's authoritative rows. */
export function getConceptSpineTableNameFromRef(
  ref: Readonly<ConceptRelationRef>,
): string {
  return `${RelationRef.toTableName(ref)}${SPINE_TABLE_SUFFIX}`;
}

/**
 * Rejects an `external_id` that cannot survive the trip into DuckDB.
 *
 * This obligation belongs here and nowhere else. `toCsvColumn` quotes an empty
 * field as `""`, which keeps the row, but DuckDB's CSV reader maps a quoted
 * empty field to NULL, so an empty id arrives as a NULL key that matches no
 * contributing dataset row: the individual survives with every attribute NULL,
 * which reads as "we know nothing about them" rather than as the data error it
 * is. The CSV writer cannot fix that, because it does not know what the column
 * means; `toCsvColumn`'s tests assert the limitation deliberately.
 *
 * Loud rather than skipped, because dropping the row would change the
 * relation's grain silently and quietly disagree with `individuals`, whose
 * `external_id` is `not null` in Postgres and therefore should never be empty
 * in the first place.
 */
function _assertExternalIdsLoadable(
  options: Readonly<{
    spineRows: readonly ConceptSpineRow[];
    ref: ConceptRelationRef;
  }>,
): void {
  const emptyIdCount = options.spineRows.filter((row) => {
    return row.externalId === "";
  }).length;
  if (emptyIdCount > 0) {
    throw new Error(
      `Concept '${options.ref.id}' has ${emptyIdCount} individual(s) with an ` +
        `empty external_id, which cannot be matched to any dataset row. Fix ` +
        `the individuals rather than querying the concept.`,
    );
  }
}

/**
 * Creates an empty spine, for a concept that has no individuals yet.
 *
 * A separate path because `loadCsv` throws on a file with zero rows, by design:
 * for a dataset, zero rows means the sniff got the dialect wrong. For a concept
 * it means nobody has generated individuals, which is an ordinary state and
 * must answer with an empty relation rather than fail the query.
 *
 * The drop goes through `dropTableViewAndFile` rather than a bare `CREATE OR
 * REPLACE`, because a previous non-empty load left a *view* over a registered
 * parquet file behind, and `CREATE OR REPLACE TABLE` over an existing view is
 * an error in DuckDB.
 */
async function _createEmptyConceptSpine(
  options: Readonly<{
    spineTableName: string;
    datasetDuckDbLease: DatasetDuckDbLease;
    signal?: AbortSignal;
  }>,
): Promise<void> {
  await DuckDbClient.dropTableViewAndFile({
    tableOrViewName: options.spineTableName,
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
  options.signal?.throwIfAborted();
  await DuckDbClient.runRawQuery(
    `CREATE TABLE ${quoteSqlIdentifier(options.spineTableName)} ` +
      `(${quoteSqlIdentifier(SPINE_KEY_COLUMN)} VARCHAR, ` +
      `${quoteSqlIdentifier(SPINE_STATUS_COLUMN)} VARCHAR)`,
    {
      datasetDuckDbLease: options.datasetDuckDbLease,
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
}

/**
 * Loads one concept's authoritative rows into DuckDB as its relation's spine.
 *
 * The spine is what makes the concept relation's grain one row per individual:
 * the view's `FROM` is this table alone and every attribute is a correlated
 * scalar subquery, so nothing downstream can multiply or drop a row. Postgres
 * already guarantees the grain through `unique (concept_id, external_id)` on
 * `individuals`, and this path neither de-duplicates nor filters, so the
 * guarantee carries through.
 *
 * The rows travel as CSV text rather than as a `VALUES` list because
 * `external_id` is user data: inlining it would mean escaping user text into
 * SQL, which no concept SQL does.
 *
 * Both columns are pinned to `VARCHAR` rather than sniffed. The key because
 * `individuals.external_id` is `text` in Postgres and a sniffed type would vary
 * with the data: all-numeric ids would arrive as `BIGINT` on one concept and as
 * `VARCHAR` on the next. Every comparison against a dataset's key column casts
 * both sides to text (`getEntityKeyComparisonSql`), so a pinned `VARCHAR` is
 * the type that makes those comparisons mean what Postgres means. The status
 * because it is a name, whatever it looks like.
 *
 * **The caller must hold a lease covering the spine table's name**, not just
 * the contributing datasets': `loadCsv` coordinates on the table name it is
 * given. `createQetlQueryRunner` adds the planned spines' names to the lease it
 * takes; a nested virtual-dataset query that names a concept the outer query
 * does not will fail loudly on an insufficient lease rather than corrupt
 * anything.
 *
 * Reloading the whole spine on every query is right at demo scale (thousands of
 * individuals) and becomes the dominant cost in the tens of thousands. Caching
 * it belongs to the relation cache, keyed on the concept plus its records'
 * `updated_at`. A caller reading a few records restricts the spine instead
 * (`ConceptSpineRestriction`). Any such key must also include the spine
 * restriction, because a restricted spine must never answer an unrestricted
 * query.
 */
export async function loadConceptSpine(
  options: Readonly<{
    ref: ConceptRelationRef;
    spineRows: readonly ConceptSpineRow[];
    datasetDuckDbLease: DatasetDuckDbLease;
    signal?: AbortSignal;
  }>,
): Promise<string> {
  _assertExternalIdsLoadable(options);
  const spineTableName = getConceptSpineTableNameFromRef(options.ref);

  if (options.spineRows.length === 0) {
    await _createEmptyConceptSpine({
      spineTableName,
      signal: options.signal,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
    return spineTableName;
  }

  await DuckDbClient.loadCsv({
    ...(options.signal ? { signal: options.signal } : {}),
    tableName: spineTableName,
    fileText: toCsvRows({
      columnNames: [SPINE_KEY_COLUMN, SPINE_STATUS_COLUMN],
      rows: options.spineRows.map((row) => {
        return [row.externalId, row.statusName];
      }),
    }),
    columns: [
      [SPINE_KEY_COLUMN, "VARCHAR"],
      [SPINE_STATUS_COLUMN, "VARCHAR"],
    ],
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
  return spineTableName;
}
