import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";
/** Inputs for CatchmentSummary. */
type Props = { input: Input; accent: string; slots: readonly TextSlot[] };

/** Unique union membership and its complete denominator use the chosen unit. */
export function CatchmentSummary({ input, slots }: Readonly<Props>): ReactNode {
  const denominator = input.households.reduce((sum, home) => {
    return sum + (input.measure === "members" ? home.members : 1);
  }, 0);
  const covered = input.households
    .filter((home) => {
      return input.catchments.some(({ polygon }) => {
        return (
          PlanarPolygon.getPointClassification({
            point: [home.x, home.y],
            polygon,
          }) === "inside"
        );
      });
    })
    .reduce((sum, home) => {
      return sum + (input.measure === "members" ? home.members : 1);
    }, 0);
  const slotIds = [
    "copy.context",
    "copy.covered",
    "copy.uncovered",
    "copy.total",
    "summary.coveredCount",
    "summary.uncoveredCount",
    "summary.denominatorCount",
    `copy.${input.measure}`,
    "copy.overlap",
  ];
  return (
    <g data-covered={covered} data-denominator={denominator}>
      <CheckedLabels slots={slots} ids={slotIds} />
    </g>
  );
}
