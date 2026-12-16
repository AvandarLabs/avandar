import { makeSegmentedControlItems } from "@avandar/ui";
import { identity, isDefined, makeObject, prop, propEq } from "@avandar/utils";
import { useCallback, useMemo, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useMap } from "@/lib/hooks/state/useMap";
import { removeItemWhere } from "@/lib/utils/arrays/removeItemWhere/removeItemWhere";
import { makeDefaultDatasetColumnAttribute } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type {
  AttributeFormValues,
  ConceptFormType,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { SegmentedControlItem } from "@mantine/core";

type DatasetColumnEntry = {
  dataset: Dataset.WithColumns;
  column: DatasetColumn.T;
};

/** State and actions for selecting dataset columns as concept attributes. */
export type DatasetColumnAttributesState = {
  allDatasets: readonly Dataset.WithColumns[] | undefined;
  addedColumns: DatasetColumn.Id[];
  addedAttributes: readonly AttributeFormValues[];
  attributeItems: SegmentedControlItem[];
  sourceDatasets: ConceptFormValues["sourceDatasets"];
  labelAttributeId: ConceptFormValues["labelAttributeId"];
  identifierColumnIds: ReadonlySet<DatasetColumn.Id>;
  selectedDatasetColumnId: DatasetColumn.Id | undefined;
  selectedAttributeId: ConceptAttribute.Id | undefined;
  selectedAttribute: AttributeFormValues | undefined;
  setSelectedDatasetColumnId: (id: DatasetColumn.Id | undefined) => void;
  setSelectedAttributeId: (id: ConceptAttribute.Id | undefined) => void;
  addDatasetColumnAsAttribute: () => void;
  removeAttribute: () => void;
};

function _getIdentifierColumnIds(
  sourceDatasets: ConceptFormValues["sourceDatasets"],
): ReadonlySet<DatasetColumn.Id> {
  return new Set(
    sourceDatasets.map(prop("primaryKeyColumnId")).filter(isDefined),
  );
}

function _keepKeyFieldsSingle(conceptForm: ConceptFormType): void {
  const { datasetColumnAttributes, sourceDatasets, labelAttributeId } =
    conceptForm.getValues();
  const identifierColumnIds = _getIdentifierColumnIds(sourceDatasets);
  datasetColumnAttributes.forEach((attribute, attributeIdx) => {
    const { datasetColumnId } = attribute.mappings.datasetColumn;
    const isKey =
      attribute.id === labelAttributeId ||
      (datasetColumnId !== undefined &&
        identifierColumnIds.has(datasetColumnId));
    if (isKey && (attribute.isArray || attribute.bucketGrain !== undefined)) {
      const path = `datasetColumnAttributes.${attributeIdx}` as const;
      conceptForm.setFieldValue(`${path}.isArray`, false);
      conceptForm.setFieldValue(`${path}.bucketGrain`, undefined);
      conceptForm.setFieldValue(
        `${path}.mappings.datasetColumn.bucketColumnId`,
        undefined,
      );
    }
  });
}

function _buildDatasetColumnLookup(
  allDatasets: readonly Dataset.WithColumns[] | undefined,
): Record<DatasetColumn.Id, DatasetColumnEntry> {
  if (!allDatasets) {
    return {};
  }
  return makeObject(
    allDatasets.flatMap((dataset) => {
      return dataset.columns.map((column) => {
        return { dataset, column };
      });
    }),
    { keyFn: prop("column.id"), valueFn: identity },
  );
}

function _removeUnusedSourceDataset({
  conceptForm,
  remainingAttributes,
  sourceDatasetId,
}: {
  conceptForm: ConceptFormType;
  remainingAttributes: readonly AttributeFormValues[];
  sourceDatasetId: Dataset.Id | undefined;
}): void {
  const isSourceDatasetStillUsed = remainingAttributes.some(
    propEq("mappings.datasetColumn.datasetId", sourceDatasetId),
  );
  if (!isSourceDatasetStillUsed && sourceDatasetId) {
    const sourceDatasetIdx = conceptForm
      .getValues()
      .sourceDatasets.findIndex(propEq("dataset.id", sourceDatasetId));
    conceptForm.removeListItem("sourceDatasets", sourceDatasetIdx);
  }
}

function useKeyFieldWatch(conceptForm: ConceptFormType): void {
  // The ID and title selects are uncontrolled, so a pick does not re-render
  // this block by itself. The watches trigger a re-render and keep the picked
  // field to one value.
  const [, setKeyPickCount] = useState(0);
  const onKeyPick = (): void => {
    _keepKeyFieldsSingle(conceptForm);
    setKeyPickCount((pickCount) => {
      return pickCount + 1;
    });
  };
  conceptForm.useFieldWatch("sourceDatasets", onKeyPick);
  conceptForm.useFieldWatch("labelAttributeId", onKeyPick);
}

type AttributeMapUpdater = ReturnType<
  typeof useMap<ConceptAttribute.Id, DatasetColumn.Id>
>[1];

type AddColumnActionOptions = {
  conceptForm: ConceptFormType;
  conceptId: Concept.Id;
  addedCount: number;
  datasetColumnLookup: Record<DatasetColumn.Id, DatasetColumnEntry>;
  selectedDatasetColumnId: DatasetColumn.Id | undefined;
  setSelectedAttributeId: (id: ConceptAttribute.Id | undefined) => void;
  updateAttributeToColumnMap: AttributeMapUpdater;
};

function _insertSourceDatasetIfMissing({
  conceptForm,
  dataset,
}: {
  conceptForm: ConceptFormType;
  dataset: Dataset.WithColumns;
}): void {
  const { sourceDatasets } = conceptForm.getValues();
  if (!sourceDatasets.some(propEq("dataset.id", dataset.id))) {
    conceptForm.insertListItem("sourceDatasets", {
      dataset,
      primaryKeyColumnId: undefined,
    });
  }
}

function useAddDatasetColumnAttribute(
  options: AddColumnActionOptions,
): () => void {
  const {
    conceptForm,
    conceptId,
    addedCount,
    datasetColumnLookup,
    selectedDatasetColumnId,
    setSelectedAttributeId,
    updateAttributeToColumnMap,
  } = options;

  return useCallback(() => {
    const entry = selectedDatasetColumnId
      ? datasetColumnLookup[selectedDatasetColumnId]
      : undefined;
    if (!entry) {
      return;
    }
    const newAttribute = makeDefaultDatasetColumnAttribute({
      conceptId,
      name: entry.column.name,
      dataset: entry.dataset,
      datasetColumn: entry.column,
    });
    updateAttributeToColumnMap.set(newAttribute.id, entry.column.id);
    if (addedCount === 0) {
      setSelectedAttributeId(newAttribute.id);
    }
    conceptForm.insertListItem("datasetColumnAttributes", newAttribute);
    _insertSourceDatasetIfMissing({ conceptForm, dataset: entry.dataset });
  }, [
    addedCount,
    conceptForm,
    conceptId,
    datasetColumnLookup,
    selectedDatasetColumnId,
    setSelectedAttributeId,
    updateAttributeToColumnMap,
  ]);
}

type RemoveDatasetColumnAttributeOptions = {
  conceptForm: ConceptFormType;
  addedAttributes: readonly AttributeFormValues[];
  selectedAttributeId: ConceptAttribute.Id | undefined;
  setSelectedAttributeId: (id: ConceptAttribute.Id | undefined) => void;
  updateAttributeToColumnMap: AttributeMapUpdater;
};

function useRemoveDatasetColumnAttribute(
  options: RemoveDatasetColumnAttributeOptions,
): () => void {
  const {
    conceptForm,
    addedAttributes,
    selectedAttributeId,
    setSelectedAttributeId,
    updateAttributeToColumnMap,
  } = options;

  return useCallback(() => {
    if (!selectedAttributeId) {
      return;
    }
    const selected = addedAttributes.find(propEq("id", selectedAttributeId));
    const sourceDatasetId = selected?.mappings.datasetColumn.datasetId;
    const newAttributes = removeItemWhere(
      addedAttributes,
      propEq("id", selectedAttributeId),
    );
    conceptForm.setFieldValue("datasetColumnAttributes", newAttributes);
    updateAttributeToColumnMap.delete(selectedAttributeId);
    setSelectedAttributeId(newAttributes[0]?.id);
    _removeUnusedSourceDataset({
      conceptForm,
      remainingAttributes: newAttributes,
      sourceDatasetId,
    });
  }, [
    conceptForm,
    addedAttributes,
    selectedAttributeId,
    setSelectedAttributeId,
    updateAttributeToColumnMap,
  ]);
}

type DatasetColumnLookups = {
  allDatasets: readonly Dataset.WithColumns[] | undefined;
  datasetColumnLookup: Record<DatasetColumn.Id, DatasetColumnEntry>;
  addedColumns: DatasetColumn.Id[];
  attributeItems: SegmentedControlItem[];
  updateAttributeToColumnMap: AttributeMapUpdater;
};

function useDatasetColumnLookups(
  addedAttributes: readonly AttributeFormValues[],
): DatasetColumnLookups {
  const [allDatasets] = DatasetClient.useGetAllDatasetsWithColumns();
  const datasetColumnLookup = useMemo(() => {
    return _buildDatasetColumnLookup(allDatasets);
  }, [allDatasets]);
  const [attributeToColumnMap, updateAttributeToColumnMap] = useMap<
    ConceptAttribute.Id,
    DatasetColumn.Id
  >();
  const addedColumns = useMemo(() => {
    return [...attributeToColumnMap.values()];
  }, [attributeToColumnMap]);
  const attributeItems = useMemo(() => {
    return makeSegmentedControlItems(addedAttributes, {
      valueFn: prop("id"),
      labelFn: prop("name"),
    });
  }, [addedAttributes]);

  return {
    allDatasets,
    datasetColumnLookup,
    addedColumns,
    attributeItems,
    updateAttributeToColumnMap,
  };
}

function _findSelectedAttribute({
  addedAttributes,
  selectedAttributeId,
}: {
  addedAttributes: readonly AttributeFormValues[];
  selectedAttributeId: ConceptAttribute.Id | undefined;
}): AttributeFormValues | undefined {
  return selectedAttributeId
    ? addedAttributes.find(propEq("id", selectedAttributeId))
    : undefined;
}

type DatasetColumnAttributeActionsOptions = {
  conceptForm: ConceptFormType;
  conceptId: Concept.Id;
  addedAttributes: readonly AttributeFormValues[];
  datasetColumnLookup: Record<DatasetColumn.Id, DatasetColumnEntry>;
  selectedDatasetColumnId: DatasetColumn.Id | undefined;
  selectedAttributeId: ConceptAttribute.Id | undefined;
  setSelectedAttributeId: (id: ConceptAttribute.Id | undefined) => void;
  updateAttributeToColumnMap: AttributeMapUpdater;
};

function useDatasetColumnAttributeActions(
  options: DatasetColumnAttributeActionsOptions,
): {
  addDatasetColumnAsAttribute: () => void;
  removeAttribute: () => void;
} {
  const addDatasetColumnAsAttribute = useAddDatasetColumnAttribute({
    ...options,
    addedCount: options.addedAttributes.length,
  });
  const removeAttribute = useRemoveDatasetColumnAttribute(options);
  return { addDatasetColumnAsAttribute, removeAttribute };
}

/**
 * Manages dataset column selection, attribute addition/removal, and key-field
 * locking for `DatasetColumnAttributesBlock`.
 */
export function useDatasetColumnAttributesState(
  conceptForm: ConceptFormType,
  conceptId: Concept.Id,
): DatasetColumnAttributesState {
  const [selectedDatasetColumnId, setSelectedDatasetColumnId] =
    useState<DatasetColumn.Id>();
  const [selectedAttributeId, setSelectedAttributeId] =
    useState<ConceptAttribute.Id>();
  const values = conceptForm.getValues();
  const addedAttributes = values.datasetColumnAttributes;
  const lookups = useDatasetColumnLookups(addedAttributes);
  const actions = useDatasetColumnAttributeActions({
    conceptForm,
    conceptId,
    addedAttributes,
    datasetColumnLookup: lookups.datasetColumnLookup,
    selectedDatasetColumnId,
    selectedAttributeId,
    setSelectedAttributeId,
    updateAttributeToColumnMap: lookups.updateAttributeToColumnMap,
  });
  useKeyFieldWatch(conceptForm);
  return {
    ...lookups,
    ...actions,
    addedAttributes,
    sourceDatasets: values.sourceDatasets,
    labelAttributeId: values.labelAttributeId,
    identifierColumnIds: _getIdentifierColumnIds(values.sourceDatasets),
    selectedDatasetColumnId,
    selectedAttributeId,
    selectedAttribute: _findSelectedAttribute({
      addedAttributes,
      selectedAttributeId,
    }),
    setSelectedDatasetColumnId,
    setSelectedAttributeId,
  };
}
