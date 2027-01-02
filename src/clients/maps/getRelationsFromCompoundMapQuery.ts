import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { RelationRef } from "$/models/relations/RelationRef/RelationRef";

/**
 * Returns the relations in a joined or nested map query for dependency
 * checks, such as authorizing a live map. Throws if any are unidentifiable.
 * Simple queries need only their layer's declared source.
 */
export function getRelationsFromCompoundMapQuery(
  source: Readonly<StructuredQuery.Partial>,
): RelationRef.T[] {
  if (source.joins.length === 0 && source.nestedSubquery === undefined) {
    return [];
  }
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
    structuredQueryToSql(source),
  );
  if (analysis.kind !== "read" || analysis.internalTableNames.length > 0) {
    throw new Error("Cannot determine map query dependencies.");
  }
  return analysis.relations;
}
