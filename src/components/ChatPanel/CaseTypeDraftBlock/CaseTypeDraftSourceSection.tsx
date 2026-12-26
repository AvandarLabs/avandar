import { Stack } from "@mantine/core";
import { CaseTypeDraftAddColumnSelect } from "./CaseTypeDraftAddColumnSelect";
import css from "./CaseTypeDraftCard.module.css";
import { CaseTypeDraftJoinKeySelect } from "./CaseTypeDraftJoinKeySelect";
import { CaseTypeDraftSourceAttributes } from "./CaseTypeDraftSourceAttributes";
import { CaseTypeDraftSourceHeader } from "./CaseTypeDraftSourceHeader";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type {
  CaseTypeDraftEditor,
  CaseTypeDraftSourceGroup,
} from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

type CatalogColumn = {
  id: string;
  name: string;
};

type Props = {
  group: CaseTypeDraftSourceGroup;
  datasetName: string;
  /** Datasets this section may switch to, including the one it already uses. */
  datasetOptions: ReadonlyArray<{ value: string; label: string }>;
  /** Catalog columns, including ones the draft did not map. */
  columns: readonly CatalogColumn[];
  columnNamesById: Readonly<Record<string, string>>;
  labelColumnId: string | undefined;
  /** Catalog column types, keyed by column id, for each row's value rules. */
  columnDataTypesById: Readonly<Record<string, AvaDataType.T>>;
  /** This dataset's date and timestamp columns, for per-period fields. */
  dateColumnOptions: readonly DateColumnOption[];
  editor: CaseTypeDraftEditor;
};

/**
 * One dataset contributing to the case type: which dataset it is, the column
 * its rows are matched on, and the attributes read from it. The dataset and
 * its columns can be swapped, removed, or extended, including when the draft
 * arrived with only one dataset.
 */
export function CaseTypeDraftSourceSection(
  props: Readonly<Props>,
): React.ReactNode {
  const { group, columns, columnNamesById, editor } = props;
  const unusedColumns = columns.filter((column) => {
    return !group.attributes.some((attribute) => {
      return attribute.columnId === column.id;
    });
  });

  return (
    <Stack gap={6} className={css.sourceSection}>
      <CaseTypeDraftSourceHeader
        datasetId={group.datasetId}
        datasetName={props.datasetName}
        datasetOptions={props.datasetOptions}
        onReplaceDataset={editor.replaceSourceDataset}
        onRemoveDataset={editor.removeSourceDataset}
      />
      <CaseTypeDraftJoinKeySelect
        group={group}
        columns={columns}
        columnNamesById={columnNamesById}
        onSelectPrimaryKey={editor.setPrimaryKeyColumnId}
      />
      <CaseTypeDraftSourceAttributes
        group={group}
        columnNamesById={columnNamesById}
        labelColumnId={props.labelColumnId}
        columnDataTypesById={props.columnDataTypesById}
        dateColumnOptions={props.dateColumnOptions}
        editor={editor}
      />
      <CaseTypeDraftAddColumnSelect
        datasetId={group.datasetId}
        datasetName={props.datasetName}
        unusedColumns={unusedColumns}
        onAddColumn={editor.addSourceColumn}
      />
    </Stack>
  );
}
