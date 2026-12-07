/* oxlint-disable typescript/no-namespace */
import type {
  PostgresTableDatasetId,
  PostgresTableDatasetModel,
  PostgresTableRelationKind,
} from "$/models/datasets/PostgresTableDataset/PostgresTableDataset.types.ts";

export { PostgresTableDatasetParsers } from "$/models/datasets/PostgresTableDataset/PostgresTableDatasetParsers.ts";

/** Postgres table dataset available to postgres table dataset callers. */
export namespace PostgresTableDataset {
  /** Public type for t. */
  export type T<K extends keyof PostgresTableDatasetModel = "Read"> =
    PostgresTableDatasetModel[K];
  /** Public type for ID. */
  export type Id = PostgresTableDatasetId;
  /** Public type for relation kind. */
  export type RelationKind = PostgresTableRelationKind;
}
