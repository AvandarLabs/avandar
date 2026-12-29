import { Stack } from "@mantine/core";
import { ColumnNameInput } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnNameInput";
import { RemoveColumnButton } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnSettings/RemoveColumnButton";
import { ColumnTypeSelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnTypeSelect";
import { EntrySelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/EntrySelect";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  column: CrosswalkDraft.Column;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/**
 * The selected column of the combined dataset itself: its name, the type
 * of an ungoverned column (a governed column's type follows its code list
 * and Labels or Codes), the dictionary entry that governs it, and Remove
 * column, unless it is the only column.
 */
export function ColumnSettings(props: Readonly<Props>): ReactNode {
  const { draft, column, context, dispatch } = props;
  return (
    <Stack gap="sm">
      <ColumnNameInput {...props} />
      {column.entryId ? null : (
        <ColumnTypeSelect
          value={column.dataType}
          onChange={(dataType) => {
            dispatch({
              type: "column_changed",
              columnId: column.id,
              changes: { dataType },
              context,
            });
          }}
        />
      )}
      <EntrySelect column={column} context={context} dispatch={dispatch} />
      <RemoveColumnButton draft={draft} column={column} dispatch={dispatch} />
    </Stack>
  );
}
