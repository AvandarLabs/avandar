import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@mantine/core";
import { useState } from "react";
import { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/** Checkbox controlling whether the combined dataset adds source_dataset. */
export function SourceColumnCheckbox({
  draft,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isRefused, setIsRefused] = useState(false);
  const sourceColumnName = Crosswalk.SOURCE_COLUMN_NAME;
  const hasColumnNamedLikeIt = draft.columns.some((column) => {
    return column.name.trim().toLowerCase() === sourceColumnName;
  });
  return (
    <Checkbox
      label={t`Add a ${sourceColumnName} column`}
      description={t`Names the dataset each row came from.`}
      checked={draft.addsSourceColumn}
      error={
        isRefused && !draft.addsSourceColumn
          ? t`A column is already named ${sourceColumnName}. Rename it in Map each dataset first.`
          : undefined
      }
      onChange={(event) => {
        const addsSourceColumn = event.currentTarget.checked;
        if (addsSourceColumn && hasColumnNamedLikeIt) {
          setIsRefused(true);
          return;
        }
        setIsRefused(false);
        dispatch({
          type: "settings_changed",
          changes: { addsSourceColumn },
          context,
        });
      }}
    />
  );
}
