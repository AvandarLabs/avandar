import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { followPageFilter } from "@/views/DataPageView/page/filters/followPageFilter";
import { focusBlock } from "./focusBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SkippedFilterLineData } from "./makeSkippedFilterLines";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = {
  skipped: SkippedFilterLineData["skipped"];
  currentBlock: DataPageDocument.GadgetBlock;
  filters: readonly DataPageDocument.Filter[];
  onChange: (changes: GadgetBlockChanges) => void;
};

/** Makes a block follow again the page filters turned off for it. */
export function TurnOnFilterButtons({
  skipped,
  currentBlock,
  filters,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const isSingle = skipped.length === 1;
  return skipped.map(({ filterId, label }) => {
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
