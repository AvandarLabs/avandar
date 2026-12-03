import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Usable-area labels appear after the tiles have cleared their travel region.
 */
export function UsableMeasures({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { usable } = getCapacityFromFloorTiles(input);
  return (
    <g data-usable-measures="" opacity={motion.reveal(frame, 108)}>
      <g>
        <ShelterCapacityCheckedLabel
          slotId="copy.usable"
          text={input.copy.usable}
        />
        <ShelterCapacityCheckedLabel
          slotId="values.usable"
          text={String(usable)}
        />
        <ShelterCapacityCheckedLabel
          slotId="copy.benchmark"
          text={input.copy.benchmark}
        />
        <ShelterCapacityCheckedLabel
          slotId="illustrativeAreaPerPlace"
          text={String(input.illustrativeAreaPerPlace)}
        />
        <ShelterCapacityCheckedLabel
          slotId="copy.areaUnit"
          text={input.copy.areaUnit}
        />
      </g>
    </g>
  );
}
