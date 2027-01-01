import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AddFilterButton } from "@/views/DataPageView/page/filters/AddFilterButton/AddFilterButton";
import { FollowSwitches } from "@/views/DataPageView/page/filters/BlockFilterSettings/FollowSwitches";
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
  /** Called with the id of a filter just added for this block. */
  onAdded?: (filterId: string) => void;
};

/** Adds a filter for its target, or selects the block's existing filter. */
function _addOwnFilter({
  block,
  filter,
  onChange,
  onAdded,
}: Pick<Props, "block" | "onChange" | "onAdded"> & {
  filter: DataPageDocument.Filter;
}): void {
  const filters = block.ownFilters ?? [];
  const [target] = filter.targets;
  const kept = DataPageFilters.findByTarget({ filters, target });
  if (!kept) {
    onChange({ ownFilters: [...filters, filter] });
  }
  onAdded?.((kept ?? filter).id);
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
  onAdded,
}: Readonly<Props>): ReactNode {
  const opened = GadgetDescriptors.openBlock(block);
  const sql =
    opened?.isReady && opened.loadRequest.type === "rows"
      ? opened.loadRequest.sql
      : undefined;
  const hasData = !!opened && opened.sources.datasetIds.length > 0;
  const showFilters = filters.length > 0 || hasData;
  if (!showFilters || opened?.loadRequest.type === "none") {
    return null;
  }
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="sm" fw={500}>
        <Trans>Filters</Trans>
      </Text>
      {filters.length > 0 ? (
        <FollowSwitches {...{ block, filters, onChange }} />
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
            _addOwnFilter({ block, filter, onChange, onAdded });
          }}
        />
      ) : null}
    </Stack>
  );
}
