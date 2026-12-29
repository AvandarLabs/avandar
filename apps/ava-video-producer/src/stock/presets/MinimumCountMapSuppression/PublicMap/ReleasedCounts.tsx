import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CountLabel } from "../CountLabel";
import { useCountType } from "../useCountType";
import { getReleasePlace } from "./getReleasePlace";
import { ReleaseMask } from "./ReleaseMask";
import type { PublicCell } from "../makePublicCellsFromInput";
import type { ReactNode } from "react";

type Props = { cells: readonly PublicCell[]; frame: number; id: string };

/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;

/** Counts the rule lets out, each on its way from its gate to its own card. */
export function ReleasedCounts({
  cells,
  frame,
  id,
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const { fontSize, drop } = useCountType();
  const rise = FIGURE_MIDDLE * fontSize;
  const released = cells.filter(propEq("status", "released"));
  return released.map(({ id: cellId, index, value = 0 }, order) => {
    const { x, middleY, hasLanded } = getReleasePlace({
      ...{ released, order, frame, easing: travel.easing },
      restRise: rise - drop,
    });
    const maskId = `${id}-release-${index}`;
    return (
      <g key={cellId} data-release-cell={index} data-released-count={value}>
        {hasLanded ? undefined : <ReleaseMask id={maskId} index={index} />}
        <g clipPath={hasLanded ? undefined : `url(#${maskId})`}>
          <CountLabel
            {...{ value, x, fontSize }}
            y={middleY + rise}
            fit={{
              slotId: `cells.${index}.public.count`,
              fieldPath: ["cells", index, "count"],
            }}
          />
        </g>
      </g>
    );
  });
}
