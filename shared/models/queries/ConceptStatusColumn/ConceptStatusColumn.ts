/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ConceptStatusColumnId,
  ConceptStatusColumnRead,
} from "$/models/queries/ConceptStatusColumn/ConceptStatusColumn.types.ts";

export { ConceptStatusColumnModule as ConceptStatusColumn } from "$/models/queries/ConceptStatusColumn/ConceptStatusColumnModule.ts";

/** Concept status column available to concept status column callers. */
export namespace ConceptStatusColumn {
  /** Public type for t. */
  export type T = ConceptStatusColumnRead;
  /** Public type for ID. */
  export type Id = ConceptStatusColumnId;
}
