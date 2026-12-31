import { SkippedFilterLines } from "./SkippedFilterLines";
import { UnlinkedFilterLines } from "./UnlinkedFilterLines";
import type { ComponentProps, ReactNode } from "react";

/**
 * The lines about the filters that did not change a block. Only an author with
 * a filter that misses a field by name has the workspace's data read for them.
 */
export function ScopeFilterLines({
  isAuthor,
  skipped,
  ...lineProps
}: Readonly<
  Omit<ComponentProps<typeof SkippedFilterLines>, "getUnlinked">
>): ReactNode {
  const isNamingData =
    isAuthor &&
    skipped.some(({ reason }) => {
      return reason === "not_linked";
    });
  const Lines = isNamingData ? UnlinkedFilterLines : SkippedFilterLines;
  return <Lines {...lineProps} isAuthor={isAuthor} skipped={skipped} />;
}
