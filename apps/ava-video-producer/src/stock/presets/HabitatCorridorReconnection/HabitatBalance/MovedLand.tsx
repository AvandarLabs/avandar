import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** Where the strip's land starts, as a share of the region. */
  from: number;
  /** How large it is, as a share of the region. */
  share: number;
};

const { afterY, height, width, x } = HABITAT_PLACES.band;
/** The tick in the gap between the bands. */
const TICK = { reach: 5, top: afterY - 8, tip: afterY - 1 };

/**
 * The land of the strip in the second band. It keeps its true width, however
 * narrow that is, and a tick shows where to look.
 */
export function MovedLand({ from, share }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const left = x + from * width;
  const middle = left + (share * width) / 2;
  return (
    <>
      <rect
        data-moved-land
        x={left}
        y={afterY}
        width={share * width}
        height={height}
        fill={color.accentAlt}
      />
      <path
        data-moved-tick
        d={`M${middle - TICK.reach} ${TICK.top} H${middle + TICK.reach} L${middle} ${TICK.tip} Z`}
        fill={color.accentAlt}
      />
    </>
  );
}
