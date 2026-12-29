/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ConceptAttributeBucketedListEntry,
  ConceptAttributeBucketGrain,
  ConceptAttributeId,
  ConceptAttributeModel,
  ConceptAttributeValueShape,
} from "$/models/ontology/ConceptAttribute/ConceptAttribute.types.ts";
import type { Simplify } from "type-fest";

export { ConceptAttributeModule as ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttributeModule/ConceptAttributeModule.ts";

/** Concept attribute available to concept attribute callers. */
export namespace ConceptAttribute {
  /** Public type for t. */
  export type T<K extends keyof ConceptAttributeModel = "Read"> = Simplify<
    ConceptAttributeModel[K]
  >;
  /** Public type for ID. */
  export type Id = ConceptAttributeId;
  /** Public type for value shape. */
  export type ValueShape = ConceptAttributeValueShape;
  /** Public type for bucket grain. */
  export type BucketGrain = ConceptAttributeBucketGrain;
  /** Public type for bucketed list entry. */
  export type BucketedListEntry = ConceptAttributeBucketedListEntry;
}
