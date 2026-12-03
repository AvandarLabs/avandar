import { SceneLabel } from "./SceneLabel";
import { WaterDestinationKey } from "./WaterDestinationKey";
import type { WaterDestination } from "./waterDestinationKeys";
import type { ReactNode } from "react";

type Props = {
  destination: WaterDestination;
  index: number;
};

/**
 * The stable key owns both the authored caption and its exact conserved volume.
 */
export function WaterDestinationCaption({
  destination,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <g data-destination={destination}>
      <WaterDestinationKey
        destination={destination}
        location="caption"
        x={40 + index * 220}
        y={436}
      />
      <SceneLabel slotId={`copy.${destination}`} />
      <SceneLabel slotId={`destinations.${destination}.amount`} />
    </g>
  );
}
