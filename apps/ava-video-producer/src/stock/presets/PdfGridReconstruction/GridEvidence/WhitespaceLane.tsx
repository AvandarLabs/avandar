import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Box } from "../gridLayoutHelpers";
import type { Division } from "../gridScheduleHelpers";
import type { useGridEvidence } from "./useGridEvidence";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useGridEvidence>,
  "strength" | "getProgress"
> &
  Readonly<{
    division: Division;
    index: number;
    numDivisions: number;
    /** The whole lane. */
    box: Box;
  }>;

/** An empty lane between the words, filled from its start as it is found. */
export function WhitespaceLane({
  strength,
  getProgress,
  division,
  index,
  numDivisions,
  box,
}: Props): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const progress = getProgress({ division, index, numDivisions });
  const [reachX, reachY] = division === "rows" ? [progress, 1] : [1, progress];
  return (
    <g data-evidence={division}>
      <rect
        {...box}
        fill={highlight}
        fillOpacity={scales.wash(atomic.opacity["10"])}
      />
      {progress > 0 ? (
        <g data-trace={division} opacity={strength}>
          <rect
            {...box}
            width={box.width * reachX}
            height={box.height * reachY}
            fill={highlight}
            fillOpacity={scales.wash(atomic.opacity["40"])}
          />
        </g>
      ) : undefined}
    </g>
  );
}
