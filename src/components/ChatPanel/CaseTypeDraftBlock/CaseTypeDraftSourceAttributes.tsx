import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { CaseTypeDraftAttributeRow } from "./CaseTypeDraftAttributeRow/CaseTypeDraftAttributeRow";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type {
  CaseTypeDraftEditor,
  CaseTypeDraftSourceGroup,
} from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

type Props = {
  group: CaseTypeDraftSourceGroup;
  columnNamesById: Readonly<Record<string, string>>;
  labelColumnId: string | undefined;
  columnDataTypesById: Readonly<Record<string, AvaDataType.T>>;
  dateColumnOptions: readonly DateColumnOption[];
  editor: CaseTypeDraftEditor;
};

/** Mapped attribute rows for a contributing dataset, or an empty note. */
export function CaseTypeDraftSourceAttributes(
  props: Readonly<Props>,
): React.ReactNode {
  const { group, columnNamesById, editor } = props;
  if (group.attributes.length === 0) {
    return (
      <Text size="xs" c="dimmed">
        <Trans>No columns from this dataset.</Trans>
      </Text>
    );
  }
  return group.attributes.map((attribute) => {
    return (
      <CaseTypeDraftAttributeRow
        key={attribute.columnId}
        attribute={attribute}
        columnLabel={columnNamesById[attribute.columnId] ?? attribute.columnId}
        isPrimaryKey={attribute.columnId === group.primaryKeyColumnId}
        isLabelColumn={attribute.columnId === props.labelColumnId}
        columnDataType={props.columnDataTypesById[attribute.columnId]}
        dateColumnOptions={props.dateColumnOptions}
        editor={editor}
      />
    );
  });
}
