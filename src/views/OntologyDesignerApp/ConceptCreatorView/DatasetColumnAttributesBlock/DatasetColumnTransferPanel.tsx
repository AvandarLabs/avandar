import { prop, propEq } from "@avandar/utils";
import { Box, Group } from "@mantine/core";
import { DatasetColumnMappingCreator } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/DatasetColumnMappingCreator";
import { DatasetColumnsColumn } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnsColumn";
import { DatasetColumnTransferButtons } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnTransferButtons";
import { SelectedAttributesList } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/SelectedAttributesList";
import type {
  AttributeFormValues,
  ConceptFormType,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { DatasetColumnAttributesState } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/useDatasetColumnAttributesState";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
  state: DatasetColumnAttributesState;
};

type SelectedAttributeMeta = {
  attribute: AttributeFormValues;
  attributeIdx: number;
  isIdentifierColumn: boolean;
  isLabelColumn: boolean;
};

function _getSelectedAttributeMeta(
  state: DatasetColumnAttributesState,
): SelectedAttributeMeta | undefined {
  const { addedAttributes, selectedAttribute } = state;
  if (!selectedAttribute) {
    return undefined;
  }
  const columnId = selectedAttribute.mappings.datasetColumn.datasetColumnId;
  return {
    attribute: selectedAttribute,
    attributeIdx: addedAttributes.findIndex(
      propEq("id", selectedAttribute.id),
    ),
    isIdentifierColumn:
      columnId !== undefined && state.identifierColumnIds.has(columnId),
    isLabelColumn: selectedAttribute.id === state.labelAttributeId,
  };
}

/**
 * Dual-list column picker and attribute mapping editor for
 * `DatasetColumnAttributesBlock`.
 */
export function DatasetColumnTransferPanel(
  props: Readonly<Props>,
): JSX.Element {
  const { conceptForm, conceptName, state } = props;
  const selected = _getSelectedAttributeMeta(state);

  return (
    <Group align="flex-start">
      <DatasetColumnsColumn
        allDatasets={state.allDatasets}
        addedColumns={state.addedColumns}
        onSelectDatasetColumn={state.setSelectedDatasetColumnId}
      />
      <DatasetColumnTransferButtons
        canAdd={Boolean(state.selectedDatasetColumnId)}
        canRemove={state.addedAttributes.length > 0}
        onAdd={state.addDatasetColumnAsAttribute}
        onRemove={state.removeAttribute}
      />
      <SelectedAttributesList
        conceptName={conceptName}
        attributeIds={state.addedAttributes.map(prop("id"))}
        attributeItems={state.attributeItems}
        selectedAttributeId={state.selectedAttributeId}
        onSelectAttribute={state.setSelectedAttributeId}
      />
      {selected ? (
        <Box pt="sm">
          <DatasetColumnMappingCreator
            key={selected.attribute.id}
            conceptForm={conceptForm}
            attributeIdx={selected.attributeIdx}
            attributeName={selected.attribute.name}
            columnDataType={selected.attribute.dataType}
            isIdentifierColumn={selected.isIdentifierColumn}
            isLabelColumn={selected.isLabelColumn}
          />
        </Box>
      ) : null}
    </Group>
  );
}
