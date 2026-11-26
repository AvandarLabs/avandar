import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** The resolved area-only comparison keeps shortfall and spare separate. */
export function CapacitySummary({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const values = getCapacityFromFloorTiles(input);
  return (
    <g data-capacity-summary="" opacity={motion.reveal(frame, 108)}>
      <g>
        <ShelterCapacityCheckedLabel
          slotId="copy.capacity"
          text={input.copy.capacity}
        />
        <ShelterCapacityCheckedLabel
          slotId="values.equivalents"
          text={String(values.equivalents)}
        />
        <ShelterCapacityCheckedLabel
          slotId="copy.demand"
          text={input.copy.demand}
        />
        <ShelterCapacityCheckedLabel
          slotId="registeredPeople"
          text={String(input.registeredPeople)}
        />
        <ShelterCapacityCheckedLabel
          slotId="copy.shortfall"
          text={input.copy.shortfall}
        />
        <ShelterCapacityCheckedLabel
          slotId="values.shortfall"
          text={String(values.shortfall)}
        />
        <ShelterCapacityCheckedLabel
          slotId="copy.spare"
          text={input.copy.spare}
        />
        <ShelterCapacityCheckedLabel
          slotId="values.spare"
          text={String(values.spare)}
        />
      </g>
    </g>
  );
}
