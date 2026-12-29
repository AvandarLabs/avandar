import { useState } from "react";
import { makeStatusSetValueFromChatStatuses } from "@/views/OntologyDesignerApp/makeStatusSetValueFromChatStatuses/makeStatusSetValueFromChatStatuses";
import {
  createAttributeDraftActions,
  createIdentityDraftActions,
  createManualEntryDraftActions,
  createSourceDatasetDraftActions,
} from "./caseTypeDraftEditorActionHelpers";
import {
  buildSourceGroups,
  canCreateCaseTypeDraft,
  withStatusSet,
} from "./caseTypeDraftValidationHelpers";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type {
  ChatCaseBucketGrain,
  ChatCaseValuePickerRuleType,
  ChatCaseValueShape,
  ChatProposedCaseAttribute,
  ChatProposedCaseType,
} from "$/types/chat.types";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

/** One contributing dataset's attributes, for rendering the card per source. */
export type CaseTypeDraftSourceGroup = {
  datasetId: string;
  primaryKeyColumnId: string;
  attributes: ChatProposedCaseAttribute[];
};

/** Public type for case type draft editor. */
export type CaseTypeDraftEditor = {
  /** The draft as edited, with the card's status set written back into it. */
  draft: ChatProposedCaseType;
  /** The statuses the case type starts with, as the card edits them. */
  statusSet: ConceptStatus.SetValue;
  setStatusSet: (statusSet: ConceptStatus.SetValue) => void;
  canCreate: boolean;
  /** The draft's attributes grouped by the dataset each one reads. */
  sourceGroups: CaseTypeDraftSourceGroup[];
  setName: (name: string) => void;
  setDescription: (description: string) => void;
  setAllowManualCreation: (allowManualCreation: boolean) => void;
  /**
   * Sets the column that matches this dataset's rows to a case. When the
   * column is not yet a field, `columnName` is the name the new field starts
   * with. A missing name leaves the draft unchanged.
   */
  setPrimaryKeyColumnId: (
    datasetId: string,
    columnId: string,
    columnName?: string,
  ) => void;
  setLabelColumnId: (columnId: string) => void;
  removeSourceDataset: (datasetId: string) => void;
  /**
   * Swaps one contributing dataset for another and drops the columns that
   * came from the old one. The replacement has no join key until a column
   * is chosen. A dataset the draft already uses is left as it is.
   */
  replaceSourceDataset: (datasetId: string, nextDatasetId: string) => void;
  /**
   * Adds a dataset the draft can pull columns from. It has no join key until
   * a column is added or chosen. A dataset already listed is left as it is.
   */
  addSourceDataset: (datasetId: string) => void;
  /**
   * Maps one more column of a contributing dataset. The first column of a
   * dataset that has no join key becomes that key. A column already listed
   * is left as it is.
   */
  addSourceColumn: (
    column: Readonly<{
      datasetId: string;
      columnId: string;
      name: string;
    }>,
  ) => void;
  setAttributeName: (columnId: string, name: string) => void;
  setAttributeValuePicker: (
    columnId: string,
    valuePickerRuleType: ChatCaseValuePickerRuleType,
  ) => void;
  setAttributeValueShape: (
    columnId: string,
    valueShape: Exclude<ChatCaseValueShape, "bucketed_list">,
  ) => void;
  /**
   * Keeps one value per period for a column: sets its shape, its period,
   * and the date column that places each row in a period. A join key and
   * the label keep one value.
   */
  setAttributeBucket: (
    columnId: string,
    bucket: Readonly<{
      bucketGrain: ChatCaseBucketGrain;
      bucketColumnId: string | undefined;
    }>,
  ) => void;
  toggleAttribute: (columnId: string) => void;
  toggleManualEntryAttribute: (name: string) => void;
  addManualEntryAttribute: (name: string) => void;
};

type UseCaseTypeDraftEditorOptions = Readonly<{
  proposedDraft: ChatProposedCaseType;
  /**
   * Each source dataset's date and timestamp columns. A per-period field
   * may only group its rows by one of its own dataset's.
   */
  dateColumnOptionsByDatasetId: Readonly<
    Record<string, readonly DateColumnOption[]>
  >;
}>;

/**
 * Holds the user's edits to a proposed case type draft. Re-initializes when the
 * model proposes a revised draft, so a fresh proposal replaces stale local
 * edits rather than silently merging with them.
 *
 * The reset keys off the proposal's contents rather than its identity: callers
 * that rebuild an equivalent object on each render must not wipe out the edits
 * in progress.
 *
 * The status set is held beside the draft, with ids, because the status set
 * editor keys its rows by id. It is written back into `draft` by name, which
 * is how chat and the create path describe statuses.
 */
export function useCaseTypeDraftEditor(
  options: UseCaseTypeDraftEditorOptions,
): CaseTypeDraftEditor {
  const { proposedDraft, dateColumnOptionsByDatasetId } = options;
  const proposalKey = JSON.stringify(proposedDraft);
  const [draft, setDraft] = useState(proposedDraft);
  const [statusSet, setStatusSet] = useState<ConceptStatus.SetValue>(() => {
    return makeStatusSetValueFromChatStatuses(proposedDraft);
  });
  const [appliedProposalKey, setAppliedProposalKey] = useState(proposalKey);
  if (appliedProposalKey !== proposalKey) {
    setAppliedProposalKey(proposalKey);
    setDraft(proposedDraft);
    setStatusSet(makeStatusSetValueFromChatStatuses(proposedDraft));
  }

  return {
    draft: withStatusSet(draft, statusSet),
    sourceGroups: buildSourceGroups(draft),
    statusSet,
    setStatusSet,
    canCreate: canCreateCaseTypeDraft({
      draft,
      statusSet,
      dateColumnOptionsByDatasetId,
    }),
    ...createIdentityDraftActions(setDraft),
    ...createSourceDatasetDraftActions(setDraft),
    ...createAttributeDraftActions(setDraft),
    ...createManualEntryDraftActions(setDraft),
  };
}
