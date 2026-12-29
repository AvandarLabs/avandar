import { Paper, Stack } from "@mantine/core";
import { CaseTypeDraftCardBody } from "./CaseTypeDraftCardBody";
import { CaseTypeDraftCardFooter } from "./CaseTypeDraftCardFooter";
import { CaseTypeDraftCardHeader } from "./CaseTypeDraftCardHeader";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

type Props = {
  editor: CaseTypeDraftEditor;
  /** Workspace datasets the draft can switch to or join. */
  datasets: ReadonlyArray<{ id: string; name: string }>;
  /** Catalog columns keyed by dataset id, for join keys and added fields. */
  columnsByDatasetId: Readonly<
    Record<string, ReadonlyArray<{ id: string; name: string }>>
  >;
  /** Catalog dataset names, keyed by dataset id. */
  datasetNamesById: Readonly<Record<string, string>>;
  /** Catalog column names, keyed by column id, for the rows and pickers. */
  columnNamesById: Readonly<Record<string, string>>;
  /** Catalog column types, keyed by column id, for each row's value rules. */
  columnDataTypesById: Readonly<Record<string, AvaDataType.T>>;
  /**
   * Each source dataset's date and timestamp columns, for a per-period
   * field's date column picker.
   */
  dateColumnOptionsByDatasetId: Readonly<
    Record<string, readonly DateColumnOption[]>
  >;
  isCreating: boolean;
  /** Omitted when the user cannot create case types. */
  onCreate?: () => void;
  onDismiss: () => void;
};

function _buildLabelOptions({
  editor,
  columnNamesById,
}: {
  editor: CaseTypeDraftEditor;
  columnNamesById: Readonly<Record<string, string>>;
}): Array<{ value: string; label: string }> {
  return editor.draft.attributes
    .filter((attribute) => {
      return attribute.isIncluded;
    })
    .map((attribute) => {
      return {
        value: attribute.columnId,
        label: columnNamesById[attribute.columnId] ?? attribute.name,
      };
    });
}

/**
 * The editable case type draft the Case Manager model proposed. Every field
 * arrives prefilled, so confirming without edits is a valid path.
 *
 * Attributes are grouped by the dataset each reads, because a case type is
 * normally assembled from columns spread across several datasets rather than
 * being a view of one.
 */
export function CaseTypeDraftCard(props: Readonly<Props>): React.ReactNode {
  const { editor } = props;
  const labelOptions = _buildLabelOptions({
    editor,
    columnNamesById: props.columnNamesById,
  });

  return (
    <Paper withBorder shadow="xs" radius="md" p="md" bg="blue.0">
      <Stack gap="sm">
        <CaseTypeDraftCardHeader sourceCount={editor.sourceGroups.length} />
        <CaseTypeDraftCardBody
          editor={editor}
          datasets={props.datasets}
          columnsByDatasetId={props.columnsByDatasetId}
          datasetNamesById={props.datasetNamesById}
          columnNamesById={props.columnNamesById}
          columnDataTypesById={props.columnDataTypesById}
          dateColumnOptionsByDatasetId={props.dateColumnOptionsByDatasetId}
          labelOptions={labelOptions}
        />
        <CaseTypeDraftCardFooter
          isCreating={props.isCreating}
          canCreate={editor.canCreate}
          onCreate={props.onCreate}
          onDismiss={props.onDismiss}
        />
      </Stack>
    </Paper>
  );
}
