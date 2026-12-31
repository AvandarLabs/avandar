import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { focusBlock } from "./focusBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SkippedFilterLineData } from "./SkippedFilterPresentation";
import type { ReactNode } from "react";

type Props = {
  skipped: SkippedFilterLineData["skipped"];

  /** The data with a field of a filter's name, and those fields. */
  unlinked: NonNullable<SkippedFilterLineData["unlinked"]>;

  /** The page's filters and the block's own. */
  filters: readonly DataPageDocument.Filter[];
  /** Those of `filters` that are the block's own, a scope of their own. */
  ownFilters?: readonly DataPageDocument.Filter[];
  onChangeFilter: (filter: DataPageDocument.Filter) => void;
};

/** Makes a filter narrow the data that it does not target yet. */
export function LinkFilterButtons({
  skipped,
  unlinked,
  filters,
  ownFilters = [],
  onChangeFilter,
}: Readonly<Props>): ReactNode {
  const isSingle = skipped.length === 1;
  return skipped.map(({ filterId, label }) => {
    const filter = filters.find(({ id }) => {
      return id === filterId;
    });
    const peers = filters.filter((other) => {
      return ownFilters.includes(other) === ownFilters.includes(filter!);
    });
    const linked =
      filter &&
      DataPageFilters.addDataset({
        filter,
        datasetId: unlinked.datasetId,
        columnNames: unlinked.columnNames.filter((columnName) => {
          const target = { datasetId: unlinked.datasetId, columnName };
          return !DataPageFilters.findByTarget({ filters: peers, target });
        }),
      });
    return linked && linked.targets.length > filter.targets.length ? (
      <Button
        key={filterId}
        variant="default"
        size="compact-xs"
        onClick={(event) => {
          onChangeFilter(linked);
          // After the change: redrawing the page moves the block, which
          // takes focus from it.
          focusBlock(event.currentTarget);
        }}
      >
        {isSingle ? (
          <Trans>Filter this too</Trans>
        ) : (
          <Trans>Filter {label} too</Trans>
        )}
      </Button>
    ) : null;
  });
}
