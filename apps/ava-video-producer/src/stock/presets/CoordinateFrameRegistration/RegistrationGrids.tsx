import { RegistrationGrid } from "./RegistrationGrid";
import { RegistrationLabels } from "./RegistrationLabels";
import { useRegistrationTextSlots } from "./useRegistrationTextSlots";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Both coordinate frames retain their own axes and units throughout transfer.
 */
export function RegistrationGrids({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const slots = useRegistrationTextSlots(input);
  return (
    <g>
      {[65, 555].map((x, index) => {
        return (
          <g key={x}>
            <RegistrationGrid
              x={x}
              index={index}
              frame={frame}
              textSlots={slots}
            />
            <RegistrationLabels
              slots={slots.filter((slot) => {
                return (
                  slot.slotId === `frames.${index ? "target" : "source"}` ||
                  slot.slotId === `frames.${index ? "target" : "source"}Unit`
                );
              })}
            />
          </g>
        );
      })}
    </g>
  );
}
