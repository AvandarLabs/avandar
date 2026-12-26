/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ConceptStatusColorKey,
  ConceptStatusDraft,
  ConceptStatusId,
  ConceptStatusModel,
  ConceptStatusSaveErrorHint,
  ConceptStatusSavePayload,
  ConceptStatusSetIssue,
  ConceptStatusSetValue,
} from "$/models/ontology/ConceptStatus/ConceptStatus.types.ts";

export { ConceptStatusParsers } from "$/models/ontology/ConceptStatus/ConceptStatusParsers.ts";
export { ConceptStatusModule as ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatusModule/ConceptStatusModule.ts";

/** Concept status available to concept status callers. */
export namespace ConceptStatus {
  /** Public type for t. */
  export type T<K extends keyof ConceptStatusModel = "Read"> =
    ConceptStatusModel[K];
  /** Public type for ID. */
  export type Id = ConceptStatusId;
  /** Public type for color key. */
  export type ColorKey = ConceptStatusColorKey;
  /** Public type for draft. */
  export type Draft = ConceptStatusDraft;
  /** Public type for set value. */
  export type SetValue = ConceptStatusSetValue;
  /** Public type for set issue. */
  export type SetIssue = ConceptStatusSetIssue;
  /** Public type for save payload. */
  export type SavePayload = ConceptStatusSavePayload;
  /** Public type for save error hint. */
  export type SaveErrorHint = ConceptStatusSaveErrorHint;
}
