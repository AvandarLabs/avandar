import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { AddColumnSelect } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/AddColumnSelect";
import { OrderedColumnList } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/OrderedColumnList";
import { useFocusAfterRemoval } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/useFocusAfterRemoval";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type Props = Readonly<{
  choices: readonly DatasetColumn.T[];
  selectedColumnIds: readonly DatasetColumn.Id[];
  onChange: (columnIds: readonly DatasetColumn.Id[]) => void;
}>;

function _findSelectedColumns(options: {
  choices: readonly DatasetColumn.T[];
  selectedColumnIds: readonly DatasetColumn.Id[];
}): DatasetColumn.T[] {
  return options.selectedColumnIds.flatMap((columnId) => {
    const column = options.choices.find(propEq("id", columnId));
    return column === undefined ? [] : [column];
  });
}

/**
 * The chosen address columns as an ordered list, most specific first, with
 * a select that adds another column. Order matters: each lookup that fails
 * drops the first column and tries the rest.
 */
export function OrderedColumnPicker({
  choices,
  selectedColumnIds,
  onChange,
}: Props): JSX.Element {
  const { t } = useLingui();
  const listLabelId = useId();
  const { addColumnId, getRemoveButtonId, onBeforeRemove } =
    useFocusAfterRemoval();
  const selectedColumns = _findSelectedColumns({ choices, selectedColumnIds });
  return (
    <Stack gap="xs">
      <Text
        id={listLabelId}
        size="sm"
        fw={500}
      >{t`Address columns, most specific first`}</Text>
      <OrderedColumnList
        labelId={listLabelId}
        columns={selectedColumns}
        getRemoveButtonId={getRemoveButtonId}
        onBeforeRemove={onBeforeRemove}
        onChange={onChange}
      />
      <AddColumnSelect
        id={addColumnId}
        choices={choices}
        selectedColumnIds={selectedColumnIds}
        onAdd={(columnId) => {
          onChange([...selectedColumnIds, columnId]);
        }}
      />
    </Stack>
  );
}
