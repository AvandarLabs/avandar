import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { getDestinationSlot } from "./getDestinationSlot";
import { WaterDeposit } from "./WaterDeposit";
import { WaterLine } from "./WaterLine";
import type { OverflowSide } from "../stormwaterPlaces.constants";
import type { StormwaterState } from "../useStormwaterState";
import type { ReactNode } from "react";

type Props = {
  side: OverflowSide;
  crestY: number;
  /** The part of the storm that spills, from 0 to 1. */
  share: number;
  state: StormwaterState;
  color: string;
};

/** How far inside the basin the water sets out toward the crest. */
const RUN_UP = 10;

/**
 * The excess on its way over the crest, along the lower bank and down into
 * the trench, where it gathers from the moment it lands.
 */
export function WaterSpill({
  side,
  crestY,
  share,
  state,
  color,
}: Readonly<Props>): ReactNode {
  const { basin, trench } = STORMWATER_PLACES;
  const strokeWidth = useCappedStroke("emphasis");
  const groundEdge = useCappedStroke("default") / 2;
  // The water runs on the ground, so its lower edge is on the ground's line.
  const y = crestY - groundEdge - strokeWidth / 2;
  const points = [
    { x: basin.right - RUN_UP, y },
    { x: trench.fallX, y },
    { x: trench.fallX, y: trench.floor - groundEdge },
  ].map((point) => {
    return { ...point, x: getSidedX({ x: point.x, side }) };
  });
  return (
    <>
      <WaterDeposit
        destination="overflow"
        slot={getDestinationSlot({ destination: "overflow", side })}
        progress={state.spilled}
        {...{ share, color }}
      />
      <g data-crest="physical">
        <WaterLine {...{ points, color, strokeWidth }} progress={state.spill} />
      </g>
    </>
  );
}
