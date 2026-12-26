/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ConceptId,
  ConceptModel,
} from "$/models/ontology/Concept/Concept.types.ts";

export { ConceptParsers } from "$/models/ontology/Concept/ConceptParsers.ts";
export { ConceptModule as Concept } from "$/models/ontology/Concept/ConceptModule.ts";

/** Concept available to concept callers. */
export namespace Concept {
  /** Public type for t. */
  export type T<K extends keyof ConceptModel = "Read"> = ConceptModel[K];
  /** Public type for ID. */
  export type Id = ConceptId;
}
