import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Usable-area labels appear after the tiles have cleared their travel region.
 */
export function UsableMeasures({
  input: _input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-usable-measures="" opacity={motion.reveal(frame, 108)}>
      <g>
        <ShelterCapacityCheckedLabel slotId="copy.usable" />
        <ShelterCapacityCheckedLabel slotId="values.usable" />
        <ShelterCapacityCheckedLabel slotId="copy.benchmark" />
        <ShelterCapacityCheckedLabel slotId="illustrativeAreaPerPlace" />
        <ShelterCapacityCheckedLabel slotId="copy.areaUnit" />
      </g>
    </g>
  );
}
