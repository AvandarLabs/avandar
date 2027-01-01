import { GadgetFilterLine } from "./GadgetFilterLine";
import { isNothingForChoice } from "./isNothingForChoice";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { useDataFrameEditing } from "./useDataFrameEditing";
import type { useDataFrameState } from "./useDataFrameState";
import type { ReactNode } from "react";

type Props = GadgetFrameProps &
  Pick<ReturnType<typeof useDataFrameState>, "shown" | "state"> &
  Pick<
    ReturnType<typeof useDataFrameEditing>,
    "addedFilterId" | "closeAddedFilter"
  >;

/**
 * A data block's filter line, which speaks of the result on screen rather than
 * of one still loading.
 */
export function DataFrameFilterLine({
  block,
  shown,
  state,
  closeAddedFilter,
  ...lineProps
}: Readonly<Props>): ReactNode {
  return (
    <GadgetFilterLine
      {...lineProps}
      {...shown}
      currentBlock={block}
      onAddedClose={closeAddedFilter}
      isShowingResult={
        state.kind === "ready" && !isNothingForChoice({ state, ...shown })
      }
    />
  );
}
