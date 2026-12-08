import type { DatasetModel } from "$/models/datasets/Dataset/Dataset.types.ts";
import type { ConceptModel } from "$/models/ontology/Concept/Concept.types.ts";
import type { Model } from "@avandar/models";

/** Public type for query data source. */
export type QueryDataSource = DatasetModel["Read"] | ConceptModel["Read"];
/** Public type for query data source typed ID. */
export type QueryDataSourceTypedId = Model.TypedId<QueryDataSource>;
/** Public type for query data source ID. */
export type QueryDataSourceId = QueryDataSource["id"];
