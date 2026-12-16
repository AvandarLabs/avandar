import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useState } from "react";
import { getColumnNameProblem } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/getColumnNameProblem/getColumnNameProblem";
import { useColumnNameError } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useColumnNameError";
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

/** Renames the column when the field is left, if the name is usable. */
export function ColumnNameInput({
  draft,
  column,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const toError = useColumnNameError();
  const [name, setName] = useState(column.name);
  const problem = getColumnNameProblem({
    name,
    draft,
    exceptColumnId: column.id,
  });
  const commit = (): void => {
    if (problem === undefined && name.trim() !== column.name) {
      dispatch({
        type: "column_changed",
        columnId: column.id,
        changes: { name: name.trim() },
        context,
      });
    }
  };
  return (
    <TextInput
      size="xs"
      label={t`Name`}
      value={name}
      error={toError(problem, name)}
      onChange={(event) => {
        setName(event.currentTarget.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit();
        }
      }}
    />
  );
}
