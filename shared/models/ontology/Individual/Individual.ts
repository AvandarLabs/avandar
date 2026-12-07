/* oxlint-disable typescript/no-namespace */
import type {
  IndividualId,
  IndividualModel,
} from "$/models/ontology/Individual/Individual.types.ts";

export { IndividualParsers } from "$/models/ontology/Individual/IndividualParsers.ts";

/** Individual available to individual callers. */
export namespace Individual {
  /** Public type for t. */
  export type T<K extends keyof IndividualModel = "Read"> = IndividualModel[K];
  /** Public type for ID. */
  export type Id = IndividualId;
}
