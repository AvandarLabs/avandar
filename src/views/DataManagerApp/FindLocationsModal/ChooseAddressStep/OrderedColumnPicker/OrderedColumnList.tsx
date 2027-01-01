import { List } from "@mantine/core";
import { moveListItem } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/moveListItem";
import { OrderedColumnRow } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/OrderedColumnRow";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { FocusAfterRemoval } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/useFocusAfterRemoval";

type Props = Readonly<{
  /** The id of the heading that names the list. */
  labelId: string;

  /** The chosen columns, most specific first. */
  columns: readonly DatasetColumn.T[];
  getRemoveButtonId: FocusAfterRemoval["getRemoveButtonId"];
  onBeforeRemove: FocusAfterRemoval["onBeforeRemove"];
  onChange: (columnIds: readonly DatasetColumn.Id[]) => void;
}>;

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

/** The chosen columns in order, each with buttons to move or remove it. */
export function OrderedColumnList(props: Props): JSX.Element {
  const { labelId, columns, getRemoveButtonId, onBeforeRemove, onChange } =
    props;
  // Positions in the list, so moves and removals line up with the rows shown.
  const shownColumnIds = columns.map((column) => {
    return column.id;
  });
  return (
    <List type="ordered" aria-labelledby={labelId} spacing={4}>
      {columns.map((column, index) => {
        return (
          <OrderedColumnRow
            key={column.id}
            column={column}
            isFirst={index === 0}
            isLast={index === columns.length - 1}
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
  );
}
