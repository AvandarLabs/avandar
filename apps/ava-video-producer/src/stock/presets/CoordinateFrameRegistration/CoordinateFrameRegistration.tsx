import { RegistrationGrids } from "./RegistrationGrids";
import { RegistrationLabels } from "./RegistrationLabels";
import { RegistrationLedger } from "./RegistrationLedger";
import { RegistrationPoints } from "./RegistrationPoints";
import { useRegistrationTextSlots } from "./useRegistrationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Affine reference-frame registration leaves target landmark references fixed.
 */
export function CoordinateFrameRegistration({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useRegistrationTextSlots(input);
  return (
    <g>
      <RegistrationLabels
        slots={slots.filter((slot) => {
          return slot.slotId.startsWith("copy.");
        })}
      />
      <RegistrationGrids input={input} frame={frame} />
      <RegistrationPoints input={input} frame={frame} accent={accent} />
      <RegistrationLedger input={input} frame={frame} />
    </g>
  );
}
