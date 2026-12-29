import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import {
  mapDraftAttribute,
  withAddedManualEntryAttribute,
  withAddedSourceDataset,
  withAttributeBucket,
  withAttributeValueShape,
  withKeyOrLabelColumn,
  withoutSourceDataset,
  withPrimaryKeyColumn,
  withReplacedSourceDataset,
  withSourceColumn,
} from "./caseTypeDraftReducerHelpers";
import type { ChatProposedCaseType } from "$/types/chat.types";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor";
import type { Dispatch, SetStateAction } from "react";

type SetDraft = Dispatch<SetStateAction<ChatProposedCaseType>>;

type IdentityActions = Pick<
  CaseTypeDraftEditor,
  "setName" | "setDescription" | "setAllowManualCreation" | "setLabelColumnId"
>;

type SourceDatasetActions = Pick<
  CaseTypeDraftEditor,
  | "setPrimaryKeyColumnId"
  | "removeSourceDataset"
  | "replaceSourceDataset"
  | "addSourceDataset"
  | "addSourceColumn"
>;

type AttributeActions = Pick<
  CaseTypeDraftEditor,
  | "setAttributeName"
  | "setAttributeValuePicker"
  | "setAttributeValueShape"
  | "setAttributeBucket"
  | "toggleAttribute"
>;

type ManualEntryActions = Pick<
  CaseTypeDraftEditor,
  "toggleManualEntryAttribute" | "addManualEntryAttribute"
>;

/** Builds draft identity mutation handlers. */
export function createIdentityDraftActions(
  setDraft: SetDraft,
): IdentityActions {
  return {
    setName: (name) => {
      setDraft((current) => {
        return { ...current, name };
      });
    },
    setDescription: (description) => {
      setDraft((current) => {
        return { ...current, description };
      });
    },
    setAllowManualCreation: (allowManualCreation) => {
      setDraft((current) => {
        return { ...current, allowManualCreation };
      });
    },
    setLabelColumnId: (columnId) => {
      setDraft((current) => {
        return {
          ...withKeyOrLabelColumn(current, columnId),
          labelColumnId: columnId,
        };
      });
    },
  };
}

/** Builds source dataset and join-key mutation handlers. */
export function createSourceDatasetDraftActions(
  setDraft: SetDraft,
): SourceDatasetActions {
  return {
    setPrimaryKeyColumnId: (datasetId, columnId, columnName) => {
      setDraft((current) => {
        return withPrimaryKeyColumn(current, datasetId, columnId, columnName);
      });
    },
    removeSourceDataset: (datasetId) => {
      setDraft((current) => {
        return withoutSourceDataset(current, datasetId);
      });
    },
    replaceSourceDataset: (datasetId, nextDatasetId) => {
      setDraft((current) => {
        return withReplacedSourceDataset(current, datasetId, nextDatasetId);
      });
    },
    addSourceDataset: (datasetId) => {
      setDraft((current) => {
        return withAddedSourceDataset(current, datasetId);
      });
    },
    addSourceColumn: (column) => {
      setDraft((current) => {
        return withSourceColumn(current, column);
      });
    },
  };
}

/** Builds mapped-attribute mutation handlers. */
export function createAttributeDraftActions(
  setDraft: SetDraft,
): AttributeActions {
  return {
    setAttributeName: (columnId, name) => {
      setDraft((current) => {
        return mapDraftAttribute(current, columnId, (attribute) => {
          return { ...attribute, name };
        });
      });
    },
    setAttributeValuePicker: (columnId, valuePickerRuleType) => {
      setDraft((current) => {
        return mapDraftAttribute(current, columnId, (attribute) => {
          return { ...attribute, valuePickerRuleType };
        });
      });
    },
    setAttributeValueShape: (columnId, valueShape) => {
      setDraft((current) => {
        return withAttributeValueShape(current, columnId, valueShape);
      });
    },
    setAttributeBucket: (columnId, bucket) => {
      setDraft((current) => {
        return withAttributeBucket(current, columnId, bucket);
      });
    },
    toggleAttribute: (columnId) => {
      setDraft((current) => {
        return mapDraftAttribute(current, columnId, (attribute) => {
          return { ...attribute, isIncluded: !attribute.isIncluded };
        });
      });
    },
  };
}

function _toggleManualEntryAttribute({
  draft,
  name,
}: {
  draft: ChatProposedCaseType;
  name: string;
}): ChatProposedCaseType {
  return {
    ...draft,
    manualEntryAttributes: draft.manualEntryAttributes.map((attribute) => {
      return attribute.name === name
        ? { ...attribute, isIncluded: !attribute.isIncluded }
        : attribute;
    }),
  };
}

/** Builds manual-entry field mutation handlers. */
export function createManualEntryDraftActions(
  setDraft: SetDraft,
): ManualEntryActions {
  return {
    toggleManualEntryAttribute: (name) => {
      setDraft((current) => {
        return _toggleManualEntryAttribute({ draft: current, name });
      });
    },
    addManualEntryAttribute: (name) => {
      const trimmedName = name.trim();
      if (
        trimmedName.length === 0 ||
        ConceptStatus.isReservedAttributeName(trimmedName)
      ) {
        return;
      }
      setDraft((current) => {
        return withAddedManualEntryAttribute(current, trimmedName);
      });
    },
  };
}
