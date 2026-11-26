import { SceneLabel } from "./SceneLabel";
import { getStormwaterDestinationOrder } from "./StormwaterStorageSpillTextGeometry";
import { WaterDestinationCaption } from "./WaterDestinationCaption";
import { WaterEquation } from "./WaterEquation";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Persistent compartment labels and exact supplied-volume accounting. */
export function WaterDestinations({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const order = getStormwaterDestinationOrder(input.overflowSide);
  return (
    <g>
      {order.map((key, index) => {
        return (
          <WaterDestinationCaption key={key} destination={key} index={index} />
        );
      })}
      <WaterEquation input={input} frame={frame} />
      <SceneLabel slotId="copy.disclaimer" />
    </g>
  );
}
