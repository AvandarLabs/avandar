import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Switch, Text } from "@mantine/core";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { AddFilterButton } from "@/views/DataPageView/page/filters/AddFilterButton/AddFilterButton";
import { followPageFilter } from "@/views/DataPageView/page/filters/followPageFilter/followPageFilter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = {
  block: DataPageDocument.GadgetBlock;
  /** The page's filters. */
  filters: readonly DataPageDocument.Filter[];
  data: GadgetDataSource;
  onChange: (changes: GadgetBlockChanges) => void;
};

/** One switch for all the page's filters, and one for each. */
function _FollowSwitches({
  block,
  filters,
  onChange,
}: Readonly<Omit<Props, "data">>): ReactNode {
  const { t } = useLingui();
  const { pageFilters } = block;
  const filterIds = filters.map(({ id }) => {
    return id;
  });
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
      {filters.map(({ id, label }) => {
        return (
          <Switch
            key={id}
            ms="md"
            color="neutral.6"
            label={t`Follow ${label}`}
            checked={
              pageFilters !== "none" && !pageFilters?.except.includes(id)
            }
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
      })}
    </>
  );
}

/**
 * The "Filters" section of a block's settings: which page filters it follows,
 * and adding a filter for this block alone.
 */
export function BlockFilterSettings({
  block,
  filters,
  data,
  onChange,
}: Readonly<Props>): ReactNode {
  const opened = GadgetDescriptors.openBlock(block);
  const sql =
    opened?.isReady && opened.loadRequest.type === "rows"
      ? opened.loadRequest.sql
      : undefined;
  const hasData = !!opened && opened.sources.datasetIds.length > 0;
  if (filters.length === 0 && !hasData) {
    return null;
  }
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="sm" fw={500}>
        <Trans>Filters</Trans>
      </Text>
      {filters.length > 0 ? (
        <_FollowSwitches {...{ block, filters, onChange }} />
      ) : null}
      {filters.length > 0 && sql && doesSqlShowShares(sql) ? (
        <Text size="xs" c="neutral.7">
          <Trans>Filtering changes what the shares are part of.</Trans>
        </Text>
      ) : null}
      {hasData ? (
        <AddFilterButton
          isForBlock
          data={data}
          getSources={() => {
            return opened.sources;
          }}
          onAdd={(filter) => {
            onChange({ ownFilters: [...(block.ownFilters ?? []), filter] });
          }}
        />
      ) : null}
    </Stack>
  );
}
