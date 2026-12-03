import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BoundaryCheckedSlot } from "./BoundaryCheckedSlot";
import { ProtectedSlotBody } from "./ProtectedSlotBody";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  slot: Input["slots"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
  id: string;
};
/** Equal unchanged schedule blocks retain kinds, names and work commitments. */
export function ProtectedSlot({
  slot,
  index,
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const width = 860 / input.slots.length;
  const x = 50 + index * width;
  return (
    <g
      data-slot={slot.id}
      data-kind={slot.kind}
      data-commitment={slot.workLabel ?? ""}
      opacity={motion.ramp(frame, 12, motion.scale(26))}
    >
      <ProtectedSlotBody
        slot={slot}
        x={x}
        width={width}
        accent={accent}
        id={id}
      />
      {input.showSlotLabels ? (
        <g data-slot-label={slot.id}>
          <BoundaryCheckedSlot slotId={`slots.${index}.label`} />
        </g>
      ) : undefined}
      <BoundaryCheckedSlot slotId={`slots.${index}.kind`} />
      {slot.workLabel !== null ? (
        <BoundaryCheckedSlot slotId={`slots.${index}.workLabel`} />
      ) : undefined}
    </g>
  );
}
