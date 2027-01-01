/* oxlint-disable typescript/no-namespace */
import type {
  DatasetColumnMappingId,
  DatasetColumnMappingModel,
} from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types.ts";

/** Dataset-column mappings used, for example, to trace case-type sources. */
export namespace DatasetColumnMapping {
  /** The mapping row for the requested CRUD operation. */
  export type T<K extends keyof DatasetColumnMappingModel = "Read"> =
    DatasetColumnMappingModel[K];
  /** Identifies one dataset-column mapping. */
  export type Id = DatasetColumnMappingId;
}
