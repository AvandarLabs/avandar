import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** The resolved area-only comparison keeps shortfall and spare separate. */
export function CapacitySummary({
  input: _input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-capacity-summary="" opacity={motion.reveal(frame, 108)}>
      <g>
        <ShelterCapacityCheckedLabel slotId="copy.capacity" />
        <ShelterCapacityCheckedLabel slotId="values.equivalents" />
        <ShelterCapacityCheckedLabel slotId="copy.demand" />
        <ShelterCapacityCheckedLabel slotId="registeredPeople" />
        <ShelterCapacityCheckedLabel slotId="copy.shortfall" />
        <ShelterCapacityCheckedLabel slotId="values.shortfall" />
        <ShelterCapacityCheckedLabel slotId="copy.spare" />
        <ShelterCapacityCheckedLabel slotId="values.spare" />
      </g>
    </g>
  );
}
