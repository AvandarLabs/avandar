import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import { FollowFilterSwitch } from "./FollowFilterSwitch";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

/** One switch for all the page's filters, and one for each. */
export function FollowSwitches({
  block,
  filters,
  onChange,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  /** The page's filters. */
  filters: readonly DataPageDocument.Filter[];
  onChange: (changes: GadgetBlockChanges) => void;
}>): ReactNode {
  const { t } = useLingui();
  const { pageFilters } = block;
  const filterIds = filters.map(prop("id"));
  return (
    <>
      <Switch
        color="neutral.6"
        label={t`Follow page filters`}
        checked={pageFilters !== "none"}
        onChange={(event) => {
          onChange({
            pageFilters: event.currentTarget.checked ? undefined : "none",
          });
        }}
      />
      {filters.map((filter) => {
        return (
          <FollowFilterSwitch
            key={filter.id}
            filter={filter}
            pageFilters={pageFilters}
            filterIds={filterIds}
            onChange={onChange}
          />
        );
      })}
    </>
  );
}
