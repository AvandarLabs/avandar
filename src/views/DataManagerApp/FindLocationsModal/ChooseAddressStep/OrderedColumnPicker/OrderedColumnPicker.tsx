import { useLingui } from "@lingui/react/macro";
import { List, Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { AddColumnSelect } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/AddColumnSelect";
import { moveListItem } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/moveListItem";
import { OrderedColumnRow } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/OrderedColumnRow";
import { useFocusAfterRemoval } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/useFocusAfterRemoval";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { FocusAfterRemoval } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/useFocusAfterRemoval";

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
    const column = options.choices.find((choice) => {
      return choice.id === columnId;
    });
    return column === undefined ? [] : [column];
  });
}

function _createRowHandlers(options: {
  index: number;
  selectedColumnIds: readonly DatasetColumn.Id[];
  onChange: (columnIds: readonly DatasetColumn.Id[]) => void;
  onBeforeRemove: FocusAfterRemoval["onBeforeRemove"];
}): { onMoveUp: () => void; onMoveDown: () => void; onRemove: () => void } {
  const { index, selectedColumnIds, onBeforeRemove, onChange } = options;
  const moveTo = (toIndex: number): void => {
    onChange(
      moveListItem({ items: selectedColumnIds, fromIndex: index, toIndex }),
    );
  };
  return {
    onMoveUp: () => {
      moveTo(index - 1);
    },
    onMoveDown: () => {
      moveTo(index + 1);
    },
    onRemove: () => {
      onBeforeRemove({ index, selectedColumnIds });
      onChange(
        selectedColumnIds.filter((_columnId, columnIndex) => {
          return columnIndex !== index;
        }),
      );
    },
  };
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
  // Positions in the list, so moves and removals line up with the rows shown.
  const shownColumnIds = selectedColumns.map((column) => {
    return column.id;
  });
  return (
    <Stack gap="xs">
      <Text
        id={listLabelId}
        size="sm"
        fw={500}
      >{t`Address columns, most specific first`}</Text>
      <List type="ordered" aria-labelledby={listLabelId} spacing={4}>
        {selectedColumns.map((column, index) => {
          return (
            <OrderedColumnRow
              key={column.id}
              column={column}
              isFirst={index === 0}
              isLast={index === selectedColumns.length - 1}
              removeButtonId={getRemoveButtonId(column.id)}
              {..._createRowHandlers({
                index,
                selectedColumnIds: shownColumnIds,
                onChange,
                onBeforeRemove,
              })}
            />
          );
        })}
      </List>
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
