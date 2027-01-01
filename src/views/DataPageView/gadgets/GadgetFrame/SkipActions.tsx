import { LinkFilterButtons } from "./LinkFilterButtons";
import { TurnOnFilterButtons } from "./TurnOnFilterButtons";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SkippedFilterLineData } from "./SkippedFilterPresentation";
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
  const { skipped, unlinked } = line;
  const { reason } = skipped[0]!;
  if (reason === "turned_off" && onChange) {
    return (
      <TurnOnFilterButtons
        skipped={skipped}
        currentBlock={currentBlock}
        filters={filters}
        onChange={onChange}
      />
    );
  }
  if (reason !== "not_linked" || !unlinked || !onChangeFilter) {
    return null;
  }
  return (
    <LinkFilterButtons
      skipped={skipped}
      unlinked={unlinked}
      filters={[...filters, ...(currentBlock.ownFilters ?? [])]}
      ownFilters={currentBlock.ownFilters}
      onChangeFilter={onChangeFilter}
    />
  );
}
