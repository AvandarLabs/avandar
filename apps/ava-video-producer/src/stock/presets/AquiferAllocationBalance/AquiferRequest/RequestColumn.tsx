import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import { RefusedShare } from "./RefusedShare";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  /** The share of the request that is approved so far, from 0 to 1. */
  share: number;
  refused: number;
  showUnallocatedRequest: boolean;
};

const { x, top, bottom, width } = AQUIFER_PLACES.column;
const HEIGHT = bottom - top;

/** The whole request as a column. It fills up to the approved share. */
export function RequestColumn({
  frame,
  share,
  refused,
  showUnallocatedRequest,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const knobY = bottom - HEIGHT * share;
  return (
    <>
      <rect
        data-approved-share={share}
        {...{ x, width }}
        y={knobY}
        height={HEIGHT * share}
        fill={color.accentAlt}
      />
      <SteadyRect
        data-request-column
        {...{ x, width }}
        y={top}
        height={HEIGHT}
        fill="none"
        stroke={useHolderLine()}
        strokeWidth={useCappedStroke("hairline")}
      />
      {showUnallocatedRequest ? (
        <RefusedShare {...{ frame, knobY, refused }} />
      ) : undefined}
    </>
  );
}
