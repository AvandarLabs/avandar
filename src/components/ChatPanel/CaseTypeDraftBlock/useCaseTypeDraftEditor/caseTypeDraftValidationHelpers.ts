import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import { hasJoinKey } from "./caseTypeDraftReducerHelpers";
import type { ChatProposedCaseType } from "$/types/chat.types";
import type { CaseTypeDraftSourceGroup } from "./useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

/**
 * The draft with the card's status set written back into it, so the draft the
 * card creates carries the statuses the user sees.
 */
export function withStatusSet(
  draft: ChatProposedCaseType,
  statusSet: ConceptStatus.SetValue,
): ChatProposedCaseType {
  const defaultStatus = statusSet.statuses.find((status) => {
    return status.id === statusSet.defaultStatusId;
  });
  return {
    ...draft,
    statuses: statusSet.statuses.map((status) => {
      return {
        name: status.name.trim(),
        description: status.description.trim(),
        color: status.color,
      };
    }),
    defaultStatusName: defaultStatus?.name.trim(),
  };
}

/** Groups draft attributes by their contributing source dataset. */
export function buildSourceGroups(
  draft: ChatProposedCaseType,
): CaseTypeDraftSourceGroup[] {
  return draft.sourceDatasets.map((sourceDataset) => {
    return {
      ...sourceDataset,
      attributes: draft.attributes.filter((attribute) => {
        return attribute.datasetId === sourceDataset.datasetId;
      }),
    };
  });
}

function _hasReservedAttributeName(draft: ChatProposedCaseType): boolean {
  return [...draft.attributes, ...draft.manualEntryAttributes].some(
    (attribute) => {
      return (
        attribute.isIncluded &&
        ConceptStatus.isReservedAttributeName(attribute.name)
      );
    },
  );
}

function _hasSourceWithoutJoinKey(draft: ChatProposedCaseType): boolean {
  return draft.sourceDatasets.some((sourceDataset) => {
    return !hasJoinKey(draft, sourceDataset);
  });
}

function _hasPeriodWithoutDateColumn({
  draft,
  dateColumnOptionsByDatasetId,
}: {
  draft: ChatProposedCaseType;
  dateColumnOptionsByDatasetId: Readonly<
    Record<string, readonly DateColumnOption[]>
  >;
}): boolean {
  return draft.attributes.some((attribute) => {
    if (!attribute.isIncluded || attribute.valueShape !== "bucketed_list") {
      return false;
    }
    const dateColumnOptions =
      dateColumnOptionsByDatasetId[attribute.datasetId] ?? [];
    return !dateColumnOptions.some((option) => {
      return option.value === attribute.bucketColumnId;
    });
  });
}

/** Whether the draft and status set are complete and valid to create. */
export function canCreateCaseTypeDraft(
  options: Readonly<{
    draft: ChatProposedCaseType;
    statusSet: ConceptStatus.SetValue;
    dateColumnOptionsByDatasetId: Readonly<
      Record<string, readonly DateColumnOption[]>
    >;
  }>,
): boolean {
  const { draft, statusSet, dateColumnOptionsByDatasetId } = options;
  return (
    draft.name.trim().length > 0 &&
    draft.sourceDatasets.length > 0 &&
    !_hasSourceWithoutJoinKey(draft) &&
    !_hasReservedAttributeName(draft) &&
    !_hasPeriodWithoutDateColumn({ draft, dateColumnOptionsByDatasetId }) &&
    ConceptStatus.findSetIssues({ value: statusSet }).length === 0
  );
}
