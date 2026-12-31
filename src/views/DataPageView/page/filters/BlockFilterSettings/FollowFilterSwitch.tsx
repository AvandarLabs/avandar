import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import { followPageFilter } from "@/views/DataPageView/page/filters/followPageFilter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

/** Whether one block follows one of the page's filters. */
export function FollowFilterSwitch({
  filter,
  pageFilters,
  filterIds,
  onChange,
}: Readonly<{
  filter: DataPageDocument.Filter;

  /** Which of the page's filters the block follows. */
  pageFilters: DataPageDocument.GadgetBlock["pageFilters"];

  /** Every one of the page's filters. */
  filterIds: string[];
  onChange: (changes: GadgetBlockChanges) => void;
}>): ReactNode {
  const { t } = useLingui();
  const { id, label } = filter;
  return (
    <Switch
      ms="md"
      color="neutral.6"
      label={t`Follow ${label}`}
      checked={pageFilters !== "none" && !pageFilters?.except.includes(id)}
      onChange={(event) => {
        onChange({
          pageFilters: followPageFilter({
            pageFilters,
            filterId: id,
            isFollowed: event.currentTarget.checked,
            filterIds,
          }),
        });
      }}
    />
  );
}
