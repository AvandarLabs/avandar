import { SkippedFilterLine } from "./SkippedFilterLine";
import { SkippedFilterPresentation } from "./SkippedFilterPresentation";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { UnlinkedData } from "./SkippedFilterPresentation";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof SkippedFilterLine>,
  "currentBlock" | "filters" | "isAuthor" | "onChange" | "onChangeFilter"
> & {
  /** The block that is on screen, which these lines speak about. */
  block: DataPageDocument.GadgetBlock;
  skipped: BlockFilterScope["skipped"];
  /** Absent where no data is read to name what a filter does not target. */
  getUnlinked?: (filterId: string) => UnlinkedData | undefined;
};

/** Says which filters in use did not change a block, so that none is silent. */
export function SkippedFilterLines({
  block,
  skipped,
  getUnlinked = () => {
    return undefined;
  },
  ...lineProps
}: Readonly<Props>): ReactNode {
  const { isAuthor } = lineProps;
  return SkippedFilterPresentation.fromSkippedFilters({
    skipped,
    isAuthor,
    getUnlinked,
  }).map((line) => {
    return (
      <SkippedFilterLine
        key={line.skipped[0]!.filterId}
        line={line}
        isMap={block.kind === "map"}
        {...lineProps}
      />
    );
  });
}
