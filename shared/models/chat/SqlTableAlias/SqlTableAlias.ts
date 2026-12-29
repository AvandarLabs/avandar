/* oxlint-disable typescript/no-namespace, import/export */
import type {
  SqlTableAliasConcept,
  SqlTableAliasConceptAttribute,
  SqlTableAliasConceptStatus,
  SqlTableAliasDataset,
  SqlTableAliasT,
} from "$/models/chat/SqlTableAlias/SqlTableAlias.types.ts";

export { SqlTableAliasModule as SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAliasModule.ts";

/** SQL table alias available to SQL table alias callers. */
export namespace SqlTableAlias {
  /** Public type for t. */
  export type T = SqlTableAliasT;
  /** Public type for dataset. */
  export type Dataset = SqlTableAliasDataset;
  /** Public type for concept. */
  export type Concept = SqlTableAliasConcept;
  /** Public type for concept attribute. */
  export type ConceptAttribute = SqlTableAliasConceptAttribute;
  /** Public type for concept status. */
  export type ConceptStatus = SqlTableAliasConceptStatus;
}
