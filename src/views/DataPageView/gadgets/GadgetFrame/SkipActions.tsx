import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { followPageFilter } from "@/views/DataPageView/page/filters/followPageFilter";
import { focusBlock } from "./focusBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SkippedFilterLineData } from "./makeSkippedFilterLines";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = {
  line: SkippedFilterLineData;
  /** The block as it is now, which the buttons change. */
  currentBlock: DataPageDocument.GadgetBlock;
  /** The page's filters. */
  filters: readonly DataPageDocument.Filter[];
  /** Absent where the block cannot be changed, as is `onChangeFilter`. */
  onChange?: (changes: GadgetBlockChanges) => void;
  onChangeFilter?: (filter: DataPageDocument.Filter) => void;
};

/** What the author can do so that the block follows after all. */
export function SkipActions({
  line,
  currentBlock,
  filters,
  onChange,
  onChangeFilter,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { unlinked } = line;
  const { reason } = line.skipped[0]!;
  const isSingle = line.skipped.length === 1;
  if (reason === "turned_off" && onChange) {
    return line.skipped.map(({ filterId, label }) => {
      return (
        <Button
          key={filterId}
          variant="default"
          size="compact-xs"
          aria-label={t`Turn on ${label}`}
          onClick={(event) => {
            focusBlock(event.currentTarget);
            onChange({
              pageFilters: followPageFilter({
                pageFilters: currentBlock.pageFilters,
                filterId,
                isFollowed: true,
                filterIds: filters.map(({ id }) => {
                  return id;
                }),
              }),
            });
          }}
        >
          {isSingle ? <Trans>Turn on</Trans> : <Trans>Turn on {label}</Trans>}
        </Button>
      );
    });
  }
  if (reason !== "not_linked" || !unlinked || !onChangeFilter) {
    return null;
  }
  const allFilters = [...filters, ...(currentBlock.ownFilters ?? [])];
  return line.skipped.map(({ filterId, label }) => {
    const filter = allFilters.find(({ id }) => {
      return id === filterId;
    });
    return filter ? (
      <Button
        key={filterId}
        variant="default"
        size="compact-xs"
        onClick={(event) => {
          focusBlock(event.currentTarget);
          onChangeFilter(
            DataPageFilters.addDataset({
              filter,
              datasetId: unlinked.datasetId,
              columnNames: unlinked.columnNames,
            }),
          );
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
