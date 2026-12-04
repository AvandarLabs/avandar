import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@mantine/core";
import type { NewDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { Dispatch, ReactNode } from "react";

type Props = {
  includedCount: number;
  entryCount: number;
  dispatch: Dispatch<NewDictionaryAction>;
};

/**
 * The header of the include column: a checkbox that is checked when every
 * entry is included and indeterminate when only some are. Clicking it
 * includes every entry, or leaves every entry out when all are included.
 */
export function SelectAllCheckbox({
  includedCount,
  entryCount,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const isAllIncluded = entryCount > 0 && includedCount === entryCount;
  const isSomeIncluded = includedCount > 0 && !isAllIncluded;
  return (
    <Checkbox
      aria-label={
        isAllIncluded ? t`Deselect all columns` : t`Select all columns`
      }
      checked={isAllIncluded}
      indeterminate={isSomeIncluded}
      onChange={() => {
        dispatch({
          type: "set_all_entries_included",
          isIncluded: !isAllIncluded,
        });
      }}
    />
  );
}
