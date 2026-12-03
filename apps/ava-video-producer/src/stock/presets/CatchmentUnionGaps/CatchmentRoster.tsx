import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import { HouseholdRecord } from "./HouseholdRecord";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  progress: number;
  accent: string;
  slots: readonly TextSlot[];
};
/**
 * Individually keyed homes remain visible even when coordinate anchors
 * coincide.
 */
export function CatchmentRoster({
  input,
  progress,
  accent,
  slots,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.households.map((household, index) => {
        return (
          <HouseholdRecord
            key={household.id}
            household={household}
            index={index}
            progress={progress}
            accent={accent}
            gapEmphasis={input.gapEmphasis}
            slots={slots}
            covered={input.catchments.some(({ polygon }) => {
              return (
                PlanarPolygon.getPointClassification({
                  point: [household.x, household.y],
                  polygon,
                }) === "inside"
              );
            })}
          />
        );
      })}
    </g>
  );
}
